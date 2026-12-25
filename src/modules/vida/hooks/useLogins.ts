import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLista } from "@/hooks/useLista";
import { requireUser } from "@/lib/authGuard";
import {
  ConteudoGrande,
  SegredoErrado,
  cifrarLogin,
  decifrarLogin,
  type CamposDaSenha,
  type CamposDoCodigo,
  type ConteudoDoLogin,
  type RegistroDoCofre,
  type SessaoDoCofre,
} from "../lib/cofre";
import type { LoginNaTela } from "../lib/logins";
import * as banco from "../lib/loginsBanco";
import type { Lido, LinhaDoLogin } from "../lib/loginsBanco";
import { useCofre } from "./useCofre";

const ERRO = "Não deu para salvar. Tente de novo.";

export type Gravou = "ok" | "conflito" | "erro";
/** "incerto": a conexão caiu e nem deu para reler. O banco pode ter gravado. */
export type MudouOCofre = Gravou | "incerto";
/** O que já foi decifrado, preso à sessão que abriu: trancou, deixa de valer na hora. */
type Abertos = { sessao: SessaoDoCofre; conteudos: Map<string, ConteudoDoLogin | null> };

const chave = (l: { id: string; version: number }) => `${l.id}:${l.version}`;

// Os dados da tela Logins: lê o cofre e os logins, decifra em memória com o cofre aberto e grava já cifrado.
// Sair da tela apaga o que foi decifrado; a chave continua no CofreProvider.
export function useLogins() {
  const { user } = useAuth();
  const { sessao, abrir, trancar, trancarAqui } = useCofre();
  const [linhas, refLinhas, mudarLinhas] = useLista<LinhaDoLogin>();
  const [cofre, setCofre] = useState<RegistroDoCofre | null>(null);
  const [leu, setLeu] = useState(false);
  const [erro, setErro] = useState(false);
  const [abertos, setAbertos] = useState<Abertos | null>(null);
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
  const ler = useCallback(async (): Promise<Lido | null> => {
    const meu = ++pedido.current;
    setErro(false);
    const lido = await banco.lerTudo();
    if (meu !== pedido.current) return "erro" in lido ? null : lido;
    if ("erro" in lido) {
      // Com a lista na tela, uma releitura que falha não a derruba.
      if (!refLeu.current) setErro(true);
      return null;
    }
    refLeu.current = true;
    setLeu(true);
    definirCofre(lido.cofre);
    mudarLinhas(() => lido.linhas);
    return lido;
  }, [definirCofre, mudarLinhas]);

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
      linhas.map(async (l): Promise<[string, ConteudoDoLogin | null]> => {
        const ja = antes?.get(chave(l));
        if (ja) return [chave(l), ja];
        try {
          return [chave(l), await decifrarLogin(l, sessao)];
        } catch {
          return [chave(l), null];
        }
      }),
    ).then((pares) => {
      if (vivo) setAbertos({ sessao, conteudos: new Map(pares) });
    });
    return () => {
      vivo = false;
    };
  }, [sessao, linhas]);

  // O que acabou de ser gravado já se sabe o que é: entra aberto, sem piscar.
  const guardarLinha = useCallback(
    (l: LinhaDoLogin, c: ConteudoDoLogin, s: SessaoDoCofre) => {
      ++pedido.current;
      const atual = refAbertos.current;
      if (refSessao.current === s && atual?.sessao === s) {
        const novo = { sessao: s, conteudos: new Map(atual.conteudos).set(chave(l), c) };
        refAbertos.current = novo;
        setAbertos(novo);
      }
      mudarLinhas((lista) => (lista.some((x) => x.id === l.id) ? lista.map((x) => (x.id === l.id ? l : x)) : [...lista, l]));
    },
    [mudarLinhas],
  );

  const conteudos = sessao && abertos?.sessao === sessao ? abertos.conteudos : null;
  const logins = useMemo(
    () =>
      linhas.map((l): LoginNaTela => {
        const c = conteudos?.get(chave(l)) ?? null;
        return {
          id: l.id,
          version: l.version,
          favorito: l.favorite,
          ultimaCopia: l.last_copied_at,
          mudadoEm: l.updated_at,
          nome: c ? c.nome : l.name,
          site: c ? c.site : l.site,
          conteudo: c,
          falhou: conteudos?.get(chave(l)) === null,
          mexido: !!c && (c.nome !== l.name || c.site !== l.site),
        };
      }),
    [linhas, conteudos],
  );

  const cifrar = async (c: ConteudoDoLogin, id: string, versao: number, s: SessaoDoCofre) => {
    try {
      const cifrado = await cifrarLogin(c, id, versao, s);
      mandadas.current.add(cifrado.content_iv);
      return cifrado;
    } catch (e) {
      toast.error(e instanceof ConteudoGrande ? e.message : ERRO);
      return null;
    }
  };

  // O banco recusou o cofre desta aba: foi apagado ou recriado em outro lugar.
  const recusou = (codigo: string) => {
    if (codigo !== banco.SEM_COFRE) return void toast.error(ERRO);
    trancarAqui("O cofre mudou em outro aparelho. Destrave de novo.");
    void ler();
  };

  // O banco não confirmou, e só lendo dá para saber: a resposta pode ter se perdido depois de gravar.
  // `versao` é a que estava no banco antes de gravar (nula para um login novo).
  const conferirLogin = async (
    id: string,
    versao: number | null,
    iv: string,
    c: ConteudoDoLogin,
    favorito: boolean,
    s: SessaoDoCofre,
  ): Promise<Gravou> => {
    const lido = await ler();
    const linha = lido?.linhas.find((l) => l.id === id);
    if (linha?.content_iv === iv) {
      guardarLinha(linha, c, s);
      return "ok";
    }
    // Uma tentativa anterior daqui valeu sem a tela saber: grava por cima dela.
    if (linha && linha.version !== versao && mandadas.current.has(linha.content_iv)) return salvar(id, linha.version, c, favorito);
    if (lido && (linha ? linha.version !== versao : versao !== null)) return "conflito";
    toast.error(ERRO);
    return "erro";
  };

  /** `id` nasce com o formulário, não com a tentativa: salvar de novo não cria outro. */
  const criar = async (id: string, c: ConteudoDoLogin, favorito: boolean): Promise<Gravou> => {
    const s = refSessao.current;
    if (!s || !requireUser(user?.id)) return "erro";
    const cifrado = await cifrar(c, id, 1, s);
    if (!cifrado) return "erro";
    const linha = await banco.inserirLogin({ id, vault_id: s.cofreId, name: c.nome, site: c.site, favorite: favorito, ...cifrado });
    if ("erro" in linha) {
      if (linha.erro === banco.SEM_RESPOSTA || linha.erro === banco.JA_EXISTE) return conferirLogin(id, null, cifrado.content_iv, c, favorito, s);
      recusou(linha.erro);
      return "erro";
    }
    guardarLinha(linha, c, s);
    return "ok";
  };

  const salvar = async (id: string, versao: number, c: ConteudoDoLogin, favorito: boolean): Promise<Gravou> => {
    const s = refSessao.current;
    if (!s || !requireUser(user?.id)) return "erro";
    const cifrado = await cifrar(c, id, versao + 1, s);
    if (!cifrado) return "erro";
    const linha = await banco.atualizarLogin(id, versao, { name: c.nome, site: c.site, favorite: favorito, ...cifrado });
    if (linha === null || ("erro" in linha && linha.erro === banco.SEM_RESPOSTA)) {
      return conferirLogin(id, versao, cifrado.content_iv, c, favorito, s);
    }
    if ("erro" in linha) {
      recusou(linha.erro);
      return "erro";
    }
    guardarLinha(linha, c, s);
    return "ok";
  };

  const trocarLinha = (id: string, campos: Partial<LinhaDoLogin>) => mudarLinhas((l) => l.map((x) => (x.id === id ? { ...x, ...campos } : x)));

  const favoritar = async (id: string, favorito: boolean) => {
    if (!requireUser(user?.id)) return;
    trocarLinha(id, { favorite: favorito });
    if (await banco.marcarLogin(id, { favorite: favorito })) return;
    trocarLinha(id, { favorite: !favorito });
    toast.error(ERRO);
  };

  // A cópia já valeu: se a data não gravar, nada aparece.
  const marcarCopia = (id: string) => {
    const agora = new Date().toISOString();
    trocarLinha(id, { last_copied_at: agora });
    void banco.marcarLogin(id, { last_copied_at: agora });
  };

  const excluir = async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    if (!(await banco.apagarLogin(id))) {
      toast.error("Não deu para excluir. Tente de novo.");
      return false;
    }
    ++pedido.current;
    mudarLinhas((l) => l.filter((x) => x.id !== id));
    return true;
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

  const apagarCofre = async (): Promise<boolean> => {
    const atual = refCofre.current;
    if (!atual || !requireUser(user?.id)) return false;
    if (!(await banco.apagarCofre(atual.id))) return false;
    ++pedido.current;
    trancar();
    definirCofre(null);
    mudarLinhas(() => []);
    return true;
  };

  return {
    carregando: !leu && !erro,
    erro,
    recarregar: ler,
    cofre,
    logins,
    /** O cofre está destravado e os logins já abriram. */
    aberto: conteudos !== null,
    usarCofre,
    criarCofre,
    mudarCofre,
    apagarCofre,
    criar,
    salvar,
    favoritar,
    marcarCopia,
    excluir,
  };
}
export type UseLogins = ReturnType<typeof useLogins>;
