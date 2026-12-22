import { describe, expect, it, vi } from "vitest";
import { Editor, getSchema, type JSONContent } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { Node as NoDoEsquema } from "@tiptap/pm/model";
import { extensoesDoTexto } from "@/modules/conhecimento/editor/extensoes";
import { deMarkdown, paraMarkdown } from "@/modules/conhecimento/editor/markdown";
import { MODELO } from "@/modules/conhecimento/editor/modelos";

// O contrato do Markdown (desenho do Conhecimento, "O texto em Markdown"): o Markdown na forma do
// contrato, aberto e gravado sem mudança, volta igual.

const TABELA = "| a | b |\n|---|---|\n| 1 | 2 |";

const NA_FORMA = [
  "# Título\n\nTexto com **negrito**, *itálico*, ~~riscado~~, `código` e ==realce==.",
  "- um\n- dois\n  - dois.um\n\n1. primeiro\n2. segundo",
  "- [ ] fazer\n- [x] feito",
  "Ver [[Discurso]], [[Rapport|o rapport]] e [[Nota#Seção]].\n\nLink [Flow](https://flowforbes.vercel.app).",
  "> [!resumo] Em uma frase\n> Comunicar é escolher.\n>\n> - ponto",
  "> Uma citação.",
  "![capa](flow-arquivo:u1/abc.png)\n\n![](https://i.ytimg.com/vi/x/hqdefault.jpg)",
  "```ts\nconst a = 1;\n```",
  "antes\n\n---\n\ndepois",
  "linha um\nlinha dois",
  TABELA,
  "<aside>\nnota do Notion\n</aside>",
  MODELO.conteudo,
];

// Também na forma do contrato, além do pedido: quebra de linha dentro de item (2 espaços), aninhado sob
// numerada (alinhado ao "1. "), destaque que abre com divisória, link de bloco.
const TAMBEM_NA_FORMA = [
  "- a\n  b",
  "1. a\n  b\n2. c",
  "- [ ] a\n  b",
  "1. a\n   - b",
  "> [!nota]\n>\n> ---\n>\n> a",
  "> [!nota] Foto\n> ![a](flow-arquivo:u1/a.png)",
  "- item\n  > [!ideia] x\n  > y",
  "> a\n> b\n>\n> c",
  "[[Nota^abc]] e [[Nota|]]",
  "````md\n```js\nx\n```\n````",
];

function nos(no: JSONContent, tipo: string): JSONContent[] {
  const filhos = (no.content ?? []).flatMap((f) => nos(f, tipo));
  return no.type === tipo ? [no, ...filhos] : filhos;
}

