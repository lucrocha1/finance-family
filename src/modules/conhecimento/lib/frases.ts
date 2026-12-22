import { diaDeSaoPaulo } from "./dia";
import { MAX_FRASE } from "./limites";
import { normalizarTitulo, semAcento } from "./links";
import { FONTE_LABEL } from "./nomes";
import type { NovaPagina, Pagina, PaginaResumo, TipoDePagina } from "./tipos";

const PARES_DE_ASPAS = [['"', '"'], ["'", "'"], ["“", "”"], ["‘", "’"], ["«", "»"]];

/** O texto da frase como é guardado: a tela já põe as aspas, então o par que envolve tudo sai. */
export function limparFrase(t: string): string {
  const s = t.replace(/\r\n/g, "\n").trim();
  const miolo = s.slice(1, -1);
  const envolvida =
    s.length >= 2 &&
    PARES_DE_ASPAS.some(([a, b]) => s.startsWith(a) && s.endsWith(b) && !miolo.includes(a) && !miolo.includes(b));
  return envolvida ? miolo.trim() : s;
}

/** A frase no tamanho que o banco aceita, contada como ele conta: um emoji é um caractere só. */
export function caberNaFrase(t: string): string {
  if (t.length <= MAX_FRASE) return t;
  return Array.from(t).slice(0, MAX_FRASE).join("");
}

const MAX_DO_NOME = 60;

