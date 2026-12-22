import {
  Extension,
  Node,
  mergeAttributes,
  type Extensions,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownRendererHelpers,
  type MarkdownToken,
} from "@tiptap/core";
import { Blockquote } from "@tiptap/extension-blockquote";
import { CodeBlock } from "@tiptap/extension-code-block";
import { Document } from "@tiptap/extension-document";
import { HardBreak } from "@tiptap/extension-hard-break";
import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { ListItem, OrderedList, TaskItem, TaskList } from "@tiptap/extension-list";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Markdown, type MarkdownExtensionOptions } from "@tiptap/markdown";
import { StarterKit } from "@tiptap/starter-kit";
import { Lexer } from "marked";
import { MARCA_DO_LINK, comEscapesDoFlow, escaparCitacao, escaparInicioDeLinha } from "./escapes";
import { FraseCitada, LINHA_DE_CITACAO, atributosDoLink, escreverLink, lerLinhaDeCitacao } from "./FraseCitada";

// O esquema do texto do Conhecimento e o seu Markdown (desenho, "O texto em Markdown"). É o mesmo no
// editor e nos testes; o editor só acrescenta extensões de tela, que não mudam o esquema nem o Markdown.

/** A quebra de linha simples é quebra de linha (`breaks`), como no Obsidian. */
export const OPCOES_DO_MARKDOWN: MarkdownExtensionOptions = {
  indentation: { style: "space", size: 2 },
  markedOptions: { gfm: true, breaks: true },
};

/** Um bloco guardado como estava, sem a quebra de linha que o leitor deixa no fim. */
export function blocoCru(md: string | undefined): JSONContent {
  return { type: "markdownCru", attrs: { md: (md ?? "").replace(/\n+$/, "") } };
}

function paragrafoVazio(no: JSONContent): boolean {
  return no.type === "paragraph" && !no.content?.length;
}