describe("o contrato do Markdown", () => {
  it.each(NA_FORMA)("ida e volta igual: %j", (md) => {
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it.each(TAMBEM_NA_FORMA)("ida e volta igual: %j", (md) => {
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it("uma página inteira, com todos os blocos, volta igual", () => {
    const pagina = NA_FORMA.join("\n\n");
    expect(paraMarkdown(deMarkdown(pagina))).toBe(pagina);
  });

  it("o editor abre a página e escreve o mesmo Markdown", () => {
    const pagina = NA_FORMA.join("\n\n");
    const editor = new Editor({ extensions: extensoesDoTexto(), content: deMarkdown(pagina) });
    expect(editor.getMarkdown()).toBe(pagina);
    expect(paraMarkdown(editor.getJSON())).toBe(pagina);
    editor.destroy();
  });

  it.each([...NA_FORMA, ...TAMBEM_NA_FORMA])("o que sai do Markdown vale no esquema do editor: %j", (md) => {
    const esquema = getSchema(extensoesDoTexto());
    expect(() => esquema.nodeFromJSON(deMarkdown(md)).check()).not.toThrow();
  });

  it.each([...NA_FORMA, ...TAMBEM_NA_FORMA].filter((md) => md !== TABELA && !md.startsWith("<aside>")))(
    "o que o contrato conhece não vira Markdown cru: %j",
    (md) => {
      expect(nos(deMarkdown(md), "markdownCru")).toEqual([]);
    },
  );

  it.each([
    ["* a\n* b", "- a\n- b"],
    ["__forte__", "**forte**"],
    ["texto\n\n\n\nmais", "texto\n\nmais"],
  ])("normaliza %j para %j", (fora, canonico) => {
    expect(paraMarkdown(deMarkdown(fora))).toBe(canonico);
  });

  it("a quebra de linha simples é um hardBreak dentro do parágrafo", () => {
    const doc = deMarkdown("linha um\nlinha dois");
    expect(doc.content).toHaveLength(1);
    expect(doc.content?.[0].type).toBe("paragraph");
    expect(nos(doc, "hardBreak")).toHaveLength(1);
  });

  it("lê o link para página com âncora e texto mostrado", () => {
    const [link] = nos(deMarkdown("[[Discurso#Parte|o discurso]]"), "wikiLink");
    expect(link.attrs).toEqual({ titulo: "Discurso", ancora: "#Parte", texto: "o discurso" });
  });

  it("lê o link simples sem âncora nem texto", () => {
    const [link] = nos(deMarkdown("[[Discurso]]"), "wikiLink");
    expect(link.attrs).toEqual({ titulo: "Discurso", ancora: null, texto: null });
  });

  it("a tabela vira um bloco de Markdown cru igual à entrada", () => {
    const doc = deMarkdown(TABELA);
    expect(doc.content).toEqual([{ type: "markdownCru", attrs: { md: TABELA } }]);
  });

  it("lê o destaque de atenção", () => {
    const [destaque] = nos(deMarkdown("> [!atencao]\n> cuidado"), "destaque");
    expect(destaque.attrs).toMatchObject({ tipo: "atencao", titulo: null });
    expect(nos(destaque, "text").map((t) => t.text)).toEqual(["cuidado"]);
  });

  it("destaque de tipo desconhecido continua destaque e mantém o tipo", () => {
    const md = "> [!xyz]\n> a";
    const [destaque] = nos(deMarkdown(md), "destaque");
    expect(destaque.attrs?.tipo).toBe("xyz");
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it.each(["x[^1]: y", "a\n[^1]: nota"])("definição de nota colada no parágrafo volta igual: %j", (md) => {
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it("a nota de rodapé volta igual (a referência e a definição ficam cruas)", () => {
    const md = "Texto[^1]\n\n[^1]: nota";
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
    expect(deMarkdown(md).content?.map((b) => b.type)).toEqual(["markdownCru", "markdownCru"]);
  });

  it("HTML no meio do parágrafo deixa o parágrafo cru, igual", () => {
    const md = 'Texto <img src="x.png"> fim';
    expect(deMarkdown(md).content).toEqual([{ type: "markdownCru", attrs: { md } }]);
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it.each([
    "# Título com <span>HTML</span>",
    "- item com <b>HTML</b>\n- outro",
    "- [ ] tarefa[^2]",
    "> [!nota] Destaque\n> com <br> no meio\n>\n> - e lista",
  ])("HTML ou nota de rodapé fora de parágrafo também não muda: %j", (md) => {
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it("um bloco que o editor não consegue montar vira Markdown cru, igual", () => {
    const md = "Veja ![foto](https://x.com/a.png) aqui.";
    const doc = deMarkdown(md);
    expect(() => getSchema(extensoesDoTexto()).nodeFromJSON(doc).check()).not.toThrow();
    expect(paraMarkdown(doc)).toBe(md);
  });

  it("título de nível 4 a 6 não perde o nível", () => {
    expect(paraMarkdown(deMarkdown("#### Quatro"))).toBe("#### Quatro");
  });

  it("documento vazio é texto vazio", () => {
    expect(paraMarkdown(deMarkdown(""))).toBe("");
  });

  it("se nem bloco a bloco der para montar, o texto inteiro fica cru (nunca uma página vazia)", () => {
    // Força o pior caso: o esquema recusa todo documento.
    const recusa = vi.spyOn(NoDoEsquema, "fromJSON").mockImplementation(() => {
      throw new Error("esquema recusou");
    });
    try {
      const md = "# Título\n\nUm parágrafo com [[Link]].";
      expect(deMarkdown(md)).toEqual({ type: "doc", content: [{ type: "markdownCru", attrs: { md } }] });
      expect(deMarkdown("  \n")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    } finally {
      recusa.mockRestore();
    }
    expect(paraMarkdown(deMarkdown("# Título"))).toBe("# Título");
  });
});

// O texto que a pessoa digita: o Markdown fica legível e só escapa o que mudaria de sentido ao ler de
// novo. A busca, as menções e o Claude leem o Markdown guardado.
const TEXTOS_DIGITADOS = [
  "P&L",
  "a < b e c > d",
  "<3",
  "snake_case",
  "R$ 1.000,00",
  "2*3 = 6",
  "AT&T e &amp; literal",
  "1. não é lista",
  "- não é lista",
  "#hashtag",
  "[[não é link]]",
  "**não é negrito**",
  "C:\\pasta\\arquivo",
  // além do pedido
  "ação_feita e _não itálico_",
  "x==y==z e a == b",
  "~10 min e `crase`",
  "<div>não é html</div> &lt; literal",
  "termina com barra \\",
  "# não é título",
  "> não é citação",
  "+ não é tópico",
  "3) não é numerada",
  "#",
  "[^1]: fonte X",
];

const umDoc = (...blocos: JSONContent[]): JSONContent => ({ type: "doc", content: blocos });
const umTexto = (t: string): JSONContent => ({ type: "text", text: t });
const umParagrafo = (...inline: JSONContent[]): JSONContent => ({ type: "paragraph", content: inline });

describe("texto digitado", () => {
  it.each(TEXTOS_DIGITADOS)("volta igual: %j", (t) => {
    const original = umDoc(umParagrafo(umTexto(t)));
    expect(deMarkdown(paraMarkdown(original))).toEqual(original);
  });

  it.each(["P&L", "a < b e c > d", "snake_case", "R$ 1.000,00", "#hashtag"])("fica legível: %j", (t) => {
    expect(paraMarkdown(umDoc(umParagrafo(umTexto(t))))).toBe(t);
  });

  it.each([
    ["depois de uma quebra de linha", umDoc(umParagrafo(umTexto("a"), { type: "hardBreak" }, umTexto("- b")))],
    ["sublinhado depois da quebra", umDoc(umParagrafo(umTexto("a"), { type: "hardBreak" }, umTexto("--")))],
    ["linha de tabela depois da quebra", umDoc(umParagrafo(umTexto("a | b"), { type: "hardBreak" }, umTexto("--- | ---")))],
    ["alinhamento de tabela sem |", umDoc(umParagrafo(umTexto("`"), { type: "hardBreak" }, umTexto("---:")))],
    ["no item de tópico", umDoc({ type: "bulletList", content: [{ type: "listItem", content: [umParagrafo(umTexto("1. x"))] }] })],
    ["título que termina com #", umDoc({ type: "heading", attrs: { level: 2 }, content: [umTexto("Item #")] })],
  ])("o começo de linha que viraria bloco é escapado: %s", (_, original) => {
    expect(deMarkdown(paraMarkdown(original))).toEqual(conferir(original));
  });

  it("o editor também escreve legível (o mesmo escape do paraMarkdown)", () => {
    const editor = new Editor({ extensions: extensoesDoTexto(), content: umDoc(umParagrafo(umTexto("P&L snake_case 2*3"))) });
    expect(editor.getMarkdown()).toBe("P&L snake_case 2\\*3");
    editor.destroy();
  });

  it("o escape do Flow troca um método privado do @tiptap/markdown, que ainda existe", () => {
    // Se esta falhar, o TipTap mudou: rever editor/escapes.ts (comEscapesDoFlow).
    const prototipo = MarkdownManager.prototype as unknown as Record<string, unknown>;
    expect(typeof prototipo.encodeTextForMarkdown).toBe("function");
  });

  it.each([
    ["citação", (p: JSONContent) => umDoc({ type: "blockquote", content: [p] })],
    ["destaque", (p: JSONContent) => umDoc({ type: "destaque", attrs: { tipo: "nota", titulo: null }, content: [p] })],
  ])("[^1]: digitado dentro de %s volta igual", (_, envolver) => {
    const original = envolver(umParagrafo(umTexto("[^1]: fonte X")));
    expect(deMarkdown(paraMarkdown(original))).toEqual(conferir(original));
  });

  it("bloco de código com uma linha de crases dentro volta igual", () => {
    const original = umDoc({ type: "codeBlock", attrs: { language: null }, content: [umTexto("```js\nconst a = 1;\n```")] });
    const md = paraMarkdown(original);
    expect(md).toBe("````\n```js\nconst a = 1;\n```\n````");
    expect(deMarkdown(md)).toEqual(conferir(original));
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it.each(["E = mc²", "a == b", "=", "==", "a=b=c", "termina com barra \\"])(
    "realce com = volta com o realce e o texto: %j",
    (t) => {
      const original = umDoc(umParagrafo(umTexto("veja "), { ...umTexto(t), marks: [{ type: "highlight" }] }));
      expect(deMarkdown(paraMarkdown(original))).toEqual(conferir(original));
    },
  );

  it("dentro de código nada é escapado", () => {
    const md = "Use `P&L <b> *x* [[y]]`.\n\n```\na & b < c *d* \\e\n```";
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });
});

/** O JSON como o editor guarda (com os atributos padrão), para comparar com o que volta. */
function conferir(d: JSONContent): JSONContent {
  return getSchema(extensoesDoTexto()).nodeFromJSON(d).toJSON() as JSONContent;
}

describe("modelos de página nova", () => {
  it("a nota nasce vazia", () => {
    expect(MODELO.nota).toBe("");
  });

  it("o conteúdo nasce com o destaque Resumo e os títulos O que ficou e Anotações", () => {
    const doc = deMarkdown(MODELO.conteudo);
    expect(doc.content?.map((b) => b.type)).toEqual(["destaque", "heading", "heading"]);
    expect(doc.content?.[0].attrs?.tipo).toBe("resumo");
    expect(nos(doc, "heading").map((h) => h.content?.[0].text)).toEqual(["O que ficou", "Anotações"]);
  });
});
