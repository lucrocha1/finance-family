import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { requireUser } from "@/lib/authGuard";
import { SEM_RESPOSTA, falhou, type Falha } from "../lib/faculdadeBanco";

export const ERRO = "Não deu para salvar. Tente de novo.";
const NAO_LEU = "Não deu para carregar. Tente de novo.";
const NAO_RELEU = "Salvou, mas a tela não atualizou. Recarregue a página.";

export type Mudanca<D> = (dados: D) => D;
/** Uma linha que acabou de nascer, e a lista em que ela entra. */
export type Nova<D> = [lista: keyof D, linha: { id: string }];

type Opcoes<D> = {
  /** Aparece na tela já, antes de gravar. */
  mudanca?: Mudanca<D>;
  /** As linhas que nasceram, como o banco as deixou; a `mudanca` vale por cima delas. */
  novas?: () => Nova<D>[];
  /** Roda quando deu certo, antes de reler: só então o que foi excluído é esquecido. */
  aoGravar?: () => void;
};

/** A última leitura não deu certo; `tentando`, outra já está a caminho. */
export type NaoLeu = { erro: string; tentando: boolean };

// A queda da rede volta como resposta, sem código. O que estoura é defeito nosso: não pode sumir calado.
const estourou = (e: unknown): Falha => {
  console.error(e);
  return { erro: SEM_RESPOSTA };
};

const daLista = <D,>(dados: D, lista: keyof D) => dados[lista] as { id: string }[];
const comAsNovas = <D,>(dados: D, novas: Nova<D>[]): D =>
  novas.reduce((d, [lista, linha]) => (daLista(d, lista).some((x) => x.id === linha.id) ? d : { ...d, [lista]: [...daLista(d, lista), linha] }), dados);

/** As telas abertas agora, cada uma com a sua releitura calada. */
const abertas = new Set<() => void>();

/**
 * O que useSemestre e useAnotacoes têm em comum. A tela mostra o que o banco confirmou mais as mudanças ainda a
 * caminho; a que falha só sai da conta, sem mexer no que veio antes ou depois dela (com um desfazer por gravação,
 * marcar e desmarcar sem internet deixaria na tela uma falta que não gravou).
 *
 * `buscar` lê tudo de novo; `quando` é o que faz ler outra vez quando muda.
 */
