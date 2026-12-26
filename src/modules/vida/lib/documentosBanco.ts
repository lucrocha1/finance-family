import { supabase } from "@/integrations/supabase/client";
import type { Bytes } from "./cofre";
import { falha, type Falha } from "./cofreBanco";

// Os documentos no banco e os arquivos deles no armazenamento: só passa por aqui o que fica à vista e o que já está
// cifrado (migration 20261226120000_vida_documentos.sql). Um arquivo só sai do armazenamento se o banco o registrou
// como retirado (`limparLixo`); as exceções estão em hooks/useDocumentos.ts (`desistir`) e em `apagarPasta`.

export type LinhaDoDocumento = {
  id: string;
  version: number;
  kind: string;
  name: string;
  expires_on: string | null;
  remind_before: string[];
  place: string | null;
  files: string[];
  content: string;
  content_iv: string;
};
type Cifrado = Pick<LinhaDoDocumento, "content" | "content_iv">;
/** As colunas que mudam junto com o texto cifrado. */
export type DocumentoAVista = Omit<LinhaDoDocumento, "id" | "version" | keyof Cifrado>;

/** O documento traz um arquivo que já saiu de algum lugar: ele pode não existir mais. */
export const JA_APAGADO = "DOC01";

const COLUNAS = "id, version, kind, name, expires_on, remind_before, place, files, content, content_iv";

export async function lerDocumentos(): Promise<LinhaDoDocumento[] | Falha> {
  const { data, error } = await supabase.from("documents").select(COLUNAS);
  return error ? falha(error) : ((data ?? []) as LinhaDoDocumento[]);
}

export async function inserirDocumento(d: DocumentoAVista & Cifrado & { id: string; vault_id: string }): Promise<LinhaDoDocumento | Falha> {
  const { data, error } = await supabase.from("documents").insert(d).select(COLUNAS).single();
  return error || !data ? falha(error) : (data as LinhaDoDocumento);
}

// `null`: a versão lida já não é a do banco (mudou em outro aparelho).
export async function atualizarDocumento(id: string, versao: number, campos: DocumentoAVista & Cifrado): Promise<LinhaDoDocumento | null | Falha> {
  const { data, error } = await supabase
    .from("documents")
    .update({ ...campos, version: versao + 1 })
    .eq("id", id)
    .eq("version", versao)
    .select(COLUNAS);
  return error ? falha(error) : (((data ?? []) as LinhaDoDocumento[])[0] ?? null);
}

export async function apagarDocumento(id: string): Promise<boolean> {
  const { error } = await supabase.from("documents").delete().eq("id", id);
  return !error;
}

/** Quais destes já saíram de um documento. Nulo se não deu para ler. */
export async function quaisSairam(arquivos: string[]): Promise<string[] | null> {
  const { data, error } = await supabase.from("document_trash").select("file_id").in("file_id", arquivos);
  return error ? null : ((data ?? []) as { file_id: string }[]).map((l) => l.file_id);
}

// ── Armazenamento ────────────────────────────────────────────────────
const bucket = () => supabase.storage.from("documentos");
/** Por pedido, ao apagar. */
const LOTE = 100;

export const caminho = (usuario: string, cofre: string, arquivo: string) => `${usuario}/${cofre}/${arquivo}`;

/** Já estar lá conta como enviado: um arquivo nunca muda, e a resposta de antes pode ter se perdido. */
export async function enviarArquivo(onde: string, cifrado: Bytes): Promise<boolean> {
  const { error } = await bucket().upload(onde, cifrado, { contentType: "application/octet-stream", cacheControl: "0", upsert: false });
  return !error || (error as { statusCode?: string }).statusCode === "409" || /already exists/i.test(error.message);
}

export async function baixarArquivo(onde: string): Promise<Bytes> {
  const { data, error } = await bucket().download(onde, undefined, { cache: "no-store" });
  if (error || !data) throw new Error("O arquivo não veio.");
  return new Uint8Array(await data.arrayBuffer());
}

/** Falso se o armazenamento não confirmou. */
export async function apagarArquivos(caminhos: string[]): Promise<boolean> {
  for (let i = 0; i < caminhos.length; i += LOTE) {
    const { error } = await bucket().remove(caminhos.slice(i, i + LOTE));
    if (error) return false;
  }
  return true;
}

/** Esvazia a pasta de um cofre que já se sabe apagado. Se o armazenamento falhar, sobra arquivo que ninguém abre. */
export async function apagarPasta(usuario: string, cofre: string): Promise<void> {
  let antes: string | undefined;
  for (;;) {
    // Sempre do começo: o que já saiu não conta mais.
    const { data, error } = await bucket().list(`${usuario}/${cofre}`, { limit: LOTE });
    const nomes = (data ?? []).map((a) => a.name);
    // O primeiro ainda é o mesmo: nada saiu da última vez, e insistir não teria fim.
    if (error || nomes.length === 0 || nomes[0] === antes) return;
    antes = nomes[0];
    if (!(await apagarArquivos(nomes.map((n) => caminho(usuario, cofre, n))))) return;
  }
}

/** Apaga o que o banco registrou como retirado, e só marca como apagado depois de o armazenamento confirmar. */
export async function limparLixo(): Promise<void> {
  const { data, error } = await supabase.from("document_trash").select("file_id, user_id, vault_id").is("erased_at", null);
  if (error) return;
  const linhas = (data ?? []) as { file_id: string; user_id: string; vault_id: string }[];
  for (let i = 0; i < linhas.length; i += LOTE) {
    const lote = linhas.slice(i, i + LOTE);
    if (!(await apagarArquivos(lote.map((l) => caminho(l.user_id, l.vault_id, l.file_id))))) return;
    const ids = lote.map((l) => l.file_id);
    await supabase.from("document_trash").update({ erased_at: new Date().toISOString() }).in("file_id", ids).is("erased_at", null);
  }
}
