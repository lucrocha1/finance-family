import { Node, mergeAttributes } from "@tiptap/core";
import { LINHA_DE_CITACAO } from "../lib/links";

export { LINHA_DE_CITACAO };

// A frase citada (desenho de Livros e Frases, "O Markdown"): `![[Nome]]` sozinho na linha é um bloco. No
// meio do texto continua sendo um "!" e o link. Aqui ficam só a leitura e a escrita; a aparência é da tela.

/** Os atributos de um [[link]] (e da citação, que é o mesmo link com um ! na frente). */
export const atributosDoLink = () => ({
  titulo: {
    default: "",
    parseHTML: (el: HTMLElement) => el.getAttribute("data-titulo") ?? "",
    renderHTML: (a: Record<string, unknown>) => ({ "data-titulo": a.titulo }),
  },
  ancora: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute("data-ancora"),
    renderHTML: (a: Record<string, unknown>) => (a.ancora == null ? {} : { "data-ancora": a.ancora }),
  },
  texto: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute("data-texto"),
    renderHTML: (a: Record<string, unknown>) => (a.texto == null ? {} : { "data-texto": a.texto }),
  },
});

/** `[[Título#âncora|texto]]`. O título fica como foi escrito (sem aparar), para voltar igual. */
export function escreverLink(attrs: Record<string, unknown> | undefined): string {
  const { titulo, ancora, texto } = attrs ?? {};
  return `[[${titulo ?? ""}${ancora ?? ""}${texto == null ? "" : `|${texto}`}]]`;
}

/** A citação que ocupa a primeira linha inteira do texto, ou null se a linha é outra coisa. */
export function lerLinhaDeCitacao(texto: string) {
  const m = LINHA_DE_CITACAO.exec(texto);
  return m && { raw: m[0], attrs: { titulo: m[1], ancora: m[2] ?? null, texto: m[3] ?? null } };
}

/**
 * A próxima linha de citação, para cortar ali o parágrafo colado nela. Começa em \n, e não em ^: o marked
 * procura no texto já sem o primeiro caractere, onde o ^ casaria no meio da linha (`a![[Nome]]`).
 */
const PROXIMA_LINHA = new RegExp(`\\n${LINHA_DE_CITACAO.source.slice(1)}`);

export const FraseCitada = Node.create({
  name: "fraseCitada",
  group: "block",
  atom: true,
  // Como a imagem: arrasta direto, também dentro de lista e destaque, onde a alça não chega.
  draggable: true,

  addAttributes: atributosDoLink,

  parseHTML() {
    return [{ tag: "div[data-frase-citada]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes({ "data-frase-citada": "" }, HTMLAttributes), node.attrs.texto || node.attrs.titulo];
  },

  renderText({ node }) {
    return node.attrs.texto || node.attrs.titulo;
  },

  markdownTokenizer: {
    name: "fraseCitada",
    level: "block",
    start: (src) => {
      const i = src.search(PROXIMA_LINHA);
      return i === -1 ? -1 : i + 1;
    },
    tokenize(src) {
      const citacao = lerLinhaDeCitacao(src);
      return citacao ? { type: "fraseCitada", ...citacao } : undefined;
    },
  },

  parseMarkdown: (token, h) => h.createNode("fraseCitada", token.attrs),

  renderMarkdown: (node) => `!${escreverLink(node.attrs)}`,
});
