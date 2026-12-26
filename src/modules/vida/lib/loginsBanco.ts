import { supabase } from "@/integrations/supabase/client";
import { falha, type Falha } from "./cofreBanco";

// Os logins no banco: só linhas já cifradas passam por aqui (migration 20261224120000_vida_logins.sql).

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
/** As colunas que mudam junto com o texto cifrado. */
export type LoginAVista = Pick<LinhaDoLogin, "name" | "site" | "favorite">;
type Cifrado = Pick<LinhaDoLogin, "content" | "content_iv">;

const COLUNAS = "id, name, site, favorite, content, content_iv, version, last_copied_at, updated_at";

export async function lerLogins(): Promise<LinhaDoLogin[] | Falha> {
  const { data, error } = await supabase.from("logins").select(COLUNAS);
  return error ? falha(error) : ((data ?? []) as LinhaDoLogin[]);
}

export async function inserirLogin(l: LoginAVista & Cifrado & { id: string; vault_id: string }): Promise<LinhaDoLogin | Falha> {
  const { data, error } = await supabase.from("logins").insert(l).select(COLUNAS).single();
  return error || !data ? falha(error) : (data as LinhaDoLogin);
}

// `null`: a versão lida já não é a do banco (mudou em outro aparelho).
export async function atualizarLogin(id: string, versao: number, campos: LoginAVista & Cifrado): Promise<LinhaDoLogin | null | Falha> {
  const { data, error } = await supabase
    .from("logins")
    .update({ ...campos, version: versao + 1 })
    .eq("id", id)
    .eq("version", versao)
    .select(COLUNAS);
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
