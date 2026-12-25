import {
  Extension,
  Node,
  mergeAttributes,
  type Extensions,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownRendererHelpers,
  type MarkdownToken,
  type MarkdownTokenizer,
} from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { Link } from "@tiptap/extension-link";
import { ListItem, OrderedList, TaskItem, TaskList } from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Markdown, type MarkdownExtensionOptions } from "@tiptap/markdown";
import { StarterKit } from "@tiptap/starter-kit";
import { Lexer } from "marked";
import {
  MARCA_DO_LINK,
  comCaixaNoFim,
  comEscapesDoFlow,
  continuaComLetra,
  escaparCitacao,
  escaparEndereco,
  escaparInicioDeLinha,
  escaparLegenda,
  escaparMarcador,
  lerMarcador,
  lerNoItem,
} from "./escapes";
import { FraseCitada, atributosDoLink, escreverLink } from "./FraseCitada";
import { escreverBloco, escreverItem, paragrafoVazio } from "./item";
import { LEITURA_DA_NUMERADA, comecaTabela } from "./numerada";

// O esquema do texto do Conhecimento e o seu Markdown (desenho, "O texto em Markdown"). É o mesmo no
// editor e nos testes; o editor só acrescenta extensões de tela, que não mudam o esquema nem o Markdown.

/** A quebra de linha simples é quebra de linha (`breaks`), como no Obsidian. */
export const OPCOES_DO_MARKDOWN: MarkdownExtensionOptions = {
  indentation: { style: "space", size: 2 },
  markedOptions: { gfm: true, breaks: true },
};

/** Um bloco guardado como estava, sem as linhas em branco que o leitor deixa em cima e embaixo. */
export function blocoCru(md: string | undefined): JSONContent {
  return { type: "markdownCru", attrs: { md: (md ?? "").replace(/^(?:[ \t]*\n)+|\n+$/g, "") } };
}

/** O Markdown de cada bloco filho, sem os vazios (parágrafo vazio não é conteúdo). */
function blocosEmMarkdown(no: JSONContent, h: MarkdownRendererHelpers): string[] {
  const blocos: string[] = [];
  let acima: JSONContent | undefined;
  no.content?.forEach((filho, i) => {
    const md = paragrafoVazio(filho) ? "" : escreverBloco(filho, i, h, acima);
    if (md.trim() === "") return;
    blocos.push(md);
    acima = filho;
  });
  return blocos;
}

/** Prefixa cada linha com `> `; a linha vazia, e a que separa os blocos, fica só `>`. */
function citar(blocos: string[]): string {
  return blocos
    .map((bloco) =>
      bloco
        .split("\n")
        .map((linha) => (linha.trim() === "" ? ">" : `> ${linha}`))
        .join("\n"),
    )
    .join("\n>\n");
}