/** O Markdown de cada bloco filho, sem os vazios (parágrafo vazio não é conteúdo). */
function blocosEmMarkdown(no: JSONContent, h: MarkdownRendererHelpers): string[] {
  return (no.content ?? [])
    .map((filho, i) => (paragrafoVazio(filho) ? "" : (h.renderChild?.(filho, i) ?? h.renderChildren([filho]))))
    .filter((md) => md.trim() !== "");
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
    const separador = PARECE_SUBLINHADO.test(blocos[0]) ? "\n>\n" : "\n";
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

function temTrechoCru(tokens: MarkdownToken[] | undefined): boolean {
  return (tokens ?? []).some((t) => TRECHOS_CRUS.has(t.type ?? "") || temTrechoCru(t.tokens));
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

const temCitacao = (tokens: MarkdownToken[] | undefined) => (tokens ?? []).some((t) => t.type === "fraseCitada");

/** Dentro de uma lista, o texto ao lado de uma citação chega sem parágrafo em volta; o esquema recusaria. */
const emParagrafos = (tokens: MarkdownToken[]) => tokens.map((t) => (t.type === "text" ? { ...t, type: "paragraph" } : t));

/**
 * O marked entrega como bloco toda linha de citação do item. A que está na linha do marcador
 * (`- ![[Nome]]`) é o texto do item: volta a ser "!" e link, com as linhas coladas nela.
 */
function comCitacaoNoLugar(item: MarkdownToken, h: MarkdownParseHelpers): MarkdownToken {
  if (!temCitacao(item.tokens)) return item;
  const tokens = emParagrafos(item.tokens ?? []);
  const [primeiro, ...resto] = tokens.slice(tokens.findIndex((t) => t.type !== "space"));
  if (primeiro.type !== "fraseCitada") return { ...item, tokens };

  let texto = "";
  if ((item.raw ?? "").split("\n", 1)[0].includes("![[")) {
    texto = primeiro.raw ?? "";
    if (resto[0]?.type === "paragraph" && !texto.endsWith("\n\n")) texto += resto.shift()?.raw ?? "";
  } else resto.unshift(primeiro); // na linha de baixo, é o bloco de um item sem texto
  return { ...item, tokens: [tokenDeParagrafo(texto.trim(), h), ...resto] };
}

/**
 * Num item numerado é o contrário: o TipTap junta as linhas do texto num parágrafo antes de ler os blocos,
 * e a citação chega no meio dele. Da segunda linha em diante, ela sai do parágrafo.
 */
function separarCitacoes(paragrafo: MarkdownToken, h: MarkdownParseHelpers): MarkdownToken[] {
  const [primeira, ...linhas] = (paragrafo.raw ?? "").split("\n");
  if (!linhas.some((linha) => LINHA_DE_CITACAO.test(linha))) return [paragrafo];
  const partes: MarkdownToken[] = [];
  let texto = [primeira];
  const fecharTexto = () => {
    const junto = texto.join("\n").trim();
    if (junto) partes.push(tokenDeParagrafo(junto, h));
    texto = [];
  };
  for (const linha of linhas) {
    const citacao = lerLinhaDeCitacao(linha);
    if (citacao) {
      fecharTexto();
      partes.push({ type: "fraseCitada", ...citacao });
    } else texto.push(linha);
  }
  fecharTexto();
  return partes;
}

/** Blocos que, sem uma linha em branco no meio, tomariam para si a citação da linha seguinte. */
const TOMA_A_CITACAO = new Set(["blockquote", "destaque", "bulletList", "orderedList", "taskList", "markdownCru"]);
/** E os que mudariam colados embaixo dela: `---` faria um título, e a tabela viraria texto na numerada. */
const MUDA_SOB_A_CITACAO = new Set(["horizontalRule", "markdownCru"]);

/**
 * O item com uma linha em branco onde a citação precisa. O TipTap só a põe antes de parágrafo, então o bloco
 * vai dentro de um marcado como `separado`, que o Paragrafo escreve sem mexer. O parágrafo vazio que fica
 * embaixo da frase, para a pessoa continuar, sai: não é conteúdo e deixaria uma linha só com o recuo.
 */
function comCitacaoSeparada(item: JSONContent): JSONContent {
  if (!item.content?.some((filho) => filho.type === "fraseCitada")) return item;
  const filhos = item.content.filter((filho, i) => i === 0 || !paragrafoVazio(filho));
  const content = filhos.map((filho, i) => {
    const [tipo, anterior] = [filho.type ?? "", filhos[i - 1]?.type ?? ""];
    const separar =
      (tipo === "fraseCitada" && TOMA_A_CITACAO.has(anterior)) || (anterior === "fraseCitada" && MUDA_SOB_A_CITACAO.has(tipo));
    return separar ? { type: "paragraph", attrs: { separado: true }, content: [filho] } : filho;
  });
  return { ...item, content };
}

/** Parágrafo: lê cru o que tem HTML ou [^nota]; ao escrever, escapa o começo de linha que viraria bloco. */
const Paragrafo = Paragraph.extend({
  parseMarkdown(token, h) {
    if (temTrechoCru(token.tokens)) return blocoCru(token.raw);
    return this.parent?.(token, h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    if (node.attrs?.separado) return h.renderChildren(node.content ?? []);
    const md = escaparInicioDeLinha(this.parent?.(node, h, ctx) ?? "");
    const textoDoItem = ctx?.index === 0 && (ctx.parentType === "listItem" || ctx.parentType === "taskItem");
    return escaparCitacao(md, textoDoItem);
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
  renderMarkdown: () => "\n",
});

/**
 * Item de tópico ou numerado: as linhas seguintes do texto do item (Shift+Enter) ganham 2 espaços, como
 * o item de tarefa já faz (`- a\n  b`, `1. a\n  b`). Na numerada são 2 e não 3 porque o leitor de
 * numeradas do TipTap só tira 2 (o resto ficaria no texto); continua sendo a mesma linha do parágrafo.
 */
const ItemDeLista = ListItem.extend({
  parseMarkdown(token, h) {
    return this.parent?.(comCitacaoNoLugar(token, h), h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    let saida = this.parent?.(comCitacaoSeparada(node), h, ctx) ?? "";
    const [texto] = node.content ?? [];
    const linhas = texto?.type === "paragraph" ? h.renderChildren([texto]).split("\n").length : 1;
    // Item sem texto e com citação: com o espaço depois do marcador, o "- " seria lido como parágrafo.
    if (node.content?.some((filho) => filho.type === "fraseCitada")) saida = saida.replace(/^- \n(?!\n)/, "-\n");
    if (linhas < 2) return saida;
    return saida
      .split("\n")
      .map((linha, i) => (i > 0 && i < linhas && linha !== "" ? h.indent(linha) : linha))
      .join("\n");
  },
});

/** Na numerada quem lê os itens é a lista, sem passar pelo item. */
const ListaNumerada = OrderedList.extend({
  parseMarkdown(token, h) {
    // O TipTap tira do recuo um espaço a menos: a cada gravação o parágrafo ganharia mais um por linha.
    const semSobra = (t: MarkdownToken) =>
      t.type === "text" || t.type === "paragraph" ? tokenDeParagrafo((t.raw ?? "").trim().replace(/\n /g, "\n"), h) : t;
    const items = token.items?.map((item: MarkdownToken) => {
      const tokens = (item.tokens ?? []).flatMap((t) => (t.type === "paragraph" ? separarCitacoes(t, h) : [t]));
      if (!temCitacao(tokens)) return item;
      return comCitacaoNoLugar({ ...item, tokens: tokens.map((t, i) => (i === 0 ? t : semSobra(t))) }, h);
    });
    return this.parent?.({ ...token, items }, h) ?? [];
  },
});

const ItemDeTarefa = TaskItem.extend({
  parseMarkdown(token, h) {
    const { nestedTokens } = token;
    return this.parent?.(temCitacao(nestedTokens) ? { ...token, nestedTokens: emParagrafos(nestedTokens) } : token, h) ?? [];
  },

  renderMarkdown(node, h, ctx) {
    return this.parent?.(comCitacaoSeparada(node), h, ctx) ?? "";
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
      underline: false, // fora do contrato do Markdown
    }),
    Documento,
    Paragrafo,
    QuebraDeLinha,
    Citacao,
    ItemDeLista,
    ListaNumerada,
    BlocoDeCodigo,
    TaskList,
    ItemDeTarefa.configure({ nested: true }),
    Realce.configure({ multicolor: false }),
    Image.configure({ inline: false, allowBase64: false }),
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
