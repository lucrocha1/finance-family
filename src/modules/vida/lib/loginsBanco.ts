import { supabase } from "@/integrations/supabase/client";
import type { CamposDaSenha, CamposDoCodigo, RegistroDoCofre } from "./cofre";

// O banco do cofre: só linhas já cifradas passam por aqui (migration 20261224120000_vida_logins.sql).
// As duas tabelas ficam fora do cache do app instalado (src/lib/semCache.ts).

export type LinhaDoLogin = {
  id: string;
  name: string;
  site: string | null;
  favorite: boolean;
  content: string;
  content_iv: string;
  version: number;
  last_copied_at: string | null;
  updated_at: string;
};
export type NovoLogin = Pick<LinhaDoLogin, "id" | "name" | "site" | "favorite" | "content" | "content_iv"> & { vault_id: string };

const COLUNAS_COFRE =
  "id, kdf_iterations, password_salt, password_wrapped_key, password_iv, recovery_salt, recovery_wrapped_key, recovery_iv, version";
const COLUNAS_LOGIN = "id, name, site, favorite, content, content_iv, version, last_copied_at, updated_at";

/** O código do Postgres quando o banco recusa ("" se nem chegou nele). */
type Falha = { erro: string };
const falha = (error: { code?: string } | null): Falha => ({ erro: error?.code ?? SEM_RESPOSTA });
export const JA_EXISTE = "23505";
export const SEM_COFRE = "23503";
/** A conexão caiu: o pedido pode não ter chegado, ou o banco gravou e a resposta se perdeu. */
export const SEM_RESPOSTA = "";

export type Lido = { cofre: RegistroDoCofre | null; linhas: LinhaDoLogin[] };

export async function lerTudo(): Promise<Lido | Falha> {
  const [cofre, linhas] = await Promise.all([
    supabase.from("vaults").select(COLUNAS_COFRE).maybeSingle(),
    supabase.from("logins").select(COLUNAS_LOGIN),
  ]);
  if (cofre.error || linhas.error) return falha(cofre.error ?? linhas.error);
  return { cofre: cofre.data as RegistroDoCofre | null, linhas: (linhas.data ?? []) as LinhaDoLogin[] };
}

export async function inserirCofre(r: Omit<RegistroDoCofre, "version">): Promise<RegistroDoCofre | Falha> {
  const { data, error } = await supabase.from("vaults").insert(r).select(COLUNAS_COFRE).single();
  return error || !data ? falha(error) : (data as RegistroDoCofre);
}

// `null`: a versão lida já não é a do banco (mudou em outro aparelho).
export async function atualizarCofre(cofre: RegistroDoCofre, campos: Partial<CamposDaSenha & CamposDoCodigo>): Promise<RegistroDoCofre | null | Falha> {
  const { data, error } = await supabase
    .from("vaults")
    .update({ ...campos, version: cofre.version + 1 })
    .eq("id", cofre.id)
    .eq("version", cofre.version)
    .select(COLUNAS_COFRE);
  return error ? falha(error) : (((data ?? []) as RegistroDoCofre[])[0] ?? null);
}

/** Os logins vão junto, pela cascata. */
export async function apagarCofre(id: string): Promise<boolean> {
  const { error } = await supabase.from("vaults").delete().eq("id", id);
  return !error;
}

export async function inserirLogin(l: NovoLogin): Promise<LinhaDoLogin | Falha> {
  const { data, error } = await supabase.from("logins").insert(l).select(COLUNAS_LOGIN).single();
  return error || !data ? falha(error) : (data as LinhaDoLogin);
}

export async function atualizarLogin(
  id: string,
  versao: number,
  campos: Pick<LinhaDoLogin, "name" | "site" | "favorite" | "content" | "content_iv">,
): Promise<LinhaDoLogin | null | Falha> {
  const { data, error } = await supabase
    .from("logins")
    .update({ ...campos, version: versao + 1 })
    .eq("id", id)
    .eq("version", versao)
    .select(COLUNAS_LOGIN);
  return error ? falha(error) : (((data ?? []) as LinhaDoLogin[])[0] ?? null);
}

/** Favorito e última cópia: não são mudança do login, a versão fica. */
export async function marcarLogin(id: string, campos: Partial<Pick<LinhaDoLogin, "favorite" | "last_copied_at">>): Promise<boolean> {
  const { error } = await supabase.from("logins").update(campos).eq("id", id);
  return !error;
}

export async function apagarLogin(id: string): Promise<boolean> {
  const { error } = await supabase.from("logins").delete().eq("id", id);
  return !error;
}
