import { supabase } from "@/integrations/supabase/client";
import type { CamposDaSenha, CamposDoCodigo, RegistroDoCofre } from "./cofre";

// O cofre no banco (`vaults`), e como as telas dele leem uma falha. Só passa por aqui o que já está cifrado
// (migration 20261224120000_vida_logins.sql). As tabelas do cofre ficam fora do cache do app (src/lib/semCache.ts).

/** O código do Postgres quando o banco recusa ("" se nem chegou nele). */
export type Falha = { erro: string };
export const JA_EXISTE = "23505";
export const SEM_COFRE = "23503";
/** A conexão caiu: o pedido pode não ter chegado, ou o banco gravou e a resposta se perdeu. */
export const SEM_RESPOSTA = "";
export const falha = (error: { code?: string } | null): Falha => ({ erro: error?.code ?? SEM_RESPOSTA });
export const ehFalha = (x: unknown): x is Falha => typeof x === "object" && x !== null && "erro" in x;

const COLUNAS =
  "id, kdf_iterations, password_salt, password_wrapped_key, password_iv, recovery_salt, recovery_wrapped_key, recovery_iv, version";

export async function lerCofre(): Promise<{ cofre: RegistroDoCofre | null } | Falha> {
  const { data, error } = await supabase.from("vaults").select(COLUNAS).maybeSingle();
  return error ? falha(error) : { cofre: data as RegistroDoCofre | null };
}

export async function inserirCofre(r: Omit<RegistroDoCofre, "version">): Promise<RegistroDoCofre | Falha> {
  const { data, error } = await supabase.from("vaults").insert(r).select(COLUNAS).single();
  return error || !data ? falha(error) : (data as RegistroDoCofre);
}

// `null`: a versão lida já não é a do banco (mudou em outro aparelho).
export async function atualizarCofre(cofre: RegistroDoCofre, campos: Partial<CamposDaSenha & CamposDoCodigo>): Promise<RegistroDoCofre | null | Falha> {
  const { data, error } = await supabase
    .from("vaults")
    .update({ ...campos, version: cofre.version + 1 })
    .eq("id", cofre.id)
    .eq("version", cofre.version)
    .select(COLUNAS);
  return error ? falha(error) : (((data ?? []) as RegistroDoCofre[])[0] ?? null);
}

/** O que está no cofre vai junto, pela cascata. Falso: este cofre já não estava lá. */
export async function apagarCofre(id: string): Promise<boolean | Falha> {
  const { data, error } = await supabase.from("vaults").delete().eq("id", id).select("id");
  return error ? falha(error) : (data ?? []).length > 0;
}

/** Quantos há, para dizer o que se perde. Nulo se não deu para contar. */
export async function contar(tabela: "logins" | "documents"): Promise<number | null> {
  const { count, error } = await supabase.from(tabela).select("id", { count: "exact", head: true });
  return error ? null : count;
}