// --- Link para página: [[Título]], [[Título#Seção]], [[Título^bloco]], [[Título|texto mostrado]] ---
// Mesma regra de lib/links.ts e do gatilho do banco: o título é o que vem antes de |, # ou ^.
const LINK_DE_PAGINA = /^\[\[([^[\]|#^]+)([#^][^[\]|]*)?(?:\|([^[\]]*))?\]\]/;

export const WikiLink = Node.create({
  name: "wikiLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes: atributosDoLink,

  parseHTML() {
    return [{ tag: "span[data-wiki-link]" }];
  },

  // O que aparece: o texto mostrado, ou o título (também em [[Título|]]).
  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes({ "data-wiki-link": "" }, HTMLAttributes), node.attrs.texto || node.attrs.titulo];
  },

  renderText({ node }) {
    return node.attrs.texto || node.attrs.titulo;
  },

  markdownTokenizer: {
    name: "wikiLink",
    level: "inline",
    start: (src) => src.indexOf("[["),
    tokenize(src) {
      const m = LINK_DE_PAGINA.exec(src);
      if (!m) return undefined;
      return { type: "wikiLink", raw: m[0], titulo: m[1], ancora: m[2] ?? null, texto: m[3] ?? null };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("wikiLink", { titulo: token.titulo, ancora: token.ancora, texto: token.texto }),

  renderMarkdown: (node) => `${MARCA_DO_LINK}${escreverLink(node.attrs)}`,
});

// --- Destaque: > [!tipo] Título opcional, e o corpo nas linhas seguintes com > ---
// O tipo é qualquer palavra sem espaço (tipo desconhecido aparece como nota, mas volta igual).
const CABECA_DO_DESTAQUE = /^\[!([^\]\s]+)\](?:[ \t]+(.*))?$/;

/** A primeira linha do corpo não pode virar sublinhado de título (`---`, `===`) da linha do tipo. */
const PARECE_SUBLINHADO = /^ {0,3}(?:=+|-+)[ \t]*(?:\n|$)/;

export const Destaque = Node.create({
  name: "destaque",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tipo: {
        default: "nota",
        parseHTML: (el) => el.getAttribute("data-tipo") ?? "nota",
        renderHTML: (a) => ({ "data-tipo": a.tipo }),
      },
      titulo: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-titulo"),
        renderHTML: (a) => (a.titulo == null ? {} : { "data-titulo": a.titulo }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-destaque]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ "data-destaque": "" }, HTMLAttributes), 0];
  },

  // A leitura fica na citação (é o mesmo token do marked); aqui só a escrita.
  renderMarkdown: (node, h) => {
    const { tipo, titulo } = node.attrs ?? {};
    const cabeca = `> [!${tipo ?? "nota"}]${titulo ? ` ${titulo}` : ""}`;
    const blocos = blocosEmMarkdown(node, h);
    if (!blocos.length) return cabeca;
    const numeradaForaDoUm = node.content?.[0].type === "orderedList" && !/^1[.)]/.test(blocos[0]);
    const separador = numeradaForaDoUm || PARECE_SUBLINHADO.test(blocos[0]) ? "\n>\n" : "\n";
    return `${cabeca}${separador}${citar(blocos)}`;
  },
});

function lerDestaque(token: MarkdownToken, h: MarkdownParseHelpers): JSONContent | null {
  const [primeiro, ...resto] = token.tokens ?? [];
  if (primeiro?.type !== "paragraph") return null;
  const texto: string = primeiro.text ?? "";
  const fim = texto.indexOf("\n");
  const cabeca = CABECA_DO_DESTAQUE.exec(fim === -1 ? texto : texto.slice(0, fim));
  if (!cabeca) return null;

  // O resto do primeiro parágrafo (as linhas depois do tipo) é um parágrafo do corpo, lido pelo leitor
  // de parágrafo (que já transforma a imagem sozinha na linha num bloco de imagem).
  const continuacao = fim === -1 ? "" : texto.slice(fim + 1);
  const blocos: JSONContent[] = [];
  if (continuacao.trim() !== "") {
    if (!h.tokenizeInline) return null; // sem como ler o resto, fica citação (sem perder o texto)
    const tokens = h.tokenizeInline(continuacao);
    blocos.push(...h.parseChildren([{ type: "paragraph", raw: continuacao, text: continuacao, tokens }]));
  }
  blocos.push(...h.parseChildren(resto));

  return h.createNode("destaque", { tipo: cabeca[1], titulo: cabeca[2]?.trim() || null }, [
    ...(blocos.length ? blocos : [h.createNode("paragraph", undefined, [])]),
  ]);
}

/** Citação (`> `). O token do marked é o mesmo do destaque; o que começa com `[!tipo]` vira destaque. */
const Citacao = Blockquote.extend({
  parseMarkdown(token, h) {
    return lerDestaque(token, h) ?? this.parent?.(token, h) ?? [];
  },

  renderMarkdown: (node, h) => citar(blocosEmMarkdown(node, h)),
});

