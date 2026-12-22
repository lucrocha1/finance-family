import { normalizarTitulo } from "./links";

export function proximoSemTitulo(titulos: string[]): string {
  const usados = new Set(titulos.map(normalizarTitulo));
  if (!usados.has("sem título")) return "Sem título";
  let n = 2;
  while (usados.has(`sem título ${n}`)) n++;
  return `Sem título ${n}`;
}

function limpar(md: string): string {
  return md
    .replace(/```[\s\S]*?(```|$)/g, " ")
    // O ! da frase citada sai junto: prévias e trechos mostram só o nome.
    .replace(/!?\[\[([^[\]|#^]*)(?:[#^][^[\]|]*)?\|([^[\]]*)\]\]/g, "$2")
    .replace(/!?\[\[([^[\]|#^]*)(?:[#^][^[\]|]*)?\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[\[|\]\]/g, "")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function textoSimples(md: string, max = 200): string {
  return limpar(md).slice(0, max).trimEnd();
}

const especiais = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function trechoEmVolta(md: string, titulo: string, raio = 80): string | null {
  const m = new RegExp(`\\[\\[\\s*${especiais(titulo.trim())}\\s*(?=[\\]|#^])`, "i").exec(md);
  if (!m) return null;
  const fim = md.indexOf("]]", m.index);
  const depoisDoLink = fim === -1 ? m.index + m[0].length : fim + 2;
  const ini = Math.max(0, m.index - raio);
  const fimJanela = Math.min(md.length, depoisDoLink + raio);
  // A citação da própria frase sai do trecho: quem lê já está vendo a frase.
  const citacao = new RegExp(`!\\[\\[\\s*${especiais(titulo.trim())}\\s*(?:[#^|][^[\\]]*)?\\]\\]`, "gi");
  const texto = limpar(md.slice(ini, fimJanela).replace(citacao, ""));
  if (texto === "") return "";
  return `${ini > 0 ? "…" : ""}${texto}${fimJanela < md.length ? "…" : ""}`;
}

// Letra a letra (mantém o comprimento): sem acento e minúscula.
function dobrar(s: string): string {
  let r = "";
  for (const c of s) {
    const f = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    r += f.length === c.length ? f : c;
  }
  return r;
}

const ehPalavra = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);

// Trechos onde não se liga nada: blocos e código em linha, links [[ ]] que já existem, links e imagens do
// Markdown inteiros (no texto, um link ficaria dentro do outro; no endereço, o link quebraria), endereços
// entre < > e endereços soltos. O banco deixa de fora os mesmos trechos (note_unlinked_mentions).
const PROTEGIDOS = [
  /```[\s\S]*?(```|$)/g,
  /`[^`\n]*`/g,
  /\[\[[^\]]*\]\]/g,
  /!?\[[^\]]*\]\([^)]*\)/g,
  /<[a-z][a-z0-9+.-]*:[^>\s]*>/gi,
  /https?:\/\/\S+/gi,
  /www\.\S+/gi,
];

function trechosProtegidos(md: string): [number, number][] {
  const r: [number, number][] = [];
  for (const re of PROTEGIDOS) for (const m of md.matchAll(re)) r.push([m.index, m.index + m[0].length]);
  return r;
}

export function ligarPrimeiraMencao(md: string, titulo: string): string | null {
  const alvo = dobrar(titulo.trim());
  if (alvo === "") return null;
  const dobrado = dobrar(md);
  const protegidos = trechosProtegidos(md);
  let de = 0;
  for (;;) {
    const i = dobrado.indexOf(alvo, de);
    if (i === -1) return null;
    de = i + 1;
    const fim = i + alvo.length;
    if (ehPalavra(dobrado[i - 1]) || ehPalavra(dobrado[fim])) continue;
    if (protegidos.some(([a, b]) => i < b && fim > a)) continue;
    const escrito = md.slice(i, fim);
    const link = escrito === titulo.trim() ? `[[${escrito}]]` : `[[${titulo.trim()}|${escrito}]]`;
    return md.slice(0, i) + link + md.slice(fim);
  }
}

export function titulosDoTexto(md: string): { nivel: 1 | 2 | 3; texto: string; indice: number }[] {
  const saida: { nivel: 1 | 2 | 3; texto: string; indice: number }[] = [];
  let cerca: string | null = null;
  for (const linha of md.split("\n")) {
    const f = /^\s{0,3}(```|~~~)/.exec(linha);
    if (f) {
      if (cerca === null) cerca = f[1];
      else if (cerca === f[1]) cerca = null;
      continue;
    }
    if (cerca !== null) continue;
    const h = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(linha);
    if (h) saida.push({ nivel: h[1].length as 1 | 2 | 3, texto: h[2], indice: saida.length });
  }
  return saida;
}
