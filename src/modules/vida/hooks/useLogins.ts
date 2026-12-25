import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLista } from "@/hooks/useLista";
import { requireUser } from "@/lib/authGuard";
import {
  ConteudoGrande,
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
import type { LinhaDoLogin } from "../lib/loginsBanco";
import { useCofre } from "./useCofre";

const ERRO = "Não deu para salvar. Tente de novo.";

export type Gravou = "ok" | "conflito" | "erro";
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

  const definirCofre = useCallback((c: RegistroDoCofre | null) => {
    refCofre.current = c;
    setCofre(c);
  }, []);

  const ler = useCallback(async () => {
    const meu = ++pedido.current;
    setErro(false);
    const lido = await banco.lerTudo();
    if (meu !== pedido.current) return;
    if ("erro" in lido) {
      // Com a lista na tela, uma releitura que falha não a derruba.
      if (!refLeu.current) setErro(true);
      return;
    }
    refLeu.current = true;
    setLeu(true);
    definirCofre(lido.cofre);
    mudarLinhas(() => lido.linhas);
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
      return await cifrarLogin(c, id, versao, s);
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

  const criar = async (c: ConteudoDoLogin, favorito: boolean): Promise<string | null> => {
    const s = refSessao.current;
    if (!s || !requireUser(user?.id)) return null;
    const id = crypto.randomUUID();
    const cifrado = await cifrar(c, id, 1, s);
    if (!cifrado) return null;
    const linha = await banco.inserirLogin({ id, vault_id: s.cofreId, name: c.nome, site: c.site, favorite: favorito, ...cifrado });
    if ("erro" in linha) {
      recusou(linha.erro);
      return null;
    }
    guardarLinha(linha, c, s);
    return id;
  };

  const salvar = async (id: string, versao: number, c: ConteudoDoLogin, favorito: boolean): Promise<Gravou> => {
    const s = refSessao.current;
    if (!s || !requireUser(user?.id)) return "erro";
    const cifrado = await cifrar(c, id, versao + 1, s);
    if (!cifrado) return "erro";
    const linha = await banco.atualizarLogin(id, versao, { name: c.nome, site: c.site, favorite: favorito, ...cifrado });
    if (linha === null) {
      await ler();
      return "conflito";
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

  const criarCofre = async (r: Omit<RegistroDoCofre, "version">, s: SessaoDoCofre): Promise<"ok" | "existe" | "erro"> => {
    if (!requireUser(user?.id)) return "erro";
    const novo = await banco.inserirCofre(r);
    if ("erro" in novo) {
      if (novo.erro !== banco.JA_EXISTE) return "erro";
      await ler();
      return "existe";
    }
    ++pedido.current;
    definirCofre(novo);
    mudarLinhas(() => []);
    abrir(s);
    return "ok";
  };

  // `base` é o registro de onde os campos saíram: se o cofre mudou (ou foi recriado) enquanto a janela
  // estava aberta, não grava por cima.
  const mudarCofre = async (base: RegistroDoCofre, campos: Partial<CamposDaSenha & CamposDoCodigo>): Promise<Gravou> => {
    if (!requireUser(user?.id)) return "erro";
    const novo = await banco.atualizarCofre(base, campos);
    if (novo === null) {
      await ler();
      return "conflito";
    }
    if ("erro" in novo) return "erro";
    ++pedido.current;
    definirCofre(novo);
    return "ok";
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
