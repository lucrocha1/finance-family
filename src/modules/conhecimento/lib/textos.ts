import { normalizarTitulo } from "./links";

export function proximoSemTitulo(titulos: string[]): string {
  const usados = new Set(titulos.map(normalizarTitulo));
  if (!usados.has("sem título")) return "Sem título";
  let n = 2;
  while (usados.has(`sem título ${n}`)) n++;
  return `Sem título ${n}`;
}

const PONTUACAO = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const PRIMEIRA_GUARDADA = 0xfdd0;

function limpar(md: string): string {
  return md
    .replace(/```[\s\S]*?(```|$)/g, " ")
    // A pontuação com barra (`1\.`, `\*`) é texto: fica guardada, sem a barra, num caractere que não existe em texto
    // nenhum, e volta no fim. No código a barra é dele.
    .replace(/(`+).+?\1|\\([!-/:-@[-`{-~])/g, (tudo, _crases, sinal?: string) =>
      sinal ? String.fromCharCode(PRIMEIRA_GUARDADA + PONTUACAO.indexOf(sinal)) : tudo,
    )
    // O ! da frase citada sai junto: prévias e trechos mostram só o nome.
    .replace(/!?\[\[([^[\]|#^]*)(?:[#^][^[\]|]*)?\|([^[\]]*)\]\]/g, "$2")
    .replace(/!?\[\[([^[\]|#^]*)(?:[#^][^[\]|]*)?\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[\[|\]\]/g, "")
    // A caixa do item de tarefa sai com o marcador dele.
    .replace(/^\s*(?:[-*+]|\d+\.)\s+\[[ xX]\](?:\s+|$)/gm, "")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/[\uFDD0-\uFDEF]/g, (guardada) => PONTUACAO[guardada.charCodeAt(0) - PRIMEIRA_GUARDADA])
    .replace(/\s+/g, " ")
    .trim();
}

export function textoSimples(md: string, max = 200): string {
  return limpar(md).slice(0, max).trimEnd();
}

const especiais = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Marca o link no texto enquanto ele é limpo. O banco não guarda este caractere: ele não está em nenhum texto.
const MARCA = "\u0000";

/**
 * O que há em volta do primeiro link para o título; vazio quando não há nada além do nome. A limpeza vem antes
 * do corte: um link vizinho cortado no meio deixaria as marcas do Markdown à mostra. O corte é por caractere: um
 * emoji partido viraria um sinal quebrado.
 */
export function trechoEmVolta(md: string, titulo: string, raio = 80): string | null {
  const nome = titulo.trim();
  // O "!" escrito na frente de um link sozinho na linha é gravado com a barra.
  const links = new RegExp(`(\\\\?!)?\\[\\[\\s*${especiais(nome)}\\s*(?:[#^][^[\\]|]*)?(?:\\|[^[\\]]*)?\\]\\]`, "gi");
  let tamanhoDoLink = -1;
  const marcado = md.replace(links, (link, citacao: string | undefined) => {
    // A citação da própria frase sai do trecho: quem lê já está vendo a frase.
    const texto = citacao ? "" : link;
    if (tamanhoDoLink >= 0) return texto;
    tamanhoDoLink = Array.from(limpar(texto)).length;
    return MARCA + texto;
  });
  if (tamanhoDoLink < 0) return null;
  const [antes, depois] = limpar(marcado).split(MARCA).map((parte) => Array.from(parte));
  // O link estava num trecho que a limpeza tira (um bloco de código).
  if (depois === undefined) return "";
  const fim = tamanhoDoLink + raio;
  const texto = [...antes.slice(-raio), ...depois.slice(0, fim)].join("").replace(/\s+/g, " ").trim();
  if (texto === "" || normalizarTitulo(texto) === normalizarTitulo(nome)) return "";
  return `${antes.length > raio ? "…" : ""}${texto}${depois.length > fim ? "…" : ""}`;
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
