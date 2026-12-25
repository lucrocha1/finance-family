export function normalizarTitulo(t: string): string {
  return t.trim().toLowerCase();
}

// Mesma regra do gatilho do banco (20261221150000_conhecimento.sql): o título citado é o que vem antes
// de |, # ou ^. O gatilho ainda descarta o link para a própria página; aqui não há o título dela.
const LINK = /\[\[([^[\]|#^]+)(?:[#^][^[\]|]*)?(?:\|[^[\]]*)?\]\]/g;

/** Uma linha só com a citação de uma frase, `![[Nome]]`: o título, a âncora e o texto depois de |. */
export const LINHA_DE_CITACAO = /^ {0,3}!\[\[([^[\]|#^\n]+)([#^][^[\]|\n]*)?(?:\|([^[\]\n]*))?\]\][ \t]*(?:\n+|$)/;

/** Títulos citados como foram escritos (sem aparar), na ordem, com repetição. */
export function titulosEscritos(md: string): string[] {
  return Array.from(md.matchAll(LINK), (m) => m[1].trim()).filter((t) => t !== "");
}

export function extrairLinks(md: string): string[] {
  return Array.from(new Set(titulosEscritos(md).map(normalizarTitulo)));
}

export function erroNoTitulo(t: string): string | null {
  const s = t.trim();
  if (s === "") return "Dê um título.";
  if (s.length > 200) return "O título pode ter até 200 caracteres.";
  if (/[[\]|#^]/.test(s)) return "O título não pode ter [ ] | # ^.";
  return null;
}

export function semAcento(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filtrarPorTitulo<T extends { title: string }>(itens: T[], q: string): T[] {
  const busca = semAcento(q.trim());
  if (busca === "") return itens;
  const achados = itens.filter((i) => semAcento(i.title).includes(busca));
  return [
    ...achados.filter((i) => semAcento(i.title).startsWith(busca)),
    ...achados.filter((i) => !semAcento(i.title).startsWith(busca)),
  ];
}
