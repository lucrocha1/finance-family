import { format, parseISO } from "date-fns";

import { normalizarTitulo, semAcento } from "./links";
import type { Pagina, Status } from "./tipos";

export function contadorDosLivros(
  paginas: Pagina[],
  ano: number,
): { lidosNoAno: number; lendo: number; queroLer: number; paginasNoAno: number; frases: number } {
  const livros = paginas.filter((p) => p.kind === "livro");
  // Só o Lido: um livro que voltou para Lendo guarda a data escondida.
  const noAno = livros.filter((l) => l.status === "concluido" && l.finished_on?.startsWith(`${ano}-`));
  return {
    lidosNoAno: noAno.length,
    lendo: livros.filter((l) => l.status === "em_andamento").length,
    queroLer: livros.filter((l) => l.status === "quero").length,
    paginasNoAno: noAno.reduce((soma, l) => soma + (l.pages ?? 0), 0),
    frases: paginas.filter((p) => p.kind === "frase").length,
  };
}

/** "AAAA-MM-DD" do banco como se lê na tela. */
export const dataNaTela = (dia: string) => format(parseISO(dia), "dd/MM/yyyy");

export const paginasNaTela = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "página" : "páginas"}`;

export function filtrarLivros(livros: Pagina[], q: string, assunto: string | null): Pagina[] {
  const busca = semAcento(q.trim());
  return livros.filter(
    (l) =>
      (assunto === null || l.subject_id === assunto) &&
      [l.title, l.author].some((t) => semAcento(t ?? "").includes(busca)),
  );
}

/** Uma seção da Estante: Lendo e Lidos pela data mais recente (sem data no fim), Quero ler pelo adicionado. */
export function ordenarEstante(livros: Pagina[], status: Status): Pagina[] {
  const data = (l: Pagina) =>
    (status === "quero" ? l.created_at : status === "concluido" ? l.finished_on : l.started_on) ?? "";
  return livros
    .filter((l) => l.status === status)
    .sort((a, b) => data(b).localeCompare(data(a)) || b.created_at.localeCompare(a.created_at));
}

const MAX_DO_TITULO = 200;
const MAX_DO_AUTOR_NO_NOME = 100;

const semProibidos = (t: string) => t.replace(/[[\]|#^]/g, "").replace(/\s+/g, " ").trim();
// Por caractere, como o banco conta.
const cortar = (t: string, max: number) => Array.from(t).slice(0, max).join("").trimEnd();

export function tituloValido(t: string): string {
  return cortar(semProibidos(t), MAX_DO_TITULO) || "Sem título";
}

/** Mesmo título e mesmo autor, sem acento e sem maiúscula, também quando o livro entrou com sufixo. */
export function livroRepetido(livros: Pagina[], novo: { title: string; author: string | null }): Pagina | null {
  const chave = (t: string | null) => semAcento((t ?? "").trim());
  const titulo = chave(tituloValido(novo.title));
  const autor = chave(novo.author);
  // O que nomeDoLivro põe depois do título quando ele já é de outra página.
  const doAutor = autor ? ` (${chave(cortar(semProibidos(novo.author ?? ""), MAX_DO_AUTOR_NO_NOME))})` : "";
  const eOMesmo = (nome: string) => {
    if (nome === titulo) return true;
    if (!nome.startsWith(titulo + doAutor)) return false;
    const resto = nome.slice(titulo.length + doAutor.length);
    // Até dois algarismos: "(1951)" é o ano de outra edição, e não o número que o nomeDoLivro põe.
    return autor ? /^( \([1-9]?\d\))?$/.test(resto) : /^ \([1-9]?\d\)$/.test(resto);
  };
  return livros.find((l) => l.kind === "livro" && chave(l.author) === autor && eOMesmo(chave(l.title))) ?? null;
}

/** O título do livro novo; se já é de outra página, com o autor e, se preciso, um número. */
export function nomeDoLivro(title: string, author: string | null, titulos: string[]): string {
  const usados = new Set(titulos.map(normalizarTitulo));
  const livre = (nome: string) => !usados.has(normalizarTitulo(nome));
  const base = tituloValido(title);
  if (livre(base)) return base;
  const com = (sufixo: string) => cortar(base, MAX_DO_TITULO - Array.from(sufixo).length) + sufixo;
  const autor = cortar(semProibidos(author ?? ""), MAX_DO_AUTOR_NO_NOME);
  const doAutor = autor ? ` (${autor})` : "";
  if (doAutor && livre(com(doAutor))) return com(doAutor);
  let n = 2;
  while (!livre(com(`${doAutor} (${n})`))) n++;
  return com(`${doAutor} (${n})`);
}

/** Só as datas que a tela mostra são conferidas: Começou em Lendo e Lido, Terminou em Lido. */
export function erroNasDatas(
  d: { status: Status; started_on: string | null; finished_on: string | null },
  hoje: string,
): { campo: "started_on" | "finished_on"; erro: string } | null {
  const inicio = d.status === "quero" ? null : d.started_on;
  const fim = d.status === "concluido" ? d.finished_on : null;
  const futura = "A data não pode ser depois de hoje.";
  if (inicio && inicio > hoje) return { campo: "started_on", erro: futura };
  if (fim && fim > hoje) return { campo: "finished_on", erro: futura };
  if (inicio && fim && fim < inicio) return { campo: "finished_on", erro: "Terminou não pode ser antes de Começou." };
  return null;
}