/** As primeiras palavras da frase, sem o que um título não pode ter e sem repetir um título em uso. */
export function nomeDaFrase(quote: string, titulos: string[]): string {
  const texto = quote
    .replace(/[[\]|#^]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s"'“”‘’«»]+/, "");
  // Por caractere, como o banco conta: cortar no meio de um emoji estragaria o texto.
  const letras = Array.from(texto);
  let corte = texto;
  if (letras.length > MAX_DO_NOME) {
    // Um a mais, para o espaço logo depois da 60ª letra também valer como fim de palavra.
    const espaco = letras.slice(0, MAX_DO_NOME + 1).join("").lastIndexOf(" ");
    corte = espaco > 0 ? texto.slice(0, espaco) : letras.slice(0, MAX_DO_NOME).join("");
  }
  const base = corte.replace(/[\s"'“”‘’«».,;:!?…–—-]+$/, "") || "Frase";
  const usados = new Set(titulos.map(normalizarTitulo));
  let nome = base;
  for (let n = 2; usados.has(normalizarTitulo(nome)); n++) nome = `${base} (${n})`;
  return nome;
}

const PAGINAS_DO_LIVRO = /^\d+(\s*[-–]\s*\d+)?$/;
const TEMPO = /^\d+(:[0-5]\d){1,2}$/;

/** O lugar é texto livre; só ganha "p." ou "aos" quando dá para saber o que é. */
export function lugarDaFrase(place: string, origem: TipoDePagina | null): string {
  if (origem === "livro") return PAGINAS_DO_LIVRO.test(place) ? `p. ${place}` : place;
  // Uma nota como origem é um conteúdo que mudou de tipo.
  if (origem === "conteudo" || origem === "nota") return TEMPO.test(place) ? `aos ${place}` : place;
  return place;
}

/** O nome do campo do lugar: fora de um livro, também pode ser um minuto. */
export function rotuloDoLugar(origem: PaginaResumo | null): string {
  return origem && origem.kind !== "livro" ? "Minuto ou página" : "Página";
}

/** Em quantas páginas a frase é citada; a origem dela não conta. */
export const textoDasCitacoes = (n: number) => (n > 0 ? `citada em ${n}` : "ainda não citada");

/** "Sêneca · Sobre a brevidade da vida, p. 14"; sem nada, `null` (a tela diz "Sem origem"). */
export function linhaDaOrigem(frase: PaginaResumo, origem: PaginaResumo | null): string | null {
  const quem = frase.author || origem?.author;
  const lugar = frase.place ? lugarDaFrase(frase.place, origem?.kind ?? null) : null;
  // "Outro" não diz nada entre parênteses.
  const fonte = origem?.source && origem.source !== "outro" ? ` (${FONTE_LABEL[origem.source].toLowerCase()})` : "";
  const onde = [origem ? `${origem.title}${fonte}` : null, lugar].filter(Boolean).join(", ");
  // Sem origem, o lugar acompanha quem disse.
  return [quem, onde].filter(Boolean).join(origem ? " · " : ", ") || null;
}

export function lerCitacao(
  titulo: string,
  paginas: PaginaResumo[],
):
  | { tipo: "frase"; id: string; quote: string; origem: string | null }
  | { tipo: "pagina"; id: string; title: string }
  | { tipo: "nada" } {
  const nome = normalizarTitulo(titulo);
  const p = paginas.find((x) => normalizarTitulo(x.title) === nome);
  if (!p) return { tipo: "nada" };
  if (p.kind !== "frase") return { tipo: "pagina", id: p.id, title: p.title };
  const origem = paginas.find((x) => x.id === p.source_note_id) ?? null;
  return { tipo: "frase", id: p.id, quote: p.quote ?? "", origem: linhaDaOrigem(p, origem) };
}

/**
 * A mesma em todos os aparelhos, sem gravar nada: as frases de antes de hoje, em ordem do id (sorteado),
 * uma por dia. `passo` é o "Outra".
 */
export function fraseDoDia(frases: Pagina[], hoje: string, passo = 0): Pagina | null {
  const antes = frases.filter((f) => diaDeSaoPaulo(f.created_at) < hoje);
  const lista = [...(antes.length > 0 ? antes : frases)].sort((a, b) => a.id.localeCompare(b.id));
  if (lista.length === 0) return null;
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const numero = Date.UTC(ano, mes - 1, dia) / 86400000;
  return lista[(numero + passo) % lista.length];
}

// A primeira página do intervalo, ou o tempo em segundos; o resto conta como sem página.
function posicao(place: string | null): number {
  if (place && TEMPO.test(place)) return place.split(":").reduce((total, parte) => total * 60 + Number(parte), 0);
  return place && PAGINAS_DO_LIVRO.test(place) ? parseInt(place, 10) : Number.MAX_SAFE_INTEGER;
}

export function frasesDaOrigem(paginas: Pagina[], origemId: string): Pagina[] {
  return paginas
    .filter((p) => p.kind === "frase" && p.source_note_id === origemId)
    .sort((a, b) => posicao(a.place) - posicao(b.place) || a.created_at.localeCompare(b.created_at));
}

export type FiltroDeFrases = "todas" | "livros" | "conteudos" | "soltas";

export function filtrarFrases(paginas: Pagina[], filtro: FiltroDeFrases, q: string): Pagina[] {
  const porId = new Map(paginas.map((p) => [p.id, p]));
  // A frase pode ter várias linhas, e quem busca digita numa só.
  const paraBuscar = (t: string) => semAcento(t.replace(/\s+/g, " "));
  const busca = paraBuscar(q).trim();
  return paginas
    .filter((p) => {
      if (p.kind !== "frase") return false;
      const origem = p.source_note_id ? porId.get(p.source_note_id) : undefined;
      if (filtro === "soltas" && origem) return false;
      if (filtro === "livros" && origem?.kind !== "livro") return false;
      if (filtro === "conteudos" && (!origem || origem.kind === "livro")) return false;
      return [p.quote, p.title, p.author, origem?.title, origem?.author].some((t) => paraBuscar(t ?? "").includes(busca));
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type DadosDaFrase = { quote: string; source_note_id: string | null; place: string; author: string };

export function novaFrase(d: DadosDaFrase, origem: Pagina | null): NovaPagina {
  const quote = limparFrase(d.quote);
  return {
    kind: "frase",
    title: (titulos) => nomeDaFrase(quote, titulos),
    quote,
    source_note_id: d.source_note_id,
    place: d.place.trim() || null,
    author: d.author.trim() || null,
    subject_id: origem?.subject_id ?? null,
  };
}
