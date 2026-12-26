import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { requireUser } from "@/lib/authGuard";
import { SEM_RESPOSTA, falhou, type Falha } from "../lib/faculdadeBanco";

export const ERRO = "Não deu para salvar. Tente de novo.";
const NAO_LEU = "Não deu para carregar. Tente de novo.";
const NAO_RELEU = "Salvou, mas a tela não atualizou. Recarregue a página.";

export type Mudanca<D> = (dados: D) => D;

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
  const [naoLeu, setNaoLeu] = useState(false);
  const visto = useRef(vazio);
  const confirmado = useRef(vazio);
  const aCaminho = useRef<Mudanca<D>[]>([]);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const leitura = useRef(0);
  const naTela = useRef(true);
  const ultimoToque = useRef<{ chave: string; promessa: Promise<unknown> } | null>(null);
  const refBuscar = useRef(buscar);
  refBuscar.current = buscar;

  const mostrar = useCallback(() => {
    visto.current = aCaminho.current.reduce((d, mudar) => mudar(d), confirmado.current);
    setDados(visto.current);
  }, []);

  /** Devolve se leu (a leitura que outra mais nova passou para trás conta como lida). */
  const reler = useCallback(async (): Promise<boolean> => {
    if (!naTela.current) return true;
    const minha = ++leitura.current;
    setNaoLeu(false);
    const lido = await refBuscar.current();
    if (minha !== leitura.current || !naTela.current) return true;
    if (falhou(lido)) {
      setNaoLeu(true);
      return false;
    }
    confirmado.current = lido;
    mostrar();
    return true;
  }, [mostrar]);

  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  useEffect(() => {
    void reler();
  }, [quando, reler]);

  const recarregar = useCallback(async (): Promise<void> => {
    if (!(await reler())) toast.error(NAO_LEU);
  }, [reler]);

  /** Mostra a mudança na hora e grava. Vai uma por vez, na ordem dos toques: o último é o que fica no banco. */
  const gravar = <T,>(enviar: () => Promise<T | Falha>, mudanca?: Mudanca<D>): Promise<T | Falha> => {
    if (mudanca) {
      aCaminho.current = [...aCaminho.current, mudanca];
      mostrar();
    }
    const vez = fila.current.then(async () => {
      const r = await enviar().catch((): Falha => ({ erro: SEM_RESPOSTA }));
      if (mudanca) {
        aCaminho.current = aCaminho.current.filter((m) => m !== mudanca);
        if (!falhou(r)) confirmado.current = mudanca(confirmado.current);
        mostrar();
      }
      return r;
    });
    fila.current = vez;
    return vez;
  };

  /** Grava, avisa se não deu e relê: os gatilhos do banco mexem em mais do que a tela sabe. */
  const salvar = async (enviar: () => Promise<Falha | null>, mudanca?: Mudanca<D>): Promise<boolean> => {
    const r = await gravar(enviar, mudanca);
    if (falhou(r)) {
      toast.error(ERRO);
      // O banco respondeu que não: a tela pode estar atrasada (algo apagado em outra aba).
      if (r.erro !== SEM_RESPOSTA) void reler();
      return false;
    }
    if (!(await reler())) toast.error(NAO_RELEU);
    return true;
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

  return { dados, visto, naoLeu, reler, recarregar, gravar, salvar, acao };
}