// --- Bloco de Markdown cru: o que o editor não conhece fica como estava ---
export const MarkdownCru = Node.create({
  name: "markdownCru",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      md: { default: "", rendered: false, parseHTML: (el) => el.textContent ?? "" },
    };
  },

  parseHTML() {
    // Antes da regra `pre` do bloco de código, que também casaria.
    return [{ tag: "pre[data-markdown-cru]", preserveWhitespace: "full", priority: 60 }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["pre", mergeAttributes({ "data-markdown-cru": "" }, HTMLAttributes), node.attrs.md];
  },

  renderMarkdown: (node) => node.attrs?.md ?? "",
});

/** Os blocos do marked que o esquema não tem viram Markdown cru com o texto do bloco. */
function lerComoCru(tokenName: string) {
  return Extension.create({
    name: `markdownCru_${tokenName}`,
    markdownTokenName: tokenName,
    parseMarkdown: (token) => blocoCru(token.raw),
  });
}

/** Definição de nota de rodapé (`[^1]: texto`, e as linhas recuadas seguintes), lida antes da `def`. */
const NOTA_DE_RODAPE = /^ {0,3}\[\^[^\]\s]+\]:[^\n]*(?:\n(?: {2,}|\t)[^\n]*)*(?:\n|$)/;

const NotaDeRodape = Extension.create({
  name: "notaDeRodape",
  markdownTokenName: "notaDeRodape",
  markdownTokenizer: {
    name: "notaDeRodape",
    level: "block",
    // A definição não interrompe um parágrafo (como a `def` do marked). O marked chama o `start` com o
    // resto do parágrafo e o corta ali; sem `start` o TipTap faria um a partir do `tokenize`, com o
    // mesmo efeito. Então: nunca no meio. No começo de um bloco o `tokenize` é tentado assim mesmo.
    start: () => -1,
    tokenize(src) {
      const m = NOTA_DE_RODAPE.exec(src);
      return m ? { type: "notaDeRodape", raw: m[0] } : undefined;
    },
  },
  parseMarkdown: (token) => blocoCru(token.raw),
});

// --- HTML e referência de nota de rodapé no meio do texto: o bloco fica cru, igual ---
// O parágrafo que tem um deles vira Markdown cru inteiro (editado como texto), para não perder nem mudar
// nada (um <img> sumiria; [^1] ganharia barras). Fora de parágrafo (título, item de lista), o trecho
// vira o marcador SO_CRU, e o deMarkdown guarda cru o bloco de cima inteiro.

/** Nó fora do esquema: avisa o deMarkdown que o bloco em volta só cabe cru. */
export const SO_CRU = "soCabeCru";

const TRECHOS_CRUS = new Set(["htmlNoTexto", "refDeRodape"]);
/** `[](endereço)`: no editor o link é uma marca do texto, e sem texto o endereço sumiria. */
const semTextoNoLink = (t: MarkdownToken) => t.type === "link" && !t.text?.trim();

function temTrechoCru(tokens: MarkdownToken[] | undefined): boolean {
  return (tokens ?? []).some((t) => TRECHOS_CRUS.has(t.type ?? "") || semTextoNoLink(t) || temTrechoCru(t.tokens));
}

/** A regra de HTML no texto do próprio marked (a mesma em todos os modos), lida antes dele. */
const HTML_NO_TEXTO = Lexer.rules.inline.gfm.tag;
const REF_DE_RODAPE = /^\[\^[^\]\s]+\]/;

function trechoCru(name: string, start: string, regra: RegExp) {
  return Extension.create({
    name,
    markdownTokenName: name,
    markdownTokenizer: {
      name,
      level: "inline",
      start: (src) => src.indexOf(start),
      tokenize(src) {
        const m = regra.exec(src);
        return m ? { type: name, raw: m[0], text: m[0] } : undefined;
      },
    },
    parseMarkdown: () => ({ type: SO_CRU }),
  });
}

