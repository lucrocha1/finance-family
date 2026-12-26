import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/contexts/AuthContext";
import { useLista } from "@/hooks/useLista";
import { requireUser } from "@/lib/authGuard";
import { ConteudoGrande, SegredoErrado, type CamposDaSenha, type CamposDoCodigo, type RegistroDoCofre, type SessaoDoCofre } from "../lib/cofre";
import * as banco from "../lib/cofreBanco";
import { ehFalha, type Falha } from "../lib/cofreBanco";
import { apagarPasta, limparLixo } from "../lib/documentosBanco";
import { useCofre } from "./useCofre";

const ERRO = "Não deu para salvar. Tente de novo.";

export type LinhaCifrada = { id: string; version: number; content: string; content_iv: string };
export type Cifrado = Pick<LinhaCifrada, "content" | "content_iv">;

/** O que muda de uma tela do cofre para a outra. Constante do módulo de quem usa. `E`: as colunas à vista. */
export type TabelaDoCofre<L extends LinhaCifrada, C, E> = {
  ler(): Promise<L[] | Falha>;
  inserir(l: E & Cifrado & { id: string; vault_id: string }): Promise<L | Falha>;
  /** `null`: a versão já não é a do banco. */
  atualizar(id: string, versao: number, campos: E & Cifrado): Promise<L | null | Falha>;
  decifrar(l: L, s: SessaoDoCofre): Promise<C>;
  cifrar(c: C, id: string, versao: number, s: SessaoDoCofre): Promise<Cifrado>;
};
/** O que gravar, visto o que há na linha. Roda de novo se for preciso gravar por cima de outra versão. */
export type Montar<C, E> = (atual: C | null) => { conteudo: C; campos: E } | { parar: string };
/** Por cima de que versão grava, e o que ela tinha dentro. */
export type Sobre<C> = { versao: number; conteudo: C | null };

export type Gravou<L> =
  | { estado: "ok"; linha: L }
  /** Mudou, ou foi excluída, em outro aparelho. */
  | { estado: "conflito" }
  /** A conexão caiu e nem deu para reler: o banco pode ter gravado. */
  | { estado: "incerto" }
  /** Não gravou. Sem texto: a pessoa já foi avisada. */
  | { estado: "erro"; texto: string | null; codigo?: string }
  | { estado: "parou"; motivo: string };
export type MudouOCofre = "ok" | "conflito" | "erro" | "incerto";

type Lido<L> = { cofre: RegistroDoCofre | null; linhas: L[] };
/** O que já foi decifrado, preso à sessão que abriu: trancou, deixa de valer na hora. */
type Abertos<C> = { sessao: SessaoDoCofre; conteudos: Map<string, C | null> };

export const chaveDaLinha = (l: { id: string; version: number }) => `${l.id}:${l.version}`;

