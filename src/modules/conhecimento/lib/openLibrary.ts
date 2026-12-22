// A base de livros de fora. Só o que a pessoa digitou na busca vai para lá: sem cookie, sem endereço de
// origem e sem nada do Flow.
import { tituloValido } from "./livros";

export type LivroAchado = {
  chave: string;
  edicao: string | null;
  title: string;
  author: string | null;
  ano: number | null;
  paginas: number | null;
  capa: number | null;
};

const SITE = "https://openlibrary.org";
const MAX_DE_RESULTADOS = 6;
// Os limites de `notes.author` e `notes.pages`.
const MAX_DO_AUTOR = 200;
const MAX_DE_PAGINAS = 20_000;
// Sem o `key`, o serviço não devolve nenhuma edição.
const CAMPOS = [
  "key",
  "title",
  "author_name",
  "number_of_pages_median",
  "cover_i",
  "first_publish_year",
  "editions",
  "editions.key",
  "editions.title",
  "editions.language",
  "editions.cover_i",
].join(",");

type Objeto = Record<string, unknown>;

const objeto = (v: unknown): Objeto => (v && typeof v === "object" ? (v as Objeto) : {});
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const inteiro = (v: unknown, max = Number.MAX_SAFE_INTEGER): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= max ? v : null;

function autores(v: unknown): string | null {
  const nomes = Array.isArray(v) ? v.map(texto).filter(Boolean).join(", ") : "";
  return Array.from(nomes).slice(0, MAX_DO_AUTOR).join("").trimEnd() || null;
}

const pedir = (url: string, signal: AbortSignal) =>
  fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });

export function urlDaBusca(q: string): string {
  return `${SITE}/search.json?${new URLSearchParams({ q, lang: "pt", limit: String(MAX_DE_RESULTADOS), fields: CAMPOS })}`;
}

/** Título e capa vêm da edição em português; sem ela, da obra. */
export function lerResultados(json: unknown): LivroAchado[] {
  const docs = objeto(json).docs;
  if (!Array.isArray(docs)) return [];
  return docs
    .flatMap((item): LivroAchado[] => {
      const obra = objeto(item);
      const edicoes = objeto(obra.editions).docs;
      const edicao = objeto(Array.isArray(edicoes) ? edicoes[0] : null);
      const chave = texto(obra.key);
      const titulo = texto(edicao.title) ?? texto(obra.title);
      if (!chave || !titulo) return [];
      return [
        {
          chave,
          edicao: texto(edicao.key),
          title: tituloValido(titulo),
          author: autores(obra.author_name),
          ano: inteiro(obra.first_publish_year),
          paginas: inteiro(obra.number_of_pages_median, MAX_DE_PAGINAS),
          capa: inteiro(edicao.cover_i) ?? inteiro(obra.cover_i),
        },
      ];
    })
    .slice(0, MAX_DE_RESULTADOS);
}

export async function buscarLivros(q: string, sinal: AbortSignal): Promise<LivroAchado[]> {
  const resposta = await pedir(urlDaBusca(q), sinal);
  if (!resposta.ok) throw new Error(`Open Library respondeu ${resposta.status}`);
  const corpo: unknown = await resposta.json();
  // Um aviso no lugar da lista não é "nada achado": a tela oferece tentar de novo.
  if (!Array.isArray(objeto(corpo).docs)) throw new Error("Open Library respondeu sem a lista de livros");
  return lerResultados(corpo);
}

export async function paginasDaEdicao(edicao: string, sinal: AbortSignal): Promise<number | null> {
  // A chave vem de fora e vira endereço: só o formato de uma edição.
  if (!/^\/books\/OL\d+M$/.test(edicao)) return null;
  try {
    const resposta = await pedir(`${SITE}${edicao}.json`, sinal);
    if (!resposta.ok) return null;
    return inteiro(objeto(await resposta.json()).number_of_pages, MAX_DE_PAGINAS);
  } catch {
    return null;
  }
}

/** `default=false`: sem capa o serviço responde 404, em vez de uma imagem em branco. */
export function urlDaCapa(capa: number, tamanho: "M" | "L"): string {
  return `https://covers.openlibrary.org/b/id/${capa}-${tamanho}.jpg?default=false`;
}

export async function baixarCapa(capa: number, sinal: AbortSignal): Promise<File | null> {
  try {
    const resposta = await pedir(urlDaCapa(capa, "L"), sinal);
    const tipo = resposta.headers.get("content-type") ?? "";
    if (!resposta.ok || !tipo.startsWith("image/")) return null;
    return new File([await resposta.arrayBuffer()], `capa-${capa}`, { type: tipo });
  } catch {
    return null;
  }
}