// --- A frase citada em volta do texto: o bloco e a leitura da linha ficam em FraseCitada.ts ---

function tokenDeParagrafo(texto: string, h: MarkdownParseHelpers): MarkdownToken {
  const tokens = h.tokenizeInline?.(texto) ?? [{ type: "text", raw: texto, text: texto }];
  return { type: "paragraph", raw: texto, text: texto, tokens };
}

const ehTexto = (token?: MarkdownToken) => token?.type === "text" || token?.type === "paragraph";
const ehImagem = (token?: MarkdownToken) => ehTexto(token) && token?.tokens?.length === 1 && token.tokens[0].type === "image";

const UM_ESPACO = /^ +/;
const DOIS_ESPACOS = /^ {2,}/;

/** Os espaços na frente de um texto são sobra do recuo. */
function semEspacos(tokens: MarkdownToken[], espacos = /^\s+/): MarkdownToken[] {
  const [primeiro, ...resto] = tokens;
  if (primeiro?.type !== "text") return tokens;
  const text = primeiro.text?.replace(espacos, "");
  // Só espaços, antes de um negrito ou de um link: o esquema recusaria um texto vazio.
  return text ? [{ ...primeiro, raw: primeiro.raw?.replace(espacos, ""), text }, ...resto] : resto;
}

/**
 * O parágrafo em partes: a imagem sozinha numa linha é um bloco, e o texto em volta dela continua parágrafo.
 * Dentro de um item, o editor grava a imagem na linha de baixo do texto, sem linha em branco no meio.
 */
function separarImagens(token: MarkdownToken): MarkdownToken[] {
  if (temTrechoCru(token.tokens)) return [token]; // fica cru inteiro
  const linhas: MarkdownToken[][] = [[]];
  for (const t of token.tokens ?? []) {
    if (t.type === "br") linhas.push([]);
    linhas[linhas.length - 1].push(t);
  }
  const partes: MarkdownToken[][] = [];
  let depoisDeImagem = true;
  for (const linha of linhas) {
    const semQuebra = linha[0]?.type === "br" ? linha.slice(1) : linha;
    const cheios = semQuebra.filter((t) => t.type !== "text" || t.raw?.trim());
    if (partes.length && !cheios.length) continue;
    const imagem = cheios.length === 1 && cheios[0].type === "image";
    if (imagem) partes.push(cheios);
    else if (depoisDeImagem) partes.push(partes.length ? semEspacos(semQuebra) : semQuebra);
    else partes[partes.length - 1].push(...linha);
    depoisDeImagem = imagem;
  }
  // A imagem sozinha também sai do parágrafo: na frente dela pode haver espaços, que o esquema recusaria.
  return partes.length === 1 && !depoisDeImagem ? [token] : partes.map((tokens) => ({ type: "paragraph", tokens }));
}

/** O bloco sem os espaços que sobram na frente dele. O código tira os seus sozinho. */
function semSobra(token: MarkdownToken, sobra: RegExp): MarkdownToken {
  const espacos = token.type === "code" ? 0 : (sobra.exec(token.raw ?? "")?.[0].length ?? 0);
  if (!espacos) return token;
  const raw = token.raw?.replace(new RegExp(`^ {1,${espacos}}`, "gm"), "");
  return { ...token, raw, ...(ehTexto(token) ? { tokens: semEspacos(token.tokens ?? [], sobra) } : {}) };
}

/**
 * Os blocos de um item. O texto pode chegar sem parágrafo em volta, e o esquema recusaria. Logo embaixo de uma lista,
 * os espaços na frente de um bloco (quem escreve com 4, ou com tabulação) o levariam para dentro dela ao gravar.
 * Embaixo de tópicos um espaço só não leva, e as notas que o têm voltam iguais.
 */