// A base das telas do cofre (Logins e Documentos): lê o cofre e as linhas, decifra em memória com o cofre aberto e
// grava já cifrado. Sair da tela apaga o que foi decifrado; a chave continua no CofreProvider.
export function useLinhasDoCofre<L extends LinhaCifrada, C, E>(tabela: TabelaDoCofre<L, C, E>) {
  const { user } = useAuth();
  const { sessao, abrir, trancar, trancarAqui } = useCofre();
  const [linhas, , mudarLinhas] = useLista<L>();
  const [cofre, setCofre] = useState<RegistroDoCofre | null>(null);
  const [leu, setLeu] = useState(false);
  const [erro, setErro] = useState(false);
  const [abertos, setAbertos] = useState<Abertos<C> | null>(null);
  const refCofre = useRef<RegistroDoCofre | null>(null);
  const refSessao = useRef(sessao);
  refSessao.current = sessao;
  const refAbertos = useRef(abertos);
  refAbertos.current = abertos;
  const refLeu = useRef(false);
  // Uma gravação descarta a leitura que estava a caminho: ela é mais velha.
  const pedido = useRef(0);
  // As cifras que esta tela mandou: a linha do banco com uma delas saiu daqui, mesmo que a resposta tenha se perdido.
  const mandadas = useRef(new Set<string>());

  const definirCofre = useCallback((c: RegistroDoCofre | null) => {
    refCofre.current = c;
    setCofre(c);
  }, []);

  /** Devolve o que está no banco, ou nulo se não deu para ler. */
  const ler = useCallback(async (): Promise<Lido<L> | null> => {
    const meu = ++pedido.current;
    setErro(false);
    const [doCofre, dasLinhas] = await Promise.all([banco.lerCofre(), tabela.ler()]);
    const lido = ehFalha(doCofre) || ehFalha(dasLinhas) ? null : { cofre: doCofre.cofre, linhas: dasLinhas };
    if (meu !== pedido.current) return lido;
    if (!lido) {
      // Com a lista na tela, uma releitura que falha não a derruba.
      if (!refLeu.current) setErro(true);
      return null;
    }
    refLeu.current = true;
    setLeu(true);
    definirCofre(lido.cofre);
    mudarLinhas(() => lido.linhas);
    return lido;
  }, [tabela, definirCofre, mudarLinhas]);

  // Aberto com a chave de um cofre que não é mais o do banco: nada abriria.
  useEffect(() => {
    if (leu && sessao && sessao.cofreId !== cofre?.id) trancarAqui("O cofre foi recriado em outro aparelho. Destrave de novo.");
  }, [leu, sessao, cofre, trancarAqui]);

  useEffect(() => {
    void ler();
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void ler();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [ler]);

  // Decifra o que ainda não abriu (a chave do mapa leva a versão).
  useEffect(() => {
    if (!sessao) {
      setAbertos(null);
      return;
    }
    let vivo = true;
    const antes = refAbertos.current?.sessao === sessao ? refAbertos.current.conteudos : null;
    void Promise.all(
      linhas.map(async (l): Promise<[string, C | null]> => {
        const ja = antes?.get(chaveDaLinha(l));
        if (ja) return [chaveDaLinha(l), ja];
        try {
          return [chaveDaLinha(l), await tabela.decifrar(l, sessao)];
        } catch {
          return [chaveDaLinha(l), null];
        }
      }),
    ).then((pares) => {
      if (vivo) setAbertos({ sessao, conteudos: new Map(pares) });
    });
    return () => {
      vivo = false;
    };
  }, [tabela, sessao, linhas]);

  // O que acabou de ser gravado já se sabe o que é: entra aberto, sem piscar.
  const guardarLinha = (l: L, c: C, s: SessaoDoCofre) => {
    ++pedido.current;
    const atual = refAbertos.current;
    if (refSessao.current === s && atual?.sessao === s) {
      const novo = { sessao: s, conteudos: new Map(atual.conteudos).set(chaveDaLinha(l), c) };
      refAbertos.current = novo;
      setAbertos(novo);
    }
    mudarLinhas((lista) => (lista.some((x) => x.id === l.id) ? lista.map((x) => (x.id === l.id ? l : x)) : [...lista, l]));
  };

  // O banco não confirmou, e só lendo dá para saber: a resposta pode ter se perdido depois de gravar.
  const conferir = async (id: string, versao: number | null, iv: string, c: C, montar: Montar<C, E>, s: SessaoDoCofre): Promise<Gravou<L>> => {
    const lido = await ler();
    if (!lido) return { estado: "incerto" };
    const linha = lido.linhas.find((l) => l.id === id);
    if (linha?.content_iv === iv) {
      guardarLinha(linha, c, s);
      return { estado: "ok", linha };
    }
    if (linha && linha.version !== versao && mandadas.current.has(linha.content_iv)) {
      // Uma tentativa anterior daqui valeu sem a tela saber: grava por cima dela.
      const conteudo = await tabela.decifrar(linha, s).catch(() => null);
      return gravar(id, { versao: linha.version, conteudo }, montar);
    }
    if (linha ? linha.version !== versao : versao !== null) return { estado: "conflito" };
    return { estado: "erro", texto: ERRO };
  };

  /** Sem `sobre`, cria. O `id` nasce com o formulário, não com a tentativa: salvar de novo não cria outra linha. */
  const gravar = async (id: string, sobre: Sobre<C> | null, montar: Montar<C, E>): Promise<Gravou<L>> => {
    const s = refSessao.current;
    if (!s || !requireUser(user?.id)) return { estado: "erro", texto: null };
    const montado = montar(sobre?.conteudo ?? null);
    if ("parar" in montado) return { estado: "parou", motivo: montado.parar };
    const { conteudo, campos } = montado;
    let cifrado: Cifrado;
    try {
      cifrado = await tabela.cifrar(conteudo, id, (sobre?.versao ?? 0) + 1, s);
    } catch (e) {
      return { estado: "erro", texto: e instanceof ConteudoGrande ? e.message : ERRO };
    }
    mandadas.current.add(cifrado.content_iv);
    const linha = sobre
      ? await tabela.atualizar(id, sobre.versao, { ...campos, ...cifrado })
      : await tabela.inserir({ ...campos, ...cifrado, id, vault_id: s.cofreId });
    if (linha === null || (ehFalha(linha) && (linha.erro === banco.SEM_RESPOSTA || (!sobre && linha.erro === banco.JA_EXISTE)))) {
      return conferir(id, sobre?.versao ?? null, cifrado.content_iv, conteudo, montar, s);
    }
    if (ehFalha(linha)) {
      if (linha.erro !== banco.SEM_COFRE) return { estado: "erro", texto: ERRO, codigo: linha.erro };
      // O banco recusou o cofre desta aba: foi apagado ou recriado em outro lugar.
      trancarAqui("O cofre mudou em outro aparelho. Destrave de novo.");
      void ler();
      return { estado: "erro", texto: null };
    }
    guardarLinha(linha, conteudo, s);
    return { estado: "ok", linha };
  };

  const trocarLinha = (id: string, campos: Partial<L>) => mudarLinhas((l) => l.map((x) => (x.id === id ? { ...x, ...campos } : x)));
  const tirarLinha = (id: string) => {
    ++pedido.current;
    mudarLinhas((l) => l.filter((x) => x.id !== id));
  };

  const criarCofre = async (r: Omit<RegistroDoCofre, "version">, s: SessaoDoCofre): Promise<"ok" | "existe" | "erro" | "incerto"> => {
    if (!requireUser(user?.id)) return "erro";
    let novo = await banco.inserirCofre(r);
    if ("erro" in novo) {
      if (novo.erro !== banco.SEM_RESPOSTA && novo.erro !== banco.JA_EXISTE) return "erro";
      const lido = await ler();
      if (!lido) return "incerto";
      if (!lido.cofre) return "erro";
      if (lido.cofre.id !== r.id) return "existe";
      // É este mesmo: gravou, e a resposta se perdeu.
      novo = lido.cofre;
    }
    ++pedido.current;
    definirCofre(novo);
    mudarLinhas(() => []);
    abrir(s);
    return "ok";
  };

  // `base` é o registro de onde os campos saíram: se o cofre mudou (ou foi recriado) enquanto a janela
  // estava aberta, não grava por cima. Sem confirmação, relê: os campos têm sal e IV sorteados, então
  // encontrá-los no banco prova que a mudança valeu.
  const mudarCofre = async (base: RegistroDoCofre, campos: Partial<CamposDaSenha & CamposDoCodigo>): Promise<MudouOCofre> => {
    if (!requireUser(user?.id)) return "erro";
    let novo = await banco.atualizarCofre(base, campos);
    if (novo && "erro" in novo && novo.erro !== banco.SEM_RESPOSTA) return "erro";
    if (!novo || "erro" in novo) {
      const lido = await ler();
      if (!lido) return "incerto";
      const agora = lido.cofre;
      if (agora?.id !== base.id) return "conflito";
      if (!(Object.keys(campos) as (keyof typeof campos)[]).every((k) => agora[k] === campos[k])) {
        return agora.version === base.version ? "erro" : "conflito";
      }
      novo = agora;
    }
    ++pedido.current;
    definirCofre(novo);
    return "ok";
  };

  // Abrir com a senha ou o código usa o cofre que a tela leu. Se não abriu, relê: a senha pode ter mudado em
  // outro aparelho com esta tela parada, e a certa não pode aparecer como errada.
  const usarCofre = async <T>(usar: (c: RegistroDoCofre) => Promise<T>): Promise<T> => {
    const antes = refCofre.current;
    if (!antes) throw new Error("Não há cofre.");
    try {
      return await usar(antes);
    } catch (e) {
      if (!(e instanceof SegredoErrado) || !navigator.onLine) throw e;
      const agora = (await ler())?.cofre;
      if (!agora || (agora.id === antes.id && agora.version === antes.version)) throw e;
      return usar(agora);
    }
  };

  // Os arquivos só saem com a prova de que este cofre se foi: sem ela, seriam os de um cofre que ainda vale.
  const apagarCofre = async (): Promise<"ok" | "erro" | "incerto"> => {
    const atual = refCofre.current;
    const dono = requireUser(user?.id);
    if (!atual || !dono) return "erro";
    const foi = await banco.apagarCofre(atual.id);
    if (ehFalha(foi) && foi.erro !== banco.SEM_RESPOSTA) return "erro";
    let ficou: Lido<L> = { cofre: null, linhas: [] };
    if (foi !== true) {
      const lido = await ler();
      if (!lido) return "incerto";
      if (lido.cofre?.id === atual.id) return "erro";
      ficou = lido;
    }
    ++pedido.current;
    trancar();
    definirCofre(ficou.cofre);
    mudarLinhas(() => ficou.linhas);
    void apagarPasta(dono.userId, atual.id).then(limparLixo);
    return "ok";
  };

  const conteudos = sessao && abertos?.sessao === sessao ? abertos.conteudos : null;
  return {
    carregando: !leu && !erro,
    erro,
    recarregar: ler,
    cofre,
    linhas,
    /** Por `chaveDaLinha`; nulo na linha que não abriu. Nulo inteiro com o cofre trancado. */
    conteudos,
    /** O cofre está destravado e as linhas já abriram. */
    aberto: conteudos !== null,
    refSessao,
    gravar,
    trocarLinha,
    tirarLinha,
    usarCofre,
    criarCofre,
    mudarCofre,
    apagarCofre,
  };
}
/** O que as janelas do cofre usam, igual nas duas telas. */
export type UseCofreDaTela = Pick<ReturnType<typeof useLinhasDoCofre>, "usarCofre" | "criarCofre" | "mudarCofre" | "apagarCofre">;
