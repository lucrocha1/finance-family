import { useMemo } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { requireUser } from "@/lib/authGuard";
import { cifrarLogin, decifrarLogin, type ConteudoDoLogin } from "../lib/cofre";
import type { LoginNaTela } from "../lib/logins";
import * as banco from "../lib/loginsBanco";
import type { LinhaDoLogin, LoginAVista } from "../lib/loginsBanco";
import { chaveDaLinha, useLinhasDoCofre, type Sobre, type TabelaDoCofre } from "./useLinhasDoCofre";

const ERRO = "Não deu para salvar. Tente de novo.";
const TABELA: TabelaDoCofre<LinhaDoLogin, ConteudoDoLogin, LoginAVista> = {
  ler: banco.lerLogins,
  inserir: banco.inserirLogin,
  atualizar: banco.atualizarLogin,
  decifrar: decifrarLogin,
  cifrar: cifrarLogin,
};

export type Gravou = "ok" | "conflito" | "erro";

// Os dados da tela Logins, sobre a base comum do cofre.
export function useLogins() {
  const { user } = useAuth();
  const { linhas, conteudos, gravar, trocarLinha, tirarLinha, ...base } = useLinhasDoCofre(TABELA);

  const logins = useMemo(
    () =>
      linhas.map((l): LoginNaTela => {
        const c = conteudos?.get(chaveDaLinha(l)) ?? null;
        return {
          id: l.id,
          version: l.version,
          favorito: l.favorite,
          ultimaCopia: l.last_copied_at,
          mudadoEm: l.updated_at,
          nome: c ? c.nome : l.name,
          site: c ? c.site : l.site,
          conteudo: c,
          falhou: conteudos?.get(chaveDaLinha(l)) === null,
          mexido: !!c && (c.nome !== l.name || c.site !== l.site),
        };
      }),
    [linhas, conteudos],
  );

  // O login vai inteiro do formulário: o que havia na linha não importa.
  const guardar = async (id: string, sobre: Sobre<ConteudoDoLogin> | null, c: ConteudoDoLogin, favorito: boolean): Promise<Gravou> => {
    const r = await gravar(id, sobre, () => ({ conteudo: c, campos: { name: c.nome, site: c.site, favorite: favorito } }));
    if (r.estado === "ok" || r.estado === "conflito") return r.estado;
    const texto = r.estado === "erro" ? r.texto : ERRO;
    if (texto) toast.error(texto);
    return "erro";
  };
  /** `id` nasce com o formulário, não com a tentativa: salvar de novo não cria outro. */
  const criar = (id: string, c: ConteudoDoLogin, favorito: boolean) => guardar(id, null, c, favorito);
  const salvar = (id: string, versao: number, c: ConteudoDoLogin, favorito: boolean) => guardar(id, { versao, conteudo: null }, c, favorito);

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
    tirarLinha(id);
    return true;
  };

  return { ...base, logins, criar, salvar, favoritar, marcarCopia, excluir };
}
export type UseLogins = ReturnType<typeof useLogins>;