function emBlocos(tokens: MarkdownToken[]): MarkdownToken[] {
  let sobra: RegExp | null = null;
  return tokens.flatMap((t) => {
    if (t.type === "space") return [t];
    if (t.type === "list" || t.type === "taskList") {
      const emTopicos = t.type === "list" ? !t.ordered : sobra === DOIS_ESPACOS; // as tarefas emendadas nos tópicos
      sobra = emTopicos ? DOIS_ESPACOS : UM_ESPACO;
      return [t];
    }
    const bloco = sobra ? semSobra(t, sobra) : t;
    sobra = null;
    return ehTexto(bloco) ? separarImagens({ ...bloco, type: "paragraph" }) : [bloco];
  });
}

const SO_O_MARCADOR = /^\s*\S+[ \t]*(?:\n|$)/;
/** A linha que faz um título do texto em cima dela. */
const SUBLINHA = /\n {0,3}(-+|=+) *\n*$/;

/**
 * Embaixo do texto de um item, o `---` é uma divisória, e o `===` (ou um `-` só) é mais uma linha do texto. Com HTML
 * ou imagem nele, a lista fica crua.
 */
function semSublinhado(token: MarkdownToken, h: MarkdownParseHelpers): MarkdownToken[] {
  const linha = token.type === "heading" && SUBLINHA.exec(token.raw ?? "")?.[1];
  if (!linha || temTrechoCru(token.tokens) || token.tokens?.some(({ type }) => type === "image")) return [token];
  if (linha.startsWith("---")) return [tokenDeParagrafo(token.text ?? "", h), { type: "hr", raw: linha }];
  return [tokenDeParagrafo(`${token.text}\n${linha}`, h)];
}

/**
 * O item com o texto dele num parágrafo, vazio se não há nada na linha do marcador, e cada bloco de baixo no lugar.
 * O marked entrega como bloco toda linha de citação do item. A que está na linha do marcador (`- ![[Nome]]`) é o
 * texto do item: volta a ser "!" e link, com as linhas coladas nela.
 */
function comBlocosNoLugar(item: MarkdownToken, h: MarkdownParseHelpers): MarkdownToken {
  const tokens = item.tokens ?? [];
  const [doMarked, ...outros] = tokens.slice(tokens.findIndex((t) => t.type !== "space"));
  const semTexto = SO_O_MARCADOR.test(item.raw ?? "");
  const temCitacao = tokens.some((t) => t.type === "fraseCitada");
  if (!doMarked) return item;
  const [primeiro, ...resto] = [...(semTexto ? [doMarked] : semSublinhado(doMarked, h)), ...outros];
  // `- # Título`: o TipTap faz do título o texto do item. Com outro texto embaixo a lista fica crua, e o # não some;
  // com uma citação ela já abria.
  if (primeiro.type === "heading" && !semTexto) return temCitacao ? { ...item, tokens: [primeiro, ...emBlocos(resto)] } : item;

  let texto = primeiro;
  if (semTexto && ehTexto(primeiro)) texto = tokenDeParagrafo((primeiro.raw ?? "").trim(), h);
  if (!semTexto && primeiro.type === "fraseCitada") {
    let md = primeiro.raw ?? "";
    if (ehTexto(resto[0]) && !md.endsWith("\n\n")) md += resto.shift()?.raw ?? "";
    texto = tokenDeParagrafo(md.trim(), h);
  }
  const blocos = emBlocos([texto, ...resto]);
  const [imagem, cru] = [ehImagem(blocos[0]), temTrechoCru(blocos[0].tokens)];
  // HTML, [^nota] e a imagem na linha do marcador não cabem no texto do item: a lista inteira fica crua. Num tópico,
  // se a lista tem linhas em branco ou o item uma citação, eles já abriam como um bloco embaixo do item sem texto.
  // (A numerada, que não vem do marked, não tem o `loose`.)
  const comBlocos = item.loose || (item.loose === false && temCitacao);
  const naoCabe = !semTexto && ((cru && !comBlocos) || (imagem && !(comBlocos && ehImagem(texto))));
  // Também a que tem um "- [ ]" sem mais nada: o marked o lê como tópico, e a caixa das outras tarefas sumiria.
  if (item.task || naoCabe) return { ...item, tokens: [{ type: "htmlNoTexto" }] };
  // O `- 1. a` sozinho o TipTap abre como texto. Com blocos dentro do "1.", é uma lista: em texto eles se desfariam.
  const comLista = primeiro.type === "list" && primeiro.items?.some((i: MarkdownToken) => (i.tokens?.length ?? 0) > 1);
  const vazio = comLista || (semTexto && (imagem || cru || !ehTexto(blocos[0])));
  return { ...item, tokens: [...(vazio ? [{ type: "paragraph", tokens: [] }] : []), ...blocos] };
}