export function useDadosDoBanco<D>(vazio: D, buscar: () => Promise<D | Falha>, quando: string) {
  const { user } = useAuth();
  const [dados, setDados] = useState(vazio);
  const [naoLeu, setNaoLeu] = useState<NaoLeu | null>(null);
  const visto = useRef(vazio);
  const confirmado = useRef(vazio);
  const aCaminho = useRef<Mudanca<D>[]>([]);
  // As que nasceram aqui e nenhuma leitura trouxe ainda.
  const recentes = useRef<[lista: keyof D, id: string][]>([]);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const leitura = useRef(0);
  const gravadas = useRef(0);
  const naTela = useRef(true);
  const ultimoToque = useRef<{ chave: string; promessa: Promise<unknown> } | null>(null);
  const refBuscar = useRef(buscar);
  refBuscar.current = buscar;
  const refQuando = useRef(quando);
  refQuando.current = quando;

  const mostrar = useCallback(() => {
    visto.current = aCaminho.current.reduce((d, mudar) => mudar(d), confirmado.current);
    setDados(visto.current);
  }, []);

  // Com a rede lenta, o service worker responde com uma cópia guardada, que pode ser de antes da gravação. A linha
  // que ela não traz fica como está na tela; se ele já a excluiu daqui, não está mais, e não volta.
  const semPerderAsRecentes = useCallback((lido: D): D => {
    const faltam = recentes.current.flatMap(([lista, id]): Nova<D>[] => {
      const linha = daLista(confirmado.current, lista).find((x) => x.id === id);
      return linha && !daLista(lido, lista).some((x) => x.id === id) ? [[lista, linha]] : [];
    });
    recentes.current = faltam.map(([lista, linha]) => [lista, linha.id]);
    return comAsNovas(lido, faltam);
  }, []);

  /**
   * Devolve se leu (a leitura que outra mais nova passou para trás conta como lida). Fora da tela só lê se for
   * para `conferir` uma gravação. A `calada`, que ele não pediu, só vale se der certo: não passa nenhuma outra
   * para trás antes disso, nem muda a tela se falhar ou se algo foi gravado no meio.
   */
  const reler = useCallback(
    async (conferir = false, calada = false): Promise<boolean> => {
      if (!naTela.current && !conferir) return true;
      const minha = calada ? leitura.current : ++leitura.current;
      const antes = gravadas.current;
      if (!calada) setNaoLeu((n) => n && { ...n, tentando: true });
      const lido = await refBuscar.current().catch(estourou);
      if (minha !== leitura.current || (!naTela.current && !conferir)) return true;
      if (calada && (falhou(lido) || antes !== gravadas.current)) return false;
      if (falhou(lido)) {
        setNaoLeu({ erro: lido.erro, tentando: false });
        return false;
      }
      if (calada) leitura.current++;
      setNaoLeu(null);
      confirmado.current = semPerderAsRecentes(lido);
      mostrar();
      return true;
    },
    [mostrar, semPerderAsRecentes],
  );

  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  useEffect(() => {
    recentes.current = [];
    void reler();
  }, [quando, reler]);

  useEffect(() => {
    const relerCalada = () => void reler(false, true);
    // Voltando ao app, o que ele mudou em Tarefas ou em outro aparelho já aparece.
    const aoVoltar = () => {
      if (document.visibilityState === "visible") relerCalada();
    };
    abertas.add(relerCalada);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      abertas.delete(relerCalada);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [reler]);

  const recarregar = useCallback(async (): Promise<void> => {
    if (!(await reler())) toast.error(NAO_LEU);
  }, [reler]);

  /** Vai uma por vez, na ordem dos toques: o último é o que fica no banco. */
  const gravar = <T,>(enviar: () => Promise<T | Falha>, { mudanca, novas, aoGravar }: Opcoes<D> = {}): Promise<T | Falha> => {
    if (mudanca) {
      aCaminho.current = [...aCaminho.current, mudanca];
      mostrar();
    }
    const vez = fila.current.then(async () => {
      const r = await enviar().catch(estourou);
      aCaminho.current = aCaminho.current.filter((m) => m !== mudanca);
      if (!falhou(r)) {
        gravadas.current++;
        // Se no meio ele trocou de semestre ou de matéria, a linha é da outra tela.
        const nascidas = refQuando.current === quando ? (novas?.() ?? []) : [];
        confirmado.current = comAsNovas(confirmado.current, nascidas);
        if (mudanca) confirmado.current = mudanca(confirmado.current);
        recentes.current = [...recentes.current, ...nascidas.map(([lista, linha]): [keyof D, string] => [lista, linha.id])];
        aoGravar?.();
        // Ele já trocou de tela (a nota digitada antes de voltar): a nova pode ter lido antes desta gravação.
        if (!naTela.current) abertas.forEach((relerCalada) => relerCalada());
      }
      mostrar();
      return r;
    });
    fila.current = vez;
    return vez;
  };

  /**
   * Grava, avisa se não deu e relê: os gatilhos do banco mexem em mais do que a tela sabe. Sem resposta, a
   * gravação pode ter dado certo: relê antes de dizer que falhou, e `gravou` diz se está como ele pediu.
   */
  const salvar = async (enviar: () => Promise<Falha | null>, gravou: (d: D) => boolean, opcoes?: Opcoes<D>): Promise<boolean> => {
    let releu = false;
    const r = await gravar(async () => {
      const resposta = await enviar().catch(estourou);
      if (resposta?.erro !== SEM_RESPOSTA) return resposta;
      releu = await reler(true);
      return releu && gravou(confirmado.current) ? null : resposta;
    }, opcoes);
    if (falhou(r)) {
      toast.error(ERRO);
      // O banco respondeu que não: a tela pode estar atrasada (algo apagado em outra aba).
      if (r.erro !== SEM_RESPOSTA) void reler();
      return false;
    }
    if (!releu && !(await reler())) toast.error(NAO_RELEU);
    return true;
  };

  /**
   * Excluída: a leitura que vier sem a linha está certa, mesmo que ela seja recente. Antes de dar certo não, ou uma
   * cópia velha, que ainda não a tem, contaria como exclusão.
   */
  const esquecer = (...ids: string[]) => {
    recentes.current = recentes.current.filter(([, id]) => !ids.includes(id));
  };

  /** Uma ação da tela: só com a sessão aberta, e o mesmo toque repetido antes de o primeiro acabar é um só. */
  const acao = <T,>(nome: string, args: unknown[], semSessao: T, fazer: () => Promise<T>): Promise<T> => {
    const chave = JSON.stringify([nome, ...args]);
    if (ultimoToque.current?.chave === chave) return ultimoToque.current.promessa as Promise<T>;
    if (!requireUser(user?.id)) return Promise.resolve(semSessao);
    const promessa = fazer().finally(() => {
      if (ultimoToque.current?.promessa === promessa) ultimoToque.current = null;
    });
    ultimoToque.current = { chave, promessa };
    return promessa;
  };

  return { dados, visto, naoLeu, recarregar, gravar, salvar, esquecer, acao };
}
