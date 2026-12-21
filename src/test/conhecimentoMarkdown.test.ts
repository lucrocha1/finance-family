import { describe, expect, it } from "vitest";
import { Editor, getSchema, type JSONContent } from "@tiptap/core";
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

  it("não perde o texto da nota de rodapé", () => {
    const md = paraMarkdown(deMarkdown("Texto[^1]\n\n[^1]: nota"));
    expect(md).toContain("nota");
    expect(md).toContain("[^1]: nota"); // a definição fica crua, igual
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
});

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