/** Parágrafo: lê cru o que tem HTML ou [^nota]; ao escrever, escapa o começo de linha que viraria bloco. */
const Paragrafo = Paragraph.extend({
  parseMarkdown(token, h) {
    if (temTrechoCru(token.tokens)) return blocoCru(token.raw);
    return this.parent?.(token, h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    const md = escaparInicioDeLinha(this.parent?.(node, h, ctx) ?? "");
    const primeiro = ctx?.index === 0;
    const textoDoItem = primeiro && (ctx.parentType === "listItem" || ctx.parentType === "taskItem");
    // O primeiro parágrafo do destaque continua a linha do `[!tipo]`, e nada nele começa uma numerada. As outras
    // linhas só começam dentro de um item: quem as escapa é o escreverItem.
    const semMarcador = textoDoItem || (primeiro && ctx.parentType === "destaque");
    return escaparCitacao(semMarcador ? md : escaparMarcador(md), textoDoItem);
  },
});

/**
 * Realce (==texto==). O leitor do TipTap não aceita = dentro (`[^=]*`): "==E = mc²==" virava texto com
 * os ==. Aqui o conteúdo aceita qualquer coisa menos = solto, e o escape de texto (escapes.ts) escreve
 * todo = de dentro do realce como \=.
 */
const REALCE = /^==(?![\s=])((?:\\[\s\S]|[^\\=])*?(?:\\[\s\S]|[^\\=\s]))==/;

const Realce = Highlight.extend({
  markdownTokenizer: {
    name: "highlight",
    level: "inline",
    start: (src) => src.indexOf("=="),
    tokenize(src, _tokens, lexer) {
      const m = REALCE.exec(src);
      if (!m) return undefined;
      return { type: "highlight", raw: m[0], text: m[1], tokens: lexer.inlineTokens(m[1]) };
    },
  },
});

/** O Markdown do editor com o escape de texto do Flow (ver escapes.ts). */
const MarkdownDoFlow = Markdown.extend({
  onBeforeCreate(event) {
    this.parent?.(event);
    if (this.editor.markdown) comEscapesDoFlow(this.editor.markdown);
  },
});

// --- O documento e a quebra de linha na forma do contrato ---
/** Blocos separados por uma linha em branco, sem parágrafos vazios e sem quebra de linha no fim. */
const Documento = Document.extend({
  renderMarkdown: (node, h) => blocosEmMarkdown(node, h).join("\n\n").replace(/\n+$/, ""),
});

/**
 * Bloco de código: a cerca tem mais crases que qualquer linha de dentro que comece com crases (no
 * mínimo 3). Com a cerca fixa de 3 do TipTap, uma linha ``` no conteúdo fecharia o bloco no meio.
 */
const BlocoDeCodigo = CodeBlock.extend({
  // O TipTap descarta o bloco se a cerca não é o primeiro caractere, e ela pode ter até 3 espaços na frente.
  // Esse recuo não é do código: das linhas de dentro o marked o tira na cerca de ```, mas não na de ~~~.
  parseMarkdown(token, h) {
    const raw = token.raw ?? "";
    const sobra = /^ {1,3}(?=~~~)/.exec(raw)?.[0].length;
    const text = sobra ? token.text?.replace(new RegExp(`^ {1,${sobra}}`, "gm"), "") : token.text;
    return this.parent?.({ ...token, raw: raw.trimStart(), text }, h) ?? [];
  },

  renderMarkdown: (node, h) => {
    const linguagem = node.attrs?.language || "";
    const conteudo = node.content ? h.renderChildren(node.content) : "";
    const maior = Math.max(0, ...Array.from(conteudo.matchAll(/^ {0,3}(`+)/gm), (m) => m[1].length));
    const cerca = "`".repeat(Math.max(3, maior + 1));
    return `${cerca}${linguagem}\n${conteudo}\n${cerca}`;
  },
});

/** A quebra de linha simples (Shift+Enter) é só `\n`, sem os dois espaços no fim da linha. */
const QuebraDeLinha = HardBreak.extend({
  // O título do Markdown tem uma linha só: ali a quebra vira um espaço.
  renderMarkdown: (_no, _h, ctx) => (ctx?.parentType === "heading" ? " " : "\n"),
});

/**
 * Item de tópico ou numerado: as linhas seguintes do texto do item (Shift+Enter) ganham 2 espaços, como
 * o item de tarefa já faz (`- a\n  b`, `1. a\n  b`). Na numerada são 2 e não 3, como nas notas já gravadas:
 * a leitura (numerada.ts) só tira 2 das linhas do texto, e o resto ficaria nele.
 */
const ItemDeLista = ListItem.extend({
  parseMarkdown(token, h) {
    return this.parent?.(comBlocosNoLugar(token, h), h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    const soTexto = this.parent?.({ ...node, content: node.content?.slice(0, 1) }, h, ctx) ?? "";
    const cabeca = soTexto.replace(/\n(?=.)/g, `\n${h.indent("")}`);
    return escreverItem(cabeca, node, h, ctx);
  },
});

/** Lista numerada: a leitura do texto fica em numerada.ts. */
const ListaNumerada = OrderedList.extend({
  markdownTokenizer: LEITURA_DA_NUMERADA,

  // Aqui quem lê os itens é a lista, sem passar pelo item.
  parseMarkdown(token, h) {
    const items = token.items?.map((item) => comBlocosNoLugar(item, h));
    return this.parent?.({ ...token, items }, h) ?? [];
  },
});

const LEITURA_DAS_TAREFAS = TaskList.config.markdownTokenizer as MarkdownTokenizer;

// A leitura do TipTap só vê uma linha de cada vez, e juntaria ao texto da tarefa o cabeçalho da tabela colada nele.
// As marcas dizem a ela o que há no texto, e só existem enquanto ela lê.
const MARCA_DE_TABELA = "\uFDD1";
const MARCA_DE_ESPACO = "\v";
const semMarcas = (md: string) => md.replace(/\uFDD1|\v(?=\n*$)/g, "");

function comMarcas(src: string): string {
  const linhas = comCaixaNoFim(src, MARCA_DE_ESPACO).split("\n");
  // Uma linha sem recuo e sem marcador já é de fora da lista.
  for (let i = 0; i < linhas.length && !/^[^\s*+-]/.test(linhas[i]); i++) {
    if (comecaTabela(linhas[i].trim(), linhas[i + 1]?.trim() ?? "")) linhas[i] = linhas[i].replace(/\S/, `${MARCA_DE_TABELA}$&`);
  }
  return linhas.join("\n");
}

/**
 * Os blocos de uma tarefa que começam por uma numerada, sem o recuo dela. O TipTap tira 2 espaços; de quem escreve com
 * 4, os outros 2 ficariam na frente dos textos que vêm depois.
 */
function semRecuoDaNumerada(md: string): string {
  const blocos = md.replace(/^(?:[ \t]*\n)+/, "");
  return lerMarcador(blocos) ? blocos.replace(new RegExp(`^ {0,${blocos.search(/\S/)}}`, "gm"), "") : md;
}

const ListaDeTarefas = TaskList.extend({
  markdownTokenizer: {
    ...LEITURA_DAS_TAREFAS,
    tokenize(src, tokens, lexer) {
      if (!/^\s*[-+*]\s+\[[ xX]\]/.test(src)) return undefined; // ele é tentado no começo de todo bloco
      if (continuaComLetra(src, tokens)) return undefined;
      const lista = LEITURA_DAS_TAREFAS.tokenize(comMarcas(src), tokens, {
        ...lexer,
        blockTokens: (md) => lerNoItem(true, () => lexer.blockTokens(semRecuoDaNumerada(semMarcas(md)))),
        isParagraphContinuation: (linha) => !linha.includes(MARCA_DE_TABELA) && !!lexer.isParagraphContinuation?.(linha),
      });
      return lista && { ...lista, raw: semMarcas(lista.raw ?? "") };
    },
  },
});

const ItemDeTarefa = TaskItem.extend({
  parseMarkdown(token, h) {
    const partes = separarImagens({ type: "paragraph", tokens: token.tokens });
    const [texto, ...imagens] = ehImagem(partes[0]) ? [token] : partes;
    const nestedTokens = [...imagens, ...emBlocos(token.nestedTokens ?? [])];
    return this.parent?.({ ...token, tokens: texto.tokens, text: "", nestedTokens }, h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    const cabeca = this.parent?.({ ...node, content: node.content?.slice(0, 1) }, h, ctx) ?? "";
    return escreverItem(cabeca, node, h, ctx);
  },
});

/** O link e a imagem, com o endereço e a legenda que o leitor lê de volta. */
const LinkDoTexto = Link.extend({
  parseMarkdown(token, h) {
    return semTextoNoLink(token) ? { type: SO_CRU } : (this.parent?.(token, h) ?? []);
  },

  renderMarkdown(node, h, ctx) {
    const attrs = { ...node.attrs, href: escaparEndereco(node.attrs?.href ?? "") };
    return this.parent?.({ ...node, attrs }, h, ctx) ?? "";
  },
});

const Imagem = Image.extend({
  renderMarkdown(node, h, ctx) {
    const { src, alt } = node.attrs ?? {};
    const attrs = { ...node.attrs, src: escaparEndereco(src ?? ""), alt: escaparLegenda(alt ?? "") };
    return this.parent?.({ ...node, attrs }, h, ctx) ?? "";
  },
});

export function extensoesDoTexto(): Extensions {
  return [
    StarterKit.configure({
      document: false,
      paragraph: false,
      hardBreak: false,
      blockquote: false,
      listItem: false,
      orderedList: false,
      codeBlock: false,
      link: false,
      underline: false, // fora do contrato do Markdown
    }),
    Documento,
    Paragrafo,
    QuebraDeLinha,
    Citacao,
    ItemDeLista,
    ListaNumerada,
    BlocoDeCodigo,
    ListaDeTarefas,
    ItemDeTarefa.configure({ nested: true }),
    Realce.configure({ multicolor: false }),
    LinkDoTexto,
    Imagem.configure({ inline: false, allowBase64: false }),
    WikiLink,
    FraseCitada,
    Destaque,
    MarkdownCru,
    NotaDeRodape,
    lerComoCru("table"),
    lerComoCru("html"),
    lerComoCru("def"),
    trechoCru("htmlNoTexto", "<", HTML_NO_TEXTO),
    trechoCru("refDeRodape", "[^", REF_DE_RODAPE),
    MarkdownDoFlow.configure(OPCOES_DO_MARKDOWN),
  ];
}
