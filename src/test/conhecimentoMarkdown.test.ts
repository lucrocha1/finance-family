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

// A frase citada (desenho de Livros e Frases, "O Markdown"): sozinha na linha é um bloco; no meio do
// texto, ou como texto de um item de lista, é um "!" e o link de sempre.
const CITA_EM_BLOCO = [
  "![[A]]",
  "antes\n\n![[A]]\n\ndepois",
  "![[A#x|y]]",
  "> ![[A]]",
  "> [!ideia] T\n> ![[A]]",
  "- texto\n  ![[A]]",
  "1. texto\n   ![[A]]\n2. b",
  "- [ ] texto\n  ![[A]]",
  "![[Não existe]]",
];
const CITA_NO_TEXTO = [
  "Veja ![[A]] aqui.",
  "![[A]] aqui",
  "![[A]] ![[B]]",
  "- ![[A]]",
  "1. ![[A]]",
  "- [ ] ![[A]]",
  "- a\n- ![[A]]\n- b",
  "# ![[A]]",
  "Fim![[A|x]]",
];
const CITA_NO_CODIGO = ["`![[A]]` x", "```\n![[A]]\n```"];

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
  ...CITA_EM_BLOCO,
  ...CITA_NO_TEXTO,
  ...CITA_NO_CODIGO,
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
    ["colado\n![[A]]\ndepois", "colado\n\n![[A]]\n\ndepois"],
    ["![[A]]\n![[B]]", "![[A]]\n\n![[B]]"],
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

  it.each(CITA_EM_BLOCO)("a citação sozinha na linha é um bloco: %j", (md) => {
    const doc = deMarkdown(md);
    expect(nos(doc, "fraseCitada")).toHaveLength(1);
    expect(nos(doc, "wikiLink")).toEqual([]);
  });

  it.each(CITA_NO_TEXTO)("a citação no meio do texto é um ! e o link: %j", (md) => {
    const doc = deMarkdown(md);
    expect(nos(doc, "fraseCitada")).toEqual([]);
    expect(nos(doc, "wikiLink").length).toBeGreaterThan(0);
    expect(nos(doc, "text").some((t) => t.text?.endsWith("!"))).toBe(true);
  });

  it.each(CITA_NO_CODIGO)("em código a citação é só texto: %j", (md) => {
    const doc = deMarkdown(md);
    expect([...nos(doc, "fraseCitada"), ...nos(doc, "wikiLink")]).toEqual([]);
  });

  it("lê o nome, a âncora e o texto da citação", () => {
    expect(nos(deMarkdown("![[A#x|y]]"), "fraseCitada")[0].attrs).toEqual({ titulo: "A", ancora: "#x", texto: "y" });
    expect(nos(deMarkdown("![[A]]"), "fraseCitada")[0].attrs).toEqual({ titulo: "A", ancora: null, texto: null });
  });

  it("numa numerada, a citação entre linhas do item separa dois parágrafos", () => {
    const [item] = nos(deMarkdown("1. a\n   ![[A]]\n   b"), "listItem");
    expect(item.content?.map((b) => b.type)).toEqual(["paragraph", "fraseCitada", "paragraph"]);
    expect(nos(item, "text").map((t) => t.text)).toEqual(["a", "b"]);
  });

  it("a barra antes do ! continua onde sem ela viraria imagem", () => {
    const md = "Ei\\![x](https://a.b)";
    expect(paraMarkdown(deMarkdown(md))).toBe(md);
  });

  it("o ! com barra da entrega 1 lê como ! e link", () => {
    const [paragrafo] = deMarkdown("Veja \\![[A]] aqui.").content ?? [];
    expect(paragrafo.content?.map((n) => n.text ?? n.attrs?.titulo)).toEqual(["Veja !", "A", " aqui."]);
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

// Onde a citação mudaria de lugar, perderia o link ou ganharia espaços a cada gravação.
describe("a frase citada perto de outros blocos", () => {
  const MESMO_DOCUMENTO = [
    "![[Ação e reação]]",
    // o marked procura a próxima citação a partir do 2º caractere: não pode cortar a primeira linha ali
    "a![[A]]",
    // "!" e link sozinhos na linha (o que a entrega 1 gravou) não viram citação sem ninguém pedir
    "\\![[A]]",
    "a\n\\![[A]]\nb",
    // sem a barra seria uma imagem; com espaço no endereço, não
    "\\![[A]](nota)",
    "![[A]](p. 10)",
    // citação em citação
    "> > ![[A]]",
    "- a\n  > [!nota] x\n  > ![[A]]",
    // depois de uma lista ou citação, sem a linha em branco ela entraria no bloco de cima
    "- a\n  - b\n    ![[A]]",
    "- a\n  - b\n\n  ![[A]]",
    "- a\n  > q\n\n  ![[A]]",
    "1. a\n   - b\n\n   ![[A]]",
    "- [ ] a\n  - [ ] b\n\n  ![[A]]",
    // e a divisória colada embaixo faria um título
    "- a\n  ![[A]]\n\n  ---",
    "1. a\n   ![[A]]\n\n   ---",
    "| x |\n|---|\n| 1 |\n\n![[A]]",
    // a citação na linha do marcador é o texto do item, com as linhas coladas nela
    "- ![[A]]\n  texto",
    "- ![[A]]\n  ![[B]]",
    "- ![[A]]\n\n  texto\n- b",
    // item que ficou sem texto em cima da citação
    "-\n  ![[A]]",
    "1. \n   ![[A]]",
    "- [ ] \n  ![[A]]",
    // o texto depois dela é outro parágrafo
    "- a\n  ![[A]]\n\n  b",
    "1. a\n   ![[A]]\n\n   b\n   c",
  ];

  it.each(MESMO_DOCUMENTO)("ida e volta igual, com o mesmo documento: %j", (md) => {
    const doc = deMarkdown(md);
    expect(paraMarkdown(doc)).toBe(md);
    expect(nos(doc, "fraseCitada").length + nos(doc, "wikiLink").length).toBe(md.split("![[").length - 1);
  });

  it.each([
    ["a\n![[A]]  \n- b", "a\n\n![[A]]\n\n- b"],
    ["a\n![[A]]\n| x |\n|---|", "a\n\n![[A]]\n\n| x |\n|---|"],
    ["- a\n  ![[A]]\n  b", "- a\n  ![[A]]\n\n  b"],
    ["- a\n![[A]]", "- a\n  ![[A]]"],
    ["- \\![[A]]", "- ![[A]]"],
  ])("%j vira %j", (fora, canonico) => {
    expect(paraMarkdown(deMarkdown(fora))).toBe(canonico);
    expect(deMarkdown(canonico)).toEqual(deMarkdown(fora));
  });

  it.each(["- x\n  1. a\n     ![[A]]\n     b **c** [[D]]", "- x\n  - [ ] a\n    ![[A]]\n    b **c** [[D]]"])(
    "em lista dentro de lista, o texto depois da citação mantém a marca e o link: %j",
    (md) => {
      const doc = deMarkdown(md);
      expect(nos(doc, "fraseCitada")).toHaveLength(1);
      expect(nos(doc, "wikiLink").map((l) => l.attrs?.titulo)).toEqual(["D"]);
      expect(nos(doc, "text").find((t) => t.text === "c")?.marks).toEqual([{ type: "bold" }]);
      expect(deMarkdown(paraMarkdown(doc))).toEqual(doc);
    },
  );

  it("a marca que segura o ! não sai no Markdown, nem de um pedaço da nota", () => {
    const pedaco = umParagrafo(umTexto("Veja !"), { type: "wikiLink", attrs: { titulo: "A" } });
    expect(paraMarkdown(pedaco)).toBe("Veja ![[A]]");
    const editor = new Editor({ extensions: extensoesDoTexto(), content: umDoc(pedaco) });
    expect(editor.getMarkdown()).toBe("Veja ![[A]]");
    expect(editor.markdown?.serialize(pedaco)).toBe("Veja ![[A]]");
    editor.destroy();
  });

  it("um texto em que o leitor de Markdown lança erro abre cru, igual", () => {
    const md = "a\n>     2. y\nb\n\n![[A]]";
    expect(deMarkdown(md).content).toEqual([{ type: "markdownCru", attrs: { md } }]);
  });
});

/** O documento numa linha, para conferir o que abre: `ol[li[p(a) code(x)]]`. */
function esboco(no: JSONContent): string {
  const filhos = no.content ?? [];
  const [juntos, blocos] = [filhos.map(esboco).join(""), filhos.map(esboco).join(" ")];
  switch (no.type) {
    case "doc":
      return blocos;
    case "text":
      return no.marks?.some((m) => m.type === "bold") ? `**${no.text}**` : (no.text ?? "");
    case "hardBreak":
      return "↵";
    case "wikiLink":
      return `[[${no.attrs?.titulo}]]`;
    case "fraseCitada":
      return `![[${no.attrs?.titulo}]]`;
    case "paragraph":
      return `p(${juntos})`;
    case "codeBlock":
      return `code${no.attrs?.language ? `:${no.attrs.language}` : ""}(${juntos})`;
    case "markdownCru":
      return `cru(${no.attrs?.md})`;
    case "orderedList":
      return `ol${no.attrs?.start === 1 ? "" : `:${no.attrs?.start}`}[${blocos}]`;
  }
  const nome = { bulletList: "ul", listItem: "li", taskList: "tarefas", taskItem: "tarefa" }[no.type ?? ""];
  return `${nome ?? no.type}[${blocos}]`;
}

/** Os textos com cara de negrito ou de link: o `esboco` os mostra iguais aos de verdade. */
const marcasEscritas = (doc: JSONContent) => nos(doc, "text").map((t) => t.text ?? "").filter((t) => /\*\*|\[\[/.test(t));

// As falhas da entrega 1 que estragavam notas: o código recuado sumia ao abrir; a numerada recuada perdia
// itens; e o que fica embaixo de um item numerado perdia a formatação, mudava de lugar ou ganhava um espaço
// por linha a cada gravação.
describe("código e listas numeradas abrem e gravam sem perder texto", () => {
  /** [o texto, o que abre, o que grava (quando não é o mesmo texto)] */
  type Caso = [md: string, abre: string, grava?: string];

  function confereCaso(md: string, abre: string, grava = md) {
    const doc = deMarkdown(md);
    expect(esboco(doc)).toBe(abre);
    // Só é texto o que a barra segura.
    if (!md.includes("\\")) expect(marcasEscritas(doc)).toEqual([]);
    const gravacoes = [paraMarkdown(doc)];
    for (let i = 0; i < 2; i++) gravacoes.push(paraMarkdown(deMarkdown(gravacoes[i])));
    expect(gravacoes).toEqual([grava, grava, grava]);
    expect(deMarkdown(grava)).toEqual(doc);
  }

  const CODIGO_RECUADO: Caso[] = [
    ["a\n\n ```\n x\n ```", "p(a) code(x)", "a\n\n```\nx\n```"],
    ["  ```ts\n  const x = 1;\n  ```", "code:ts(const x = 1;)", "```ts\nconst x = 1;\n```"],
    ["   ~~~js\n   a\n     b\n   ~~~\n\nfim", "code:js(a\n  b) p(fim)", "```js\na\n  b\n```\n\nfim"],
    [">  ```\n>  x\n>  ```", "blockquote[code(x)]", "> ```\n> x\n> ```"],
    ["- a\n\n    ```\n    x\n    ```", "ul[li[p(a) code(x)]]", "- a\n  ```\n  x\n  ```"],
    ["1. a\n\n   b\n   ```\n   x\n   ```", "ol[li[p(a) p(b) code(x)]]"],
    // recuado com 4 espaços, sem cerca, já abria
    ["a\n\n    x", "p(a) code(x)", "a\n\n```\nx\n```"],
  ];

  const NUMERADA_RECUADA: Caso[] = [
    [" 1. a\n1. b", "ol[li[p(a)] li[p(b)]]", "1. a\n2. b"],
    ["  1. a\n2. b\n3. c", "ol[li[p(a)] li[p(b)] li[p(c)]]", "1. a\n2. b\n3. c"],
    ["   10. d\n1. x", "ol:10[li[p(d)] li[p(x)]]", "10. d\n11. x"],
    ["  7. a\n 8. b\n9. c\n   - d", "ol:7[li[p(a)] li[p(b)] li[p(c) ul[li[p(d)]]]]", "7. a\n8. b\n9. c\n   - d"],
    ["1. a\n      1. b\n   1. c", "ol[li[p(a) ol[li[p(b)] li[p(c)]]]]", "1. a\n   1. b\n   2. c"],
    [">  1. a\n> 1. b", "blockquote[ol[li[p(a)] li[p(b)]]]", "> 1. a\n> 2. b"],
    ["> [!nota] T\n>   1. a\n> 2. b", "destaque[ol[li[p(a)] li[p(b)]]]", "> [!nota] T\n> 1. a\n> 2. b"],
    [" 1. a ![[A]]\n1. ![[B]]", "ol[li[p(a ![[A]])] li[p(![[B]])]]", "1. a ![[A]]\n2. ![[B]]"],
  ];

  const TEXTO_NO_ITEM_NUMERADO: Caso[] = [
    ["- a\n  1. b\n\n     c **x** [[L]]", "ul[li[p(a) ol[li[p(b) p(c **x** [[L]])]]]]", "- a\n  1. b\n  \n     c **x** [[L]]"],
    ["- a\n  1. b\n     ![[A]]\n\n     c **x**", "ul[li[p(a) ol[li[p(b) ![[A]] p(c **x**)]]]]", "- a\n  1. b\n     ![[A]]\n  \n     c **x**"],
    // a linha solta depois da citação faz o marked reler a lista sozinho
    ["> 1. a **x**\nb [[L]]", "blockquote[ol[li[p(a **x**↵b [[L]])]]]", "> 1. a **x**\n>   b [[L]]"],
    ["1. a\n\n   b\n   c", "ol[li[p(a) p(b↵c)]]"],
    ["1. a\n\n    b\n    c", "ol[li[p(a) p(b↵c)]]", "1. a\n\n   b\n   c"],
    ["10. a\n\n    b\n    c", "ol:10[li[p(a) p(b↵c)]]"],
    ["1. a\n   ![[A]]\n\n   b\n   c", "ol[li[p(a) ![[A]] p(b↵c)]]"],
  ];

  const EMBAIXO_DO_ITEM_NUMERADO: Caso[] = [
    ["1. x\n   ```\n   a\n   ```", "ol[li[p(x) code(a)]]"],
    ["1. x\n   ```ts\n   a\n     b\n\n    c\n   ```\n2. y", "ol[li[p(x) code:ts(a\n  b\n\n c)] li[p(y)]]", "1. x\n   ```ts\n   a\n     b\n   \n    c\n   ```\n2. y"],
    ["1. x\n   ~~~\n   a\n   ~~~", "ol[li[p(x) code(a)]]", "1. x\n   ```\n   a\n   ```"],
    ["100. x\n     ```\n     a\n     ```", "ol:100[li[p(x) code(a)]]"],
    // recuos de quem escreve à mão: 2 e 4 espaços, tabulação, e 3 embaixo de "10."
    ["1. x\n  ```\n  a\n    b\n  ```", "ol[li[p(x) code(a\n  b)]]", "1. x\n   ```\n   a\n     b\n   ```"],
    ["1. x\n    ```\n    a\n      b\n    ```", "ol[li[p(x) code(a\n  b)]]", "1. x\n   ```\n   a\n     b\n   ```"],
    ["1. x\n\t```\n\ta\n\t\tb\n\t```", "ol[li[p(x) code(a\n\tb)]]", "1. x\n   ```\n   a\n   \tb\n   ```"],
    ["10. x\n   ```\n     a\n   ```", "ol:10[li[p(x) code(  a)]]", "10. x\n    ```\n      a\n    ```"],
    // o código volta para a esquerda do que veio antes: o recuo de dentro é medido da cerca dele
    ["1. x\n    - y\n   ```\n     a\n   ```", "ol[li[p(x) ul[li[p(y)]] code(  a)]]", "1. x\n   - y\n   ```\n     a\n   ```"],
    ["1. a\n   - b\n     c\n   - d", "ol[li[p(a) ul[li[p(b↵c)] li[p(d)]]]]"],
    ["1. a\n    - b\n    - c\n      - d", "ol[li[p(a) ul[li[p(b)] li[p(c) ul[li[p(d)]]]]]]", "1. a\n   - b\n   - c\n     - d"],
    ["1. a\n\t- b\n\t\t- c\n\t- d", "ol[li[p(a) ul[li[p(b) ul[li[p(c)]]] li[p(d)]]]]", "1. a\n   - b\n     - c\n   - d"],
    // tópico mais à esquerda que o primeiro: o que está embaixo dele continua dele
    ["1. a\n   - b\n  - c\n    - d", "ol[li[p(a) ul[li[p(b)] li[p(c) ul[li[p(d)]]]]]]", "1. a\n   - b\n   - c\n     - d"],
    ["1. x\n   | a |\n   |---|\n   | 1 |", "ol[li[p(x) cru(| a |\n|---|\n| 1 |)]]"],
    ["1. x\n\n   | a |\n   |---|\n   | 1 |", "ol[li[p(x) cru(| a |\n|---|\n| 1 |)]]", "1. x\n   | a |\n   |---|\n   | 1 |"],
    ["1. x\n  y\n   a | b\n   ---|---\n   1 | 2", "ol[li[p(x↵y) cru(a | b\n---|---\n1 | 2)]]"],
    ["1. a\n   1. x\n      ```\n      b\n       c\n      ```\n   2. y", "ol[li[p(a) ol[li[p(x) code(b\n c)] li[p(y)]]]]"],
    ["1. a\n   1. x\n      | t |\n      |---|\n2. b", "ol[li[p(a) ol[li[p(x) cru(| t |\n|---|)]]] li[p(b)]]"],
    ["- a\n  1. x\n     ```\n     b\n     ```", "ul[li[p(a) ol[li[p(x) code(b)]]]]"],
    ["> 1. x\n>    ```\n>    a\n>    ```", "blockquote[ol[li[p(x) code(a)]]]"],
    ["1. x\n   > [!nota] T\n   > a\n   > b", "ol[li[p(x) destaque[p(a↵b)]]]"],
    ["1. x\n   ![[A]]\n   ```\n   a\n   ```", "ol[li[p(x) ![[A]] code(a)]]"],
    ["1. x\n   ```\n   a\n   ```\n   ![[A]]\n2. y", "ol[li[p(x) code(a) ![[A]]] li[p(y)]]"],
  ];

  const CHECKLIST_NO_ITEM_NUMERADO: Caso[] = [
    ["1. t\n   - [ ] a\n   - [ ] b", "ol[li[p(t) tarefas[tarefa[p(a)] tarefa[p(b)]]]]"],
    ["1. t\n   - [ ] a\n     - [x] b\n   - [ ] c\n2. u", "ol[li[p(t) tarefas[tarefa[p(a) tarefas[tarefa[p(b)]]] tarefa[p(c)]]] li[p(u)]]"],
    ["1. t\n    - [ ] a\n    - [ ] b", "ol[li[p(t) tarefas[tarefa[p(a)] tarefa[p(b)]]]]", "1. t\n   - [ ] a\n   - [ ] b"],
    // meio torto, mas nenhum está dentro do outro
    ["1. t\n   - [ ] a\n    - [ ] b", "ol[li[p(t) tarefas[tarefa[p(a)] tarefa[p(b)]]]]", "1. t\n   - [ ] a\n   - [ ] b"],
    ["1. t\n   - [ ] a\n\n   q **x**\n   r", "ol[li[p(t) tarefas[tarefa[p(a)]] p(q **x**↵r)]]"],
    ["1. t\n   ![[A]]\n   - [ ] a\n   - [ ] b", "ol[li[p(t) ![[A]] tarefas[tarefa[p(a)] tarefa[p(b)]]]]"],
    ["1. t\n   - [ ] a\n     ![[A]]\n   - [ ] b", "ol[li[p(t) tarefas[tarefa[p(a) ![[A]]] tarefa[p(b)]]]]"],
  ];

  // O que fica dentro do item, um caso por falha. As combinações estão em conhecimentoListas.test.ts.
  const BLOCOS_SEGUIDOS: Caso[] = [
    ["- a\n\n  ---", "ul[li[p(a) horizontalRule[]]]"],
    ["1. a\n\n   ---\n2. b", "ol[li[p(a) horizontalRule[]] li[p(b)]]"],
    ["- a\n  > b\n\n  > c", "ul[li[p(a) blockquote[p(b)] blockquote[p(c)]]]"],
    ["- a\n  > [!nota] T\n  > b\n\n  | k |\n  |---|", "ul[li[p(a) destaque[p(b)] cru(| k |\n|---|)]]"],
    ["- a\n  | k |\n  |---|\n\n  | w |\n  |---|", "ul[li[p(a) cru(| k |\n|---|) cru(| w |\n|---|)]]"],
    ["- a\n  - b\n\n  | k |\n  |---|", "ul[li[p(a) ul[li[p(b)]] cru(| k |\n|---|)]]"],
    ["- a\n  <aside>\n  b\n  </aside>\n\n  > c", "ul[li[p(a) cru(<aside>\nb\n</aside>) blockquote[p(c)]]]"],
    ["- [ ] a\n\n  b\n\n  2. c", "tarefas[tarefa[p(a) p(b) ol:2[li[p(c)]]]]"],
    ["- a\n  | k |\n  |---|\n\n  b", "ul[li[p(a) cru(| k |\n|---|) p(b)]]"],
    ["- a\n  ## b\n\n  c", "ul[li[p(a) heading[b] p(c)]]"],
    // embaixo de uma linha funda o marked já termina a lista: colado sempre voltou, e continua colado
    [
      "- a\n  - b\n    - c\n      - d\n        - e\n  | k |\n  |---|",
      "ul[li[p(a) ul[li[p(b) ul[li[p(c) ul[li[p(d) ul[li[p(e)]]]]]]]] cru(| k |\n|---|)]]",
    ],
    ["- t\n  - [ ] a\n\n  q", "ul[li[p(t) tarefas[tarefa[p(a)]] p(q)]]"],
    // o recuo de 4 espaços, de tabulação ou torto não leva o bloco para dentro da sublista ao gravar
    ["- t\n\t- [ ] a\n\n\tq", "ul[li[p(t) tarefas[tarefa[p(a)]] p(q)]]", "- t\n  - [ ] a\n\n  q"],
    ["- t\n   - [ ] a\n   q", "ul[li[p(t) tarefas[tarefa[p(a)]] p(q)]]", "- t\n  - [ ] a\n\n  q"],
    ["- a\n    - b\n\n    | k |\n    |---|", "ul[li[p(a) ul[li[p(b)]] cru(| k |\n|---|)]]", "- a\n  - b\n\n  | k |\n  |---|"],
    ["- a\n    - b\n\n    **c** d", "ul[li[p(a) ul[li[p(b)]] p(**c** d)]]", "- a\n  - b\n\n  **c** d"],
    ["- [ ] a\n  | k |\n  |---|\n  | 1 |", "tarefas[tarefa[p(a) cru(| k |\n|---|\n| 1 |)]]"],
    // procurar a tabela não registra a definição, que faria do [k] um link
    ["- [ ] a\n  [k]: b\n  ---", "tarefas[tarefa[p(a↵[k]: b) horizontalRule[]]]", "- [ ] a\n  \\[k\\]: b\n  ---"],
    // o que já voltava colado continua colado
    ["- [ ] a\n  |---|\n  [^1]: b", "tarefas[tarefa[p(a) cru(|---|\n[^1]: b)]]"],
    ["1. a\n\n   b\n   <br>\n   ---", "ol[li[p(a) p(b) cru(<br>\n---)]]"],
    ["- [ ] a\n  - b\n   <b>c</b>", "tarefas[tarefa[p(a) ul[li[p(b)]] cru( <b>c</b>)]]"],
    // logo embaixo de tópicos, a tarefa é lida de outro jeito: colado, o HTML já voltava
    ["- a\n\n- [ ] b\n  <br>", "ul[li[p(a)]] tarefas[tarefa[p(b) cru(<br>)]]"],
    ["- a\n\n- [ ] b\n  ![x](https://x.y/a.png)\n\n  2. c", "ul[li[p(a)]] tarefas[tarefa[p(b) image[] ol:2[li[p(c)]]]]"],
    ["> [!nota] T\n>\n> 2. a", "destaque[ol:2[li[p(a)]]]"],
    // o que está logo em cima do bloco, ou em volta da lista, decide se ele pode ficar colado
    ["- a\n\n  [k]: https://x.y", "ul[li[p(a) cru([k]: https://x.y)]]"],
    ["- a\n  - b\n\n  a. c", "ul[li[p(a) ul[li[p(b)]] ol[li[p(c)]]]]"],
    ["- x\n  [^1]: n\n\n  ---", "ul[li[p(x) cru([^1]: n) horizontalRule[]]]"],
    ["-\n  - &nbsp;\n    ## h\n\n  x\n\n  <br>", "ul[li[p() ul[li[p() heading[h]]] p(x) cru(<br>)]]"],
    ["1. t\n   - a\n   - [ ] \n     > x\n\n   a[^1]", "ol[li[p(t) ul[li[p(a)]] tarefas[tarefa[p() blockquote[p(x)]]] cru(a[^1])]]"],
    // a tabela da tarefa é achada pelo lugar dela: a mesma linha pode estar em outro ponto da lista
    [
      "- [ ] a\n  ## h\n  k | w\n  --- | ---\n  1 | 2\n- [ ] b\n  k | w\n  c",
      "tarefas[tarefa[p(a) heading[h] cru(k | w\n--- | ---\n1 | 2)] tarefa[p(b↵k | w↵c)]]",
    ],
    [
      "- [ ] a\n  | k |\n  |---|\n  | k |\n- [ ] b\n  | k |\n  |---|\n  | 1 |\n\nc",
      "tarefas[tarefa[p(a) cru(| k |\n|---|\n| k |)] tarefa[p(b) cru(| k |\n|---|\n| 1 |)]] p(c)",
    ],
    ["- [ ] a\n\n  k | w\n- [ ] b\n  k | w\n  --- | ---", "tarefas[tarefa[p(a) p(k | w)] tarefa[p(b) cru(k | w\n--- | ---)]]"],
    // a fórmula termina o texto do item numerado, mas não o de um parágrafo de baixo
    ["1. a\n   $$b[^1]", "ol[li[p(a) cru($$b[^1])]]"],
    ["1. a\n\n   b\n\n   $$c[^1]", "ol[li[p(a) p(b) cru($$c[^1])]]"],
    // com uma linha em branco no último item, a numerada termina na primeira linha sem recuo
    ["- x\n  1. a\n  \n     b\n  | k |\n  |---|", "ul[li[p(x) ol[li[p(a) p(b)]] cru(| k |\n|---|)]]"],
    ["- x\n  1. a\n\n  | k |\n  |---|", "ul[li[p(x) ol[li[p(a)]] cru(| k |\n|---|)]]"],
  ];

  // De que item é cada linha, quando há uma numerada dentro de outro item.
  const NO_ITEM_CERTO: Caso[] = [
    ["1. a\n   1. b\n\n   c", "ol[li[p(a) ol[li[p(b)]] p(c)]]"],
    ["1. a\n   1. b\n   ```\n   x\n   ```", "ol[li[p(a) ol[li[p(b)]] code(x)]]"],
    ["1. a\n   1. b\n   - c\n   2. d\n2. e", "ol[li[p(a) ol[li[p(b)]] ul[li[p(c)]] ol:2[li[p(d)]]] li[p(e)]]"],
    ["1. a\n   1. b\n   \n      c\n\n   d", "ol[li[p(a) ol[li[p(b) p(c)]] p(d)]]"],
    // também para quem escreve com 2 ou 4 espaços, com tabulação, ou com a sublista mais recuada
    ["1. a\n  1. b\n\n  c", "ol[li[p(a) ol[li[p(b)]] p(c)]]", "1. a\n   1. b\n\n   c"],
    ["1. a\n    1. b\n    - c", "ol[li[p(a) ol[li[p(b)]] ul[li[p(c)]]]]", "1. a\n   1. b\n   - c"],
    ["1. a\n\t1. b\n\n\tc", "ol[li[p(a) ol[li[p(b)]] p(c)]]", "1. a\n   1. b\n\n   c"],
    ["1. a\n\t1. b\n  2. c", "ol[li[p(a) ol[li[p(b)] li[p(c)]]]]", "1. a\n   1. b\n   2. c"],
    ["1. a\n      1. b\n\n     c", "ol[li[p(a) ol[li[p(b)]] p(c)]]", "1. a\n   1. b\n\n   c"],
    ["- a\n    1. b\n\n    c", "ul[li[p(a) ol[li[p(b)]] p(c)]]", "- a\n  1. b\n\n  c"],
    ["- [ ] a\n    1. b\n\n    c", "tarefas[tarefa[p(a) ol[li[p(b)]] p(c)]]", "- [ ] a\n  1. b\n\n  c"],
    ["- [ ] a\n\n    1. b\n    - c", "tarefas[tarefa[p(a) ol[li[p(b)]] ul[li[p(c)]]]]", "- [ ] a\n  1. b\n  - c"],
    ["1. a\n\u00a0\u00a0\u00a01. b", "ol[li[p(a) ol[li[p(b)]]]]", "1. a\n   1. b"],
    // na página não há item em cima: o que tem recuo continua no item, também quando a lista toda está recuada
    ["  1. a\n\n  b", "ol[li[p(a) p(b)]]", "1. a\n\n   b"],
    // a linha solta continua o texto da sublista, mesmo com uma linha em branco acima dela
    ["1. a\n\n   1. b\nc", "ol[li[p(a) ol[li[p(b↵c)]]]]", "1. a\n   1. b\n     c"],
    // depois da sublista começa outro bloco, medido de novo e sem o que valia acima dela
    ["1. a\n\n      b\n      1. c\n   ---\n    d", "ol[li[p(a) p(b) ol[li[p(c)]] horizontalRule[] p( d)]]", "1. a\n\n   b\n   1. c\n   ---\n\n    d"],
    // a numerada que está num tópico, ou numa tarefa, fica nele
    ["1. a\n   - b\n     1. c\n     2. d\n   - e\n2. f", "ol[li[p(a) ul[li[p(b) ol[li[p(c)] li[p(d)]]] li[p(e)]]] li[p(f)]]"],
    ["1. a\n   - [ ] b\n     1. c\n   - [ ] d", "ol[li[p(a) tarefas[tarefa[p(b) ol[li[p(c)]]] tarefa[p(d)]]]]"],
    ["1. a\n  - b\n    1. c\n  - d", "ol[li[p(a) ul[li[p(b) ol[li[p(c)]]] li[p(d)]]]]", "1. a\n   - b\n     1. c\n   - d"],
    ["1. a\n\t- b\n\t\t1. c", "ol[li[p(a) ul[li[p(b) ol[li[p(c)]]]]]]", "1. a\n   - b\n     1. c"],
    // a que está na coluna do tópico é do item, como o editor grava uma embaixo da outra
    ["1. a\n   - b\n   2. c", "ol[li[p(a) ul[li[p(b)]] ol:2[li[p(c)]]]]"],
    ["1. a\n   - b\n   b. c", "ol[li[p(a) ul[li[p(b)]] ol:2[li[p(c)]]]]"],
    ["1. a\n\n   b\n   2. c", "ol[li[p(a) p(b) ol:2[li[p(c)]]]]"],
    // dentro do código, nada é item
    ["1. x\n   ```\n   1. a\n   ```", "ol[li[p(x) code(1. a)]]"],
    ["1. x\n   - y\n     ```\n     1. a\n     ```\n   1. z", "ol[li[p(x) ul[li[p(y) code(1. a)]] ol[li[p(z)]]]]"],
    ["1. x\n  ```\n  1. a\n    2. b\n  ```\n2. y", "ol[li[p(x) code(1. a\n  2. b)] li[p(y)]]", "1. x\n   ```\n   1. a\n     2. b\n   ```\n2. y"],
    ["1. x\n   1. y\n      ```\n      1. a\n      ```\n\n   z", "ol[li[p(x) ol[li[p(y) code(1. a)]] p(z)]]"],
    // a cerca que ficou aberta termina na numerada à esquerda dela
    ["1. x\n   ```\n   a\n2. y", "ol[li[p(x) code(a)] li[p(y)]]", "1. x\n   ```\n   a\n   ```\n2. y"],
    ["1. x\n    ```\n    a\n   1. y\n   - z\n     1. w", "ol[li[p(x) code(a) ol[li[p(y)]] ul[li[p(z) ol[li[p(w)]]]]]]", "1. x\n   ```\n   a\n   ```\n   1. y\n   - z\n     1. w"],
    // na tarefa com 4 espaços, ou no tópico que não começa por um texto, o que vem depois da numerada também sai dela
    ["- [ ] a\n\n    p\n\n    1. b\n\n    c", "tarefas[tarefa[p(a) p(  p) ol[li[p(b)]] p(c)]]", "- [ ] a\n\n    p\n  1. b\n\n  c"],
    [
      "- [ ] a\n\n    > p\n\n    1. b\n    2. c\n\n    ```\n    1. x\n    y\n    ```\n\n    - fim",
      "tarefas[tarefa[p(a) blockquote[p(p)] ol[li[p(b)] li[p(c)]] code(1. x\ny) ul[li[p(fim)]]]]",
      "- [ ] a\n  > p\n  1. b\n  2. c\n  ```\n  1. x\n  y\n  ```\n  - fim",
    ],
    // o recuo a mais da numerada não fica na frente dos textos de baixo; no de um texto, ele continua como está na nota
    ["- [ ] a\n\n    1. b\n\n    c\n\n    d", "tarefas[tarefa[p(a) ol[li[p(b)]] p(c) p(d)]]", "- [ ] a\n  1. b\n\n  c\n\n  d"],
    ["- [ ] a\n\n    b", "tarefas[tarefa[p(a) p(  b)]]"],
    ["- ![[N]]\n    1. b\n    - c", "ul[li[p(![[N]]) ol[li[p(b)]] ul[li[p(c)]]]]", "- ![[N]]\n  1. b\n  - c"],
    // a citação que está num item é uma página de novo
    ["- a\n  >   1. b\n  >\n  >   c", "ul[li[p(a) blockquote[ol[li[p(b) p(c)]]]]]", "- a\n  > 1. b\n  >\n  >    c"],
    // a lista da página toda recuada, com um código na coluna dela
    ["  1. a\n  ```\n  1. x\n  ```\n  2. b", "ol[li[p(a) code(1. x)] li[p(b)]]", "1. a\n   ```\n   1. x\n   ```\n2. b"],
    // o ```assim``` numa linha só não abre código
    ["  1. a\n  ```x```\n  2. b", "ol[li[p(a) p(x)] li[p(b)]]", "1. a\n\n   `x`\n2. b"],
    // coladas embaixo da sublista, no recuo do item de cima, a citação e o HTML são dele, como o editor já gravou
    ["1. a\n   1. b\n   > q\n2. d", "ol[li[p(a) ol[li[p(b)]] blockquote[p(q)]] li[p(d)]]"],
    ["- a\n  1. b\n  > [!nota] T\n  > q\n- d", "ul[li[p(a) ol[li[p(b)]] destaque[p(q)]] li[p(d)]]"],
    ["- [ ] a\n  1. b\n  <aside>\n  x\n  </aside>\n- [ ] d", "tarefas[tarefa[p(a) ol[li[p(b)]] cru(<aside>\nx\n</aside>)] tarefa[p(d)]]"],
    ["- a\n  - x\n  - [ ] b\n    1. c\n    > q", "ul[li[p(a) ul[li[p(x)]] tarefas[tarefa[p(b) ol[li[p(c)]] blockquote[p(q)]]]]]"],
    // a não ser que a linha depois da citação volte para dentro da sublista; uma que não chega lá não a leva
    ["- a\n  1. b\n  > q\n\n     c", "ul[li[p(a) ol[li[p(b) blockquote[p(q)] p(c)]]]]", "- a\n  1. b\n     > q\n  \n     c"],
    ["- a\n  1. b\n  > q\n\n    c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] p(  c)]]"],
    ["- a\n  1. b\n\n  > q\n\n     c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] p(   c)]]"],
    ["- a\n  1. b\n\n  > q\n\n  > r\n\n     c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] blockquote[p(r)] p(   c)]]"],
    ["- a\n  1. b\n\n  > q\n\n  \n\n     c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] p() p(   c)]]"],
    ["- a\n  1. b\n\n  > q\n\n     c<br>", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] cru(   c<br>)]]"],
    ["- a\n  1. b\n  > q\n\n  2. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] ol:2[li[p(c)]]]]"],
    // e a linha com número embaixo da citação é outro item, dentro do tópico e da tarefa também
    ["- a\n  1. b\n  > q\n  2. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] ol:2[li[p(c)]]]]", "- a\n  1. b\n  > q\n\n  2. c"],
    ["- [ ] a\n  1. b\n  > q\n  2. c\n- [ ] d", "tarefas[tarefa[p(a) ol[li[p(b)]] blockquote[p(q)] ol:2[li[p(c)]]] tarefa[p(d)]]", "- [ ] a\n  1. b\n  > q\n\n  2. c\n- [ ] d"],
    ["- a\n  1. b\n  2. c\n  > q\n  3. d\n- e", "ul[li[p(a) ol[li[p(b)] li[p(c)]] blockquote[p(q)] ol:3[li[p(d)]]] li[p(e)]]", "- a\n  1. b\n  2. c\n  > q\n\n  3. d\n- e"],
    ["- a\n  1. b\n  > [!nota] T\n  > q\n  2. c", "ul[li[p(a) ol[li[p(b)]] destaque[p(q)] ol:2[li[p(c)]]]]", "- a\n  1. b\n  > [!nota] T\n  > q\n\n  2. c"],
    ["- a\n  - x\n  - [ ] b\n    1. c\n    > q\n    2. d", "ul[li[p(a) ul[li[p(x)]] tarefas[tarefa[p(b) ol[li[p(c)]] blockquote[p(q)] ol:2[li[p(d)]]]]]]", "- a\n  - x\n  - [ ] b\n    1. c\n    > q\n  \n    2. d"],
    ["- a\n  1. b\n  > `<b>`\n  2. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(<b>)] ol:2[li[p(c)]]]]", "- a\n  1. b\n  > `<b>`\n\n  2. c"],
    ["- a\n  a. b\n  > q\n  b. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] ol:2[li[p(c)]]]]", "- a\n  a. b\n  > q\n\n  b. c"],
    ["- a\n  1. b\n\n  > q\n\n  > r\n  c\n  2. d", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] blockquote[p(r↵c)] ol:2[li[p(d)]]]]", "- a\n  1. b\n  > q\n\n  > r\n  > c\n\n  2. d"],
    // a fórmula também não entra na citação
    ["- a\n  1. b\n  > q\n  $$\n  x\n  $$\n  2. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] p($$↵x↵$$) ol:2[li[p(c)]]]]", "- a\n  1. b\n  > q\n\n  $$\n  x\n  $$\n  2. c"],
    ["- [ ] a\n  1. b\n  > q\n  $$\n  x\n  $$", "tarefas[tarefa[p(a) ol[li[p(b)]] blockquote[p(q)] p($$↵x↵$$)]]", "- [ ] a\n  1. b\n  > q\n\n  $$\n  x\n  $$"],
    // o que está na citação é dela, e sem uma numerada em cima vale o do Markdown: é mais uma linha dela
    ["- a\n  1. b\n  > q\n  > 2. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q↵2. c)]]]", "- a\n  1. b\n  > q\n  > 2\\. c"],
    ["- a\n  > q\n  2. c", "ul[li[p(a) blockquote[p(q) ol:2[li[p(c)]]]]]", "- a\n  > q\n  >\n  > 2. c"],
    ["- a\n  - b\n\n  > q\n  2. c", "ul[li[p(a) ul[li[p(b)]] blockquote[p(q) ol:2[li[p(c)]]]]]", "- a\n  - b\n  > q\n  >\n  > 2. c"],
    ["1. a\n\n> q\n2. c", "ol[li[p(a)]] blockquote[p(q) ol:2[li[p(c)]]]", "1. a\n\n> q\n>\n> 2. c"],
    // o mesmo embaixo de uma tabela e de um HTML que fechou; o número dentro do HTML é dele
    ["- a\n  1. b\n\n  | x |\n  |---|\n  2. c", "ul[li[p(a) ol[li[p(b)]] cru(| x |\n|---|) ol:2[li[p(c)]]]]", "- a\n  1. b\n\n  | x |\n  |---|\n\n  2. c"],
    ["- [ ] a\n  1. b\n  <aside>\n  1. x\n  </aside>\n  2. c", "tarefas[tarefa[p(a) ol[li[p(b)]] cru(<aside>\n1. x\n</aside>) ol:2[li[p(c)]]]]", "- [ ] a\n  1. b\n  <aside>\n  1. x\n  </aside>\n\n  2. c"],
    ["- a\n  1. b\n  <aside>\n  <b>x</b>\n  2. c", "ul[li[p(a) ol[li[p(b)]] cru(<aside>\n<b>x</b>\n2. c)]]"],
    ["- a\n  1. b\n  <aside>\n  x\n  </aside>\n  ```\n  2. c\n  ```", "ul[li[p(a) ol[li[p(b)]] cru(<aside>\nx\n</aside>\n```\n2. c\n```)]]"],
    ["- a\n    1. b\n\n    <aside>x</aside>\n    <aside>y</aside>\n    2. c", "ul[li[p(a) ol[li[p(b)]] cru(<aside>x</aside>\n<aside>y</aside>) ol:2[li[p(c)]]]]", "- a\n  1. b\n  <aside>x</aside>\n  <aside>y</aside>\n\n  2. c"],
    ["- a\n  1. b\n  <aside>x</aside>\n  ```\n  2. c\n  ```\n  2. d", "ul[li[p(a) ol[li[p(b)]] cru(<aside>x</aside>\n```\n2. c\n```) ol:2[li[p(d)]]]]", "- a\n  1. b\n  <aside>x</aside>\n  ```\n  2. c\n  ```\n\n  2. d"],
    ["- a\n  1. b\n\n  <?x\n  1. y\n  ?>", "ul[li[p(a) ol[li[p(b)]] cru(<?x\n1. y\n?>)]]"],
    ["- a\n  1. b\n  > q\n  2. \n  3. c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)] ol:2[li[p()] li[p(c)]]]]", "- a\n  1. b\n  > q\n\n  2. &nbsp;\n  3. c"],
    ["- a\n  1. b\n  <aside>\n  x\n\n  </aside>\n  2. c", "ul[li[p(a) ol[li[p(b)]] cru(<aside>\nx) cru(</aside>) ol:2[li[p(c)]]]]", "- a\n  1. b\n  <aside>\n  x\n\n  </aside>\n\n  2. c"],
    ["- a\n  1. b\n  <!--\n  1. x\n  -->\n  2. c", "ul[li[p(a) ol[li[p(b)]] cru(<!--\n1. x\n-->) ol:2[li[p(c)]]]]"],
    ["- a\n  1. b\n  <br>\n  2. c", "ul[li[p(a) ol[li[p(b)]] cru(<br>) ol:2[li[p(c)]]]]", "- a\n  1. b\n  <br>\n\n  2. c"],
    // o texto da tarefa é um parágrafo só, como no Markdown: a linha com número ou letra é mais uma dele
    ["- [ ] a\n  1. b\n     ```\n     x\n     ```\n  c\n  2. d", "tarefas[tarefa[p(a) ol[li[p(b) code(x)]] p(c↵2. d)]]", "- [ ] a\n  1. b\n     ```\n     x\n     ```\n\n  c\n  2\\. d"],
    ["- [ ] a\n    1. b\n\n    c\n    2. d", "tarefas[tarefa[p(a) ol[li[p(b)]] p(c↵2. d)]]", "- [ ] a\n  1. b\n\n  c\n  2\\. d"],
    ["- [ ] t\n  1. a\n\n  Nasceu em\n  24. dezembro.", "tarefas[tarefa[p(t) ol[li[p(a)]] p(Nasceu em↵24. dezembro.)]]", "- [ ] t\n  1. a\n\n  Nasceu em\n  24\\. dezembro."],
    ["- [ ] t\n  1. a\n\n  $$\n  2. x\n  $$", "tarefas[tarefa[p(t) ol[li[p(a)]] p($$↵2. x↵$$)]]", "- [ ] t\n  1. a\n\n  $$\n  2\\. x\n  $$"],
    ["- [ ] a\n  1. b\n\n  c\n  2\\. d", "tarefas[tarefa[p(a) ol[li[p(b)]] p(c↵2. d)]]"],
    ["- [ ] a\n  1. b\n\n  c\n  J. Silva", "tarefas[tarefa[p(a) ol[li[p(b)]] p(c↵J. Silva)]]"],
    // a 4 espaços ou mais do conteúdo do item, o que fica no recuo da numerada seria código fora dela: continua nela
    ["- a\n      1. b\n      > q\n      2. c", "ul[li[p(a) ol[li[p(b) blockquote[p(q)]] li[p(c)]]]]", "- a\n  1. b\n     > q\n  2. c"],
    ["- a\n\t\t1. b\n\n\t\tc\n\t\t2. d", "ul[li[p(a) ol[li[p(b) p(c)] li[p(d)]]]]", "- a\n  1. b\n  \n     c\n  2. d"],
    ["- a\n      3. b\n  <aside>x</aside>", "ul[li[p(a) ol:3[li[p(b)]] cru(<aside>x</aside>)]]", "- a\n  3. b\n  <aside>x</aside>"],
    ["- a\n      1. b\n      > q\n  > r\n  2. c", "ul[li[p(a) ol[li[p(b) blockquote[p(q)]]] blockquote[p(r)] ol:2[li[p(c)]]]]", "- a\n  1. b\n     > q\n  > r\n\n  2. c"],
    [" 1. b\n\n c", "ol[li[p(b) p(c)]]", "1. b\n\n   c"],
    ["- a\n     1. b\n\n     c", "ul[li[p(a) ol[li[p(b)]] p(c)]]", "- a\n  1. b\n\n  c"],
    // e o texto só continua o da sublista: depois de um código, de um título ou de uma divisória, é outro
    ["1. a\n   1. b\n      ```\n      x\n      ```\n   c", "ol[li[p(a) ol[li[p(b) code(x)]] p(c)]]", "1. a\n   1. b\n      ```\n      x\n      ```\n\n   c"],
    ["- a\n  1. b\n     ## t\n  c", "ul[li[p(a) ol[li[p(b) heading[t]]] p(c)]]", "- a\n  1. b\n     ## t\n\n  c"],
    ["- [ ] a\n  1. b\n     ***\n  c", "tarefas[tarefa[p(a) ol[li[p(b) horizontalRule[]]] p(c)]]", "- [ ] a\n  1. b\n  \n     ---\n\n  c"],
    ["1. a\n   1. b\n   c", "ol[li[p(a) ol[li[p(b↵c)]]]]", "1. a\n   1. b\n     c"],
    // a numerada à esquerda da cerca fecha o código que ficou aberto
    [
      "1. a\n   1. b\n        ```\n        x\n      1. c\n   > q",
      "ol[li[p(a) ol[li[p(b) code(x) ol[li[p(c)]]]] blockquote[p(q)]]]",
      "1. a\n   1. b\n      ```\n      x\n      ```\n      1. c\n   > q",
    ],
    // no código colado sem recuo, a linha de HTML ou com `>` ainda é dele
    ["- a\n  1. b\n     ```\n  <b>\n  > x\n     ```", "ul[li[p(a) ol[li[p(b) code(<b>\n> x)]]]]", "- a\n  1. b\n     ```\n     <b>\n     > x\n     ```"],
    // a cerca com 4 espaços a mais não o fecha
    [
      "- a\n  1. b\n     ```\n     x\n         ```\n  c",
      "ul[li[p(a) ol[li[p(b) code(x\n    ```\nc)]]]]",
      "- a\n  1. b\n     ```\n     x\n         ```\n     c\n     ```",
    ],
    // a linha em branco com espaços não puxa a citação para a sublista
    ["- a\n  1. b\n  > q\n     \n- c", "ul[li[p(a) ol[li[p(b)]] blockquote[p(q)]] li[p(c)]]", "- a\n  1. b\n  > q\n- c"],
    // na página continuam no item, também quando ela abre bloco a bloco, por causa de uma lista crua
    ["- x<br>\n\ny\n\n  1. a\n > q", "cru(- x<br>) p(y) ol[li[p(a) blockquote[p(q)]]]", "- x<br>\n\ny\n\n1. a\n   > q"],
    ["1. a\n> q", "ol[li[p(a) blockquote[p(q)]]]", "1. a\n   > q"],
    ["1. a\n   ```\n   x\n   ```\nc", "ol[li[p(a) code(x) p(c)]]", "1. a\n   ```\n   x\n   ```\n\n   c"],
    // a tabulação ao lado de 3 espaços, uma coluna além deles, é o mesmo nível
    ["1. a\n   1. b\n\t2. c\n\t3. d\n2. e", "ol[li[p(a) ol[li[p(b)] li[p(c)] li[p(d)]]] li[p(e)]]", "1. a\n   1. b\n   2. c\n   3. d\n2. e"],
    ["1. a\n   1. b\n\n\tc", "ol[li[p(a) ol[li[p(b)]] p(c)]]", "1. a\n   1. b\n\n   c"],
    // a que passa mais, ou que vem depois dos 3 espaços, está dentro; e com espaços basta uma coluna
    ["1. a\n\t1. b\n     - c", "ol[li[p(a) ol[li[p(b) ul[li[p(c)]]]]]]", "1. a\n   1. b\n      - c"],
    ["1. a\n   1. b\n   \t- c", "ol[li[p(a) ol[li[p(b) ul[li[p(c)]]]]]]", "1. a\n   1. b\n      - c"],
    ["1. a\n   1. b\n\t\t2. c", "ol[li[p(a) ol[li[p(b) ol:2[li[p(c)]]]]]]", "1. a\n   1. b\n      2. c"],
  ];

  // O `---` e o `===` embaixo do texto de um item. O marked faz dele um título, e a linha sumia ao abrir.
  const SUBLINHADO: Caso[] = [
    ["- a\n  ---\n- b", "ul[li[p(a) horizontalRule[]] li[p(b)]]", "- a\n\n  ---\n- b"],
    ["- a\n  ===\n- b", "ul[li[p(a↵===)] li[p(b)]]", "- a\n  \\=\\=\\=\n- b"],
    ["- a\n  -\n- b", "ul[li[p(a↵-)] li[p(b)]]", "- a\n  \\-\n- b"],
    ["- a\n  b **c**\n  ---\n\n  d", "ul[li[p(a↵b **c**) horizontalRule[] p(d)]]", "- a\n  b **c**\n\n  ---\n\n  d"],
    ["- a\n  - b\n    ---\n- c", "ul[li[p(a) ul[li[p(b) horizontalRule[]]]] li[p(c)]]", "- a\n  - b\n  \n    ---\n- c"],
    ["1. a\n   ---\n2. b", "ol[li[p(a) horizontalRule[]] li[p(b)]]", "1. a\n\n   ---\n2. b"],
    // num item que começa na linha de baixo, é um título, como na página
    ["-\n  a\n  ---", "ul[li[p() heading[a]]]", "-\n  ## a"],
    // com HTML ou imagem no texto, a lista continua crua
    ["- a<br>\n  ---\n\n- b", "cru(- a<br>\n  ---\n\n- b)"],
    ["- a\n\n- ![x](https://x.y/a.png)\n  ---", "cru(- a\n\n- ![x](https://x.y/a.png)\n  ---)"],
    // com 4 espaços além do texto, ele é texto
    ["1. a\n       ---", "ol[li[p(a↵     ---)]]", "1. a\n       \\---"],
    ["1. a\n  ===\n2. b", "ol[li[p(a↵===)] li[p(b)]]", "1. a\n  \\=\\=\\=\n2. b"],
    ["- a\n  1. b\n     ---\n- c", "ul[li[p(a) ol[li[p(b) horizontalRule[]]]] li[p(c)]]", "- a\n  1. b\n  \n     ---\n- c"],
    ["- [ ] a\n  ---\n- [ ] b", "tarefas[tarefa[p(a) horizontalRule[]] tarefa[p(b)]]"],
    ["- [ ] a\n  ===\n- [ ] b", "tarefas[tarefa[p(a) p(===)] tarefa[p(b)]]", "- [ ] a\n\n  \\=\\=\\=\n- [ ] b"],
  ];

  const LINHAS_DO_TEXTO: Caso[] = [
    ["10. a\n    b", "ol:10[li[p(a↵b)]]", "10. a\n  b"],
    ["10. a\n  b", "ol:10[li[p(a↵b)]]"],
    ["iv. a\n      |---", "ol:4[li[p(a↵|---)]]", "iv. a\n  |\\---"],
    ["1. a\n   10. b\n         c", "ol[li[p(a) ol:10[li[p(b↵c)]]]]", "1. a\n   10. b\n     c"],
    // recuada demais, a citação continua texto
    ["10. a\n       ![[A]]", "ol:10[li[p(a↵![[A]])]]", "10. a\n  \\![[A]]"],
    ["10. a\n      ![[A]]", "ol:10[li[p(a) ![[A]]]]", "10. a\n    ![[A]]"],
    // com um algarismo, o espaço a mais sempre foi do texto, e volta igual
    ["1. a\n    b", "ol[li[p(a↵  b)]]"],
  ];

  // Uma inicial, um "a)" ou um "2024." que a pessoa escreveu. Num tópico, a letra na linha do marcador é texto.
  const PARECE_MARCADOR: Caso[] = [
    ["- J. Silva\n  - contador", "ul[li[p(J. Silva) ul[li[p(contador)]]]]"],
    ["- J. Silva\n\n  b\n- c", "ul[li[p(J. Silva) p(b)] li[p(c)]]"],
    ["- J. Silva\n  M. Souza\n  c\n  A. Lima\n  > d", "ul[li[p(J. Silva↵M. Souza↵c↵A. Lima) blockquote[p(d)]]]"],
    ["- J. Silva\n  1. a", "ul[li[p(J. Silva) ol[li[p(a)]]]]"],
    ["- J. Silva\n  - [ ] a\n    - b", "ul[li[p(J. Silva) tarefas[tarefa[p(a) ul[li[p(b)]]]]]]"],
    ["- J. Silva\n  1. a\n    - b", "ul[li[p(J. Silva) ol[li[p(a) ul[li[p(b)]]]]]]", "- J. Silva\n  1. a\n     - b"],
    ["- J. Silva\n\n  a. b", "ul[li[p(J. Silva) ol[li[p(b)]]]]"],
    // o que tem 4 espaços ou mais também continua esse texto, com os espaços dele
    ["- J. Silva\n  b\n      c\n       1. d\n      - e", "ul[li[p(J. Silva↵b↵    c↵     1. d↵    - e)]]"],
    ["- J. Silva\n      - [ ] b\n- c", "ul[li[p(J. Silva↵    - [ ] b)] li[p(c)]]", "- J. Silva\n      - \\[ \\] b\n- c"],
    ["- J. Silva\n      b\n  > c\n\n      d", "ul[li[p(J. Silva↵    b) blockquote[p(c)] code(d)]]", "- J. Silva\n      b\n  > c\n  ```\n  d\n  ```"],
    ["- a\n  a. b", "ul[li[p(a) ol[li[p(b)]]]]"],
    // o Markdown não tem número com mais de 9 algarismos: como a letra, continuaria o que está em cima
    ["- a\n  - b\n\n  1234567890. c", "ul[li[p(a) ul[li[p(b)]] ol:1234567890[li[p(c)]]]]"],
    ["- a\n  1234567890. b\n\n  ---", "ul[li[p(a) ol:1234567890[li[p(b)]] horizontalRule[]]]"],
    ["- [ ] J. Silva\n  - contador", "tarefas[tarefa[p(J. Silva) ul[li[p(contador)]]]]"],
    ["1. J. Silva\n   - contador", "ol[li[p(J. Silva) ul[li[p(contador)]]]]"],
    ["- 2024\\. ano\n  - b", "ul[li[p(2024. ano) ul[li[p(b)]]]]"],
    // na tarefa da página, a segunda linha de um parágrafo nunca começa uma lista
    ["- [ ] a\n\n  b\n  J. Silva", "tarefas[tarefa[p(a) p(b↵J. Silva)]]"],
    // no destaque, o que vem logo embaixo do título continua a linha dele: não precisa de barra
    ["> [!nota] T\n> J. Silva", "destaque[p(J. Silva)]"],
    ["> [!nota] T\n> J. Silva\n>\n> M\\. Souza", "destaque[p(J. Silva) p(M. Souza)]"],
    // com número, escrito à mão e com blocos, é uma lista dentro do tópico, como no Markdown
    ["- 1. a\n  - b", "ul[li[p() ol[li[p(a)]] ul[li[p(b)]]]]", "-\n  1. a\n  - b"],
    ["- 1. a\n     ```\n     x\n     ```", "ul[li[p() ol[li[p(a) code(x)]]]]", "-\n  1. a\n     ```\n     x\n     ```"],
    ["1. x\n   - 1. a\n        - b", "ol[li[p(x) ul[li[p() ol[li[p(a) ul[li[p(b)]]]]]]]]", "1. x\n   - &nbsp;\n     1. a\n        - b"],
    ["- 1. a\n  2. b", "ul[li[p(1. a↵2. b)]]", "- 1\\. a\n  2\\. b"],
    // a letra fora de ordem começa outra lista: numa só, gravar trocaria a letra
    ["J. Silva\nM. Souza", "ol:10[li[p(Silva)]] ol:1000[li[p(Souza)]]", "J. Silva\n\nM. Souza"],
    ["1. a\n\nJ. Silva", "ol[li[p(a)]] ol:10[li[p(Silva)]]"],
    ["1. a\n   J. Silva\n   M. Souza", "ol[li[p(a) ol:10[li[p(Silva)]] ol:1000[li[p(Souza)]]]]", "1. a\n   J. Silva\n\n   M. Souza"],
    ["- a\n  1. b\n\n  a. c", "ul[li[p(a) ol[li[p(b)]] ol[li[p(c)]]]]"],
    ["a. x\n1. y", "ol[li[p(x)]] ol[li[p(y)]]", "a. x\n\n1. y"],
    ["h. x\ni. y\nj. z", "ol:8[li[p(x)] li[p(y)] li[p(z)]]"],
    ["1. x\n1. y\n7. z", "ol[li[p(x)] li[p(y)] li[p(z)]]", "1. x\n2. y\n3. z"],
  ];

  const IMAGEM_NO_ITEM: Caso[] = [
    ["- a\n  ![x](https://x.y/a.png)\n- b", "ul[li[p(a) image[]] li[p(b)]]"],
    ["1. a\n   ![x](https://x.y/a.png)\n2. b", "ol[li[p(a) image[]] li[p(b)]]"],
    ["- [ ] a\n  ![x](https://x.y/a.png)", "tarefas[tarefa[p(a) image[]]]"],
    ["- a\n  b\n  ![x](https://x.y/a.png)\n  c", "ul[li[p(a↵b) image[] p(c)]]", "- a\n  b\n  ![x](https://x.y/a.png)\n\n  c"],
    ["a\n\n- [ ] b\n  ![x](https://x.y/a.png)", "p(a) tarefas[tarefa[p(b) image[]]]"],
    // o texto cru não perde a linha de baixo da imagem, nem a leva para dentro dele
    ["- a\n\n- b\n  ![x](https://x.y/a.png)\n  c[^1]", "ul[li[p(a)] li[p() cru(b\n![x](https://x.y/a.png)\nc[^1])]]", "- a\n- \n  b\n  ![x](https://x.y/a.png)\n  c[^1]"],
    ["- a\n\n  b[^1]\n\n  ![x](https://x.y/a.png)", "ul[li[p(a) cru(b[^1]) image[]]]"],
    // na linha do marcador, continua crua
    ["- ![x](https://x.y/a.png)\n  a\n\n- b", "cru(- ![x](https://x.y/a.png)\n  a\n\n- b)"],
    // sozinha nela, numa lista com linhas em branco, é o bloco de um item sem texto
    ["- a\n\n- ![x](https://x.y/a.png)", "ul[li[p(a)] li[p() image[]]]", "- a\n- \n  ![x](https://x.y/a.png)"],
    ["- ![x](https://x.y/a.png)\n- b", "cru(- ![x](https://x.y/a.png)\n- b)"],
    // com o recuo de 4 espaços do Notion, os espaços que sobram na frente dela não são texto
    ["- Ideia\n    \n    ![image.png](a/image.png)\n    \n- Outra", "ul[li[p(Ideia) image[]] li[p(Outra)]]", "- Ideia\n  ![image.png](a/image.png)\n- Outra"],
    ["- [ ]  Tarefa\n    \n    ![image.png](a/image.png)", "tarefas[tarefa[p(Tarefa) image[]]]", "- [ ] Tarefa\n  ![image.png](a/image.png)"],
    ["- Ideia\n    - um\n        \n        ![image.png](a/image.png)\n        \n    - dois", "ul[li[p(Ideia) ul[li[p(um) image[]] li[p(dois)]]]]", "- Ideia\n  - um\n    ![image.png](a/image.png)\n  - dois"],
    ["- Ideia\n    1. um\n    2. dois\n    \n    Texto\n    \n    ![image.png](a/image.png)", "ul[li[p(Ideia) ol[li[p(um)] li[p(dois)]] p(Texto) image[]]]", "- Ideia\n  1. um\n  2. dois\n\n  Texto\n  ![image.png](a/image.png)"],
  ];

  const ITEM_SEM_TEXTO: Caso[] = [
    ["-\n- b", "ul[li[p()] li[p(b)]]"],
    ["-\n  > a\n- b", "ul[li[p() blockquote[p(a)]] li[p(b)]]"],
    ["1. \n   > a", "ol[li[p() blockquote[p(a)]]]"],
    ["- &nbsp;\n\n  b\n- c", "ul[li[p() p(b)] li[p(c)]]"],
    ["-\n    a\n\n  > b", "ul[li[p(a) blockquote[p(b)]]]", "- a\n  > b"],
    // como o editor gravava até aqui, com o espaço depois do marcador
    ["- ", "ul[li[p()]]", "-"],
    ["- \n- z", "ul[li[p()] li[p(z)]]", "-\n- z"],
    ["- \n  > a", "ul[li[p() blockquote[p(a)]]]", "-\n  > a"],
    ["- a\n\n- b[^1]", "ul[li[p(a)] li[p() cru(b[^1])]]", "- a\n- \n  b[^1]"],
    // o "1." na linha do marcador é texto do item, como sempre foi
    ["- 1. a\n- b", "ul[li[p(1. a)] li[p(b)]]", "- 1\\. a\n- b"],
    // a numerada com isso na linha do marcador sempre abriu crua, e volta igual
    ["1. a[^1]\n\n   b\n2. c", "cru(1. a[^1]\n\n   b\n2. c)"],
    ["1. ![x](https://x.y/a.png)\n2. b", "cru(1. ![x](https://x.y/a.png)\n2. b)"],
    // o marked lê como tópico a tarefa vazia sem espaço no fim: melhor crua que sem a caixa
    ["- [ ]\n\n- [ ] p", "cru(- [ ]\n\n- [ ] p)"],
    // com um título na linha do marcador
    ["- # a\n  b\n  ![[C]]", "ul[li[p(a) p(b) ![[C]]]]", "- a\n\n  b\n  ![[C]]"],
    // o marked tira o espaço do fim da lista, e a última caixa vazia deixava de ser tarefa
    ["- a\n  - [ ] b\n  - [ ] ", "ul[li[p(a) tarefas[tarefa[p(b)] tarefa[p()]]]]"],
    ["- a\n  - [ ] b\n    - [x] ", "ul[li[p(a) tarefas[tarefa[p(b) tarefas[tarefa[p()]]]]]]"],
    ["1. a\n   - [ ] b\n   - [ ] ", "ol[li[p(a) tarefas[tarefa[p(b)] tarefa[p()]]]]"],
    ["- a\n\n- [ ] ", "ul[li[p(a)]] tarefas[tarefa[p()]]"],
    ["- a\n\n- [ ] b\n  - [ ] ", "ul[li[p(a)]] tarefas[tarefa[p(b) tarefas[tarefa[p()]]]]"],
    ["> - \n> - a\n>\n> - [ ] ", "blockquote[ul[li[p()] li[p(a)]] tarefas[tarefa[p()]]]", "> -\n> - a\n>\n> - [ ] "],
    // o que só parece uma caixa, no texto ou no HTML, não muda
    ["- [ ] a - [ ]", "tarefas[tarefa[p(a - [ ])]]", "- [ ] a - \\[ \\]"],
    ["- [ ] a\n  <aside>\n  - [ ]", "tarefas[tarefa[p(a) cru(<aside>\n- [ ])]]"],
    // a que já foi gravada como texto continua texto
    ["- a\n- \\[ \\]", "ul[li[p(a)] li[p([ ])]]"],
  ];

  const PARAGRAFOS_VAZIOS: Caso[] = [
    ["- a\n\n  \n- b", "ul[li[p(a) p()] li[p(b)]]"],
    ["- a\n\n  \n\n- [ ] b", "ul[li[p(a) p()]] tarefas[tarefa[p(b)]]"],
    ["- a\n\n  \n\n  &nbsp;\n  > b", "ul[li[p(a) p() p() blockquote[p(b)]]]"],
    ["- a\n  - b\n\n  \n\n  &nbsp;\n\n  &nbsp;\n  ## c", "ul[li[p(a) ul[li[p(b)]] p() p() p() heading[c]]]"],
    ["- a\n  - [ ] b\n\n  &nbsp;\n\n  c", "ul[li[p(a) tarefas[tarefa[p(b)]] p() p(c)]]"],
    ["- a\n  - [ ] b\n\n  \n- c", "ul[li[p(a) tarefas[tarefa[p(b)]] p()] li[p(c)]]"],
    ["- a\n  - b\n  - [ ] c\n\n  \n\n  d", "ul[li[p(a) ul[li[p(b)]] tarefas[tarefa[p(c)]] p() p(d)]]"],
    ["- ![[A]]\n\n  &nbsp;\n\n  b", "ul[li[p(![[A]]) p() p(b)]]"],
    ["- ![[A]]\n  > b\n\n  \n\n  c", "ul[li[p(![[A]]) blockquote[p(b)] p() p(c)]]"],
    ["- [ ] \n\n  &nbsp;\n  > a", "tarefas[tarefa[p() p() blockquote[p(a)]]]"],
    ["- [ ] a\n\n  &nbsp;\n\n  &nbsp;\n  > b", "tarefas[tarefa[p(a) p() p() blockquote[p(b)]]]"],
    ["1. a\n\n   &nbsp;\n\n   &nbsp;\n\n   b", "ol[li[p(a) p() p() p(b)]]"],
  ];

  it("um parágrafo vazio sozinho em cima de outro tipo de bloco sai na primeira gravação", () => {
    expect(paraMarkdown(deMarkdown("- a\n\n  &nbsp;\n  > b"))).toBe("- a\n  > b");
    expect(paraMarkdown(deMarkdown("- [ ] a\n\n  &nbsp;\n  > b"))).toBe("- [ ] a\n  > b");
    expect(paraMarkdown(deMarkdown("1. a\n\n   &nbsp;\n   > b"))).toBe("1. a\n   > b");
  });

  const X = "https://x.y/";
  const ENDERECOS: Caso[] = [
    // a definição repetida fica no lugar dela, e o link vai para a primeira
    [
      "a [1]\n\n[1]: https://a.b\n\nb [1]\n\n[1]: https://c.d\n\nc",
      "p(a 1) cru([1]: https://a.b) p(b 1) cru([1]: https://c.d) p(c)",
      "a [1](https://a.b)\n\n[1]: https://a.b\n\nb [1](https://a.b)\n\n[1]: https://c.d\n\nc",
    ],
    ["[Um  a]: https://a.b\n\n[um A]: https://c.d", "cru([Um  a]: https://a.b) cru([um A]: https://c.d)"],
    // colada num texto, continua sendo uma linha dele
    ["[1]: https://a.b\n\n- a\n  [1]: c", "cru([1]: https://a.b) ul[li[p(a↵1: c)]]", "[1]: https://a.b\n\n- a\n  [1](https://a.b): c"],
    ...["- ", "1. ", "- [ ] "].map((marcador): Caso => {
      const recuo = marcador === "1. " ? "   " : "  ";
      const lista = { "- ": "ul[li", "1. ": "ol[li", "- [ ] ": "tarefas[tarefa" }[marcador];
      return [
        `[1]: https://a.b\n\n${marcador}a\n${recuo}![x](${X}a.png)\n\n${recuo}[1]: https://c.d`,
        `cru([1]: https://a.b) ${lista}[p(a) image[] cru([1]: https://c.d)]]`,
      ];
    }),
    // o endereço com espaço, ou com um parêntese ou uma barra que mudariam a leitura, vai entre < >
    [`![x](<${X}a b.png>)`, "image[]"],
    [`[t](<${X}a b> "l")`, "p(t)"],
    [`- a\n  ![x](<${X}a b.png>)\n- b`, "ul[li[p(a) image[]] li[p(b)]]"],
    [`1. a\n   ![x](<${X}a b.png>)`, "ol[li[p(a) image[]]]"],
    [`- [ ] a\n  ![x](<${X}a b.png>)`, "tarefas[tarefa[p(a) image[]]]"],
    [`[t][k]\n\n[k]: <${X}a b>`, `p(t) cru([k]: <${X}a b>)`, `[t](<${X}a b>)\n\n[k]: <${X}a b>`],
    [`[t](<${X}a)b>)`, "p(t)"],
    [`[t](<${X}\\<a\\> b\\\\>)`, "p(t)"],
    [`[t](<${X}a\\\\_b>)`, "p(t)"],
    // os outros continuam como estão
    [`[t](${X}a_(b)) [u](${X}a<b>c) [v]()`, "p(t u v)"],
    // o link sem texto não cabe no editor: o bloco fica cru
    [`a [](${X}a) b`, `cru(a [](${X}a) b)`],
    [`# [](${X}a)`, `cru(# [](${X}a))`],
    [`- a\n  ![x](${X}a.png)\n\n  [](${X}a)`, `ul[li[p(a) image[] cru([](${X}a))]]`],
    // o colchete sozinho na legenda da imagem fecharia a legenda antes da hora
    [`![a \\] b](${X}a.png)`, "image[]"],
    [`![a [b]](${X}a.png)`, "image[]"],
  ];

  it.each(CODIGO_RECUADO)("o código recuado não some: %j", confereCaso);
  it.each(NUMERADA_RECUADA)("a numerada recuada mantém todos os itens: %j", confereCaso);
  it.each(TEXTO_NO_ITEM_NUMERADO)("o texto do item numerado mantém as linhas, a marca e o link: %j", confereCaso);
  it.each(EMBAIXO_DO_ITEM_NUMERADO)("o que fica embaixo do item numerado não anda: %j", confereCaso);
  it.each(CHECKLIST_NO_ITEM_NUMERADO)("o checklist fica no nível dele: %j", confereCaso);
  it.each(BLOCOS_SEGUIDOS)("dois blocos seguidos não se misturam: %j", confereCaso);
  it.each(NO_ITEM_CERTO)("cada linha fica no item dela: %j", confereCaso);
  it.each(SUBLINHADO)("a linha que sublinha o texto do item não some: %j", confereCaso);
  it.each(LINHAS_DO_TEXTO)("as linhas do texto do item não andam a cada gravação: %j", confereCaso);
  it.each(PARECE_MARCADOR)("o texto que parece marcador continua texto: %j", confereCaso);
  it.each(IMAGEM_NO_ITEM)("a imagem embaixo do texto do item é um bloco: %j", confereCaso);
  it.each(ITEM_SEM_TEXTO)("o item sem texto continua item: %j", confereCaso);
  it.each(PARAGRAFOS_VAZIOS)("os parágrafos vazios seguidos não somem aos poucos: %j", confereCaso);
  it.each(ENDERECOS)("o endereço do link e da imagem não se perde: %j", confereCaso);

  it("o Markdown cru não ganha linhas em branco a cada gravação", () => {
    confereCaso("a\n\n- [ ] b[^1]\n- [ ] c", "p(a) cru(- [ ] b[^1]\n- [ ] c)");
  });

  it("a quebra de linha do título vira um espaço", () => {
    expect(paraMarkdown(deMarkdown("a\nb\n===\n\nc"))).toBe("# a b\n\nc");
    const titulo = { type: "heading", attrs: { level: 2 }, content: [umTexto("a"), { type: "hardBreak" }, umTexto("b")] };
    expect(paraMarkdown(umDoc(titulo))).toBe("## a b");
  });

  it("o que não é tabela continua sendo texto do item", () => {
    confereCaso("1. x\n   a | b\n   - c", "ol[li[p(x↵ a | b) ul[li[p(c)]]]]");
    confereCaso("1. x\n  | a |\n  |\\---|", "ol[li[p(x↵| a |↵|---|)]]");
  });

  it("nada disso muda nas letras e nos romanos, nem no aninhado com 2 espaços", () => {
    confereCaso("a. x\nb. y", "ol[li[p(x)] li[p(y)]]");
    expect(nos(deMarkdown("iv. x\nv. y"), "orderedList")[0].attrs).toEqual({ start: 4, type: "i" });
    confereCaso("1. a\n  1. b\n    - c", "ol[li[p(a) ol[li[p(b) ul[li[p(c)]]]]]]", "1. a\n   1. b\n      - c");
    confereCaso("1. a\nb\n\nc", "ol[li[p(a↵b)]] p(c)", "1. a\n  b\n\nc");
    confereCaso("1. Fui\n   Dr. Fulano", "ol[li[p(Fui↵ Dr. Fulano)]]");
    expect(esboco(deMarkdown("1. a\n   - - -"))).toBe("ol[li[p(a) horizontalRule[]]]");
    expect(esboco(deMarkdown("1. a\n   ***\n- b"))).toBe("ol[li[p(a) horizontalRule[]]] ul[li[p(b)]]");
  });

  it("a citação recuada demais continua sendo texto do item", () => {
    confereCaso("1. a\n      ![[A]]", "ol[li[p(a↵    ![[A]])]]");
    confereCaso("1. a\n     ![[A]]", "ol[li[p(a) ![[A]]]]", "1. a\n   ![[A]]");
  });

  // Um bloco colado na margem ainda é do item, e o que vem embaixo dele, no recuo certo, abre como se ele
  // também estivesse no lugar.
  const NA_MARGEM: [nome: string, linhas: string[], abre: string][] = [
    ["citação", ["![[A]]"], "![[A]]"],
    [">", ["> q"], "blockquote[p(q)]"],
    ["tabela", ["| h |", "|---|", "| 1 |"], "cru(| h |\n|---|\n| 1 |)"],
  ];
  const DEPOIS: [nome: string, linhas: string[], abre: string][] = [
    ["texto", ["t **x** [[L]]", "u"], "p(t **x** [[L]]↵u)"],
    ["tópico com link", ["- b [[L]]", "  - c", "- d"], "ul[li[p(b [[L]]) ul[li[p(c)]]] li[p(d)]]"],
    ["tarefa", ["- [ ] b [[L]]", "- [x] c"], "tarefas[tarefa[p(b [[L]])] tarefa[p(c)]]"],
    ["código", ["```", "x", "  y", "```"], "code(x\n  y)"],
    ["tabela", ["| k |", "|---|", "| 2 |"], "cru(| k |\n|---|\n| 2 |)"],
  ];
  const comRecuo = (linhas: string[], recuo: string) => linhas.map((linha) => recuo + linha);
  const SEM_RECUO = NA_MARGEM.flatMap(([cima, linhasDeCima, abreEmCima]) =>
    DEPOIS.map(([baixo, linhas, abre]) => ({ cima, baixo, linhasDeCima, linhas, abre: `ol[li[p(a) ${abreEmCima} ${abre}]]` })),
  );

  it.each(SEM_RECUO)("$cima sem recuo embaixo do item não muda o que vem depois: $baixo", ({ cima, baixo, linhasDeCima, linhas, abre }) => {
    // A gravação põe tudo no recuo do item, com uma linha em branco antes do texto e entre a citação e a tabela.
    const separa = baixo === "texto" || (baixo === "tabela" && cima === "citação") ? [""] : [];
    for (const [item, recuos] of [["1. a", ["   ", "    ", "\t"]], ["10. a", ["    ", "\t"]]] as const)
      for (const margem of ["", " ", "  "])
        for (const recuo of recuos)
          // Colado, só a citação: a linha de baixo continuaria o `>` e a tabela.
          for (const meio of cima === "citação" ? [[], [""]] : [[""]])
            // Dentro de um tópico, a leitura do texto de baixo é outra: ele chega sem parágrafo em volta.
            for (const noTopico of [false, true]) {
              const nota = (doItem: string[]) => (noTopico ? ["- z", ...comRecuo(doItem, "  ")] : doItem).join("\n");
              const lista = item === "1. a" ? abre : abre.replace("ol", "ol:10");
              const md = nota([item, ...comRecuo(linhasDeCima, margem), ...meio, ...comRecuo(linhas, recuo)]);
              const doc = deMarkdown(md);
              expect([md, esboco(doc)]).toEqual([md, noTopico ? `ul[li[p(z) ${lista}]]` : lista]);
              expect([md, marcasEscritas(doc)]).toEqual([md, []]);
              // A gravação cola a tabela no `>` ou na tabela de cima, e as duas se juntam ao reabrir (já era assim).
              if (baixo === "tabela" && cima !== "citação") continue;
              const gravado = paraMarkdown(doc);
              const certo = " ".repeat(item.length - 1);
              expect([md, gravado]).toEqual([md, nota([item, ...comRecuo(linhasDeCima, certo), ...separa, ...comRecuo(linhas, certo)])]);
              expect(deMarkdown(gravado)).toEqual(doc);
              expect(paraMarkdown(deMarkdown(gravado))).toBe(gravado);
            }
  });

  it("o bloco sem recuo dentro de destaque e de tópico, e mais de um seguido", () => {
    expect(esboco(deMarkdown("> [!nota] T\n> 1. a\n> ![[A]]\n>    b **x**"))).toBe("destaque[ol[li[p(a) ![[A]] p(b **x**)]]]");
    expect(esboco(deMarkdown("- a\n  1. b\n  ![[A]]\n     c **x**"))).toBe("ul[li[p(a) ol[li[p(b) ![[A]] p(c **x**)]]]]");
    expect(esboco(deMarkdown("1. a\n![[A]]\n > q\n\n  ![[B]]\n\t- b\n\t\t- c"))).toBe("ol[li[p(a) ![[A]] blockquote[p(q)] ![[B]] ul[li[p(b) ul[li[p(c)]]]]]]");
    // o tópico de cima, escrito com 2 espaços, continua sendo dono do que está dentro dele
    expect(esboco(deMarkdown("1. a\n![[A]]\n  - b\n    - c\n  - d"))).toBe("ol[li[p(a) ![[A]] ul[li[p(b) ul[li[p(c)]]] li[p(d)]]]]");
    // 4 espaços além do conteúdo do item ainda são código
    expect(esboco(deMarkdown("1. a\n![[A]]\n\n       x"))).toBe("ol[li[p(a) ![[A]] code(x)]]");
  });

  it("um bloco antes do lugar não baixa a medida de quem escreve com 4 espaços", () => {
    const certo = "1. a\n   ![[A]]\n   ![[B]]\n\n   t **x**";
    for (const margem of ["", " ", "  "])
      confereCaso(`1. a\n    ![[A]]\n${margem}![[B]]\n\n    t **x**`, "ol[li[p(a) ![[A]] ![[B]] p(t **x**)]]", certo);
    confereCaso(`10. a\n     ![[A]]\n   ![[B]]\n\n     t **x**`, "ol:10[li[p(a) ![[A]] ![[B]] p(t **x**)]]", "10. a\n    ![[A]]\n    ![[B]]\n\n    t **x**");
    // No lugar certo, o bloco do meio diz a medida, e o espaço a mais é do texto.
    confereCaso("1. a\n    ![[A]]\n   ![[B]]\n\n    t", "ol[li[p(a) ![[A]] ![[B]] p( t)]]", "1. a\n   ![[A]]\n   ![[B]]\n\n    t");
  });

  it("a linha colada na citação e a tabulação num item com espaços não ganham espaço nem viram código", () => {
    const abre = "ol[li[p(a) ![[A]] p(b **x**↵c)]]";
    for (const recuo of ["   ", "    ", "\t"]) {
      expect(esboco(deMarkdown(`1. a\n   ![[A]]\n${recuo}b **x**\n   c`))).toBe(abre);
      expect(esboco(deMarkdown(`1. a\n  ![[A]]\n${recuo}b **x**\n${recuo}c`))).toBe(abre);
    }
    expect(esboco(deMarkdown("1. a\n   ![[A]]\n\n\tb **x**\n\tc"))).toBe(abre);
    expect(esboco(deMarkdown("1. a\n   ![[A]]\n       b"))).toBe("ol[li[p(a) ![[A]] p(b)]]");
    expect(esboco(deMarkdown("1. a\n  ![[A]]\n      - b\n      - c"))).toBe("ol[li[p(a) ![[A]] ul[li[p(b)] li[p(c)]]]]");
    expect(esboco(deMarkdown("1. a\n   ![[A]]\n     ```\n     b\n       c\n     ```"))).toBe("ol[li[p(a) ![[A]] code(b\n  c)]]");
    // depois de uma linha em branco, os espaços a mais são do texto, e 4 fazem código
    expect(esboco(deMarkdown("1. a\n   ![[A]]\n\n    b"))).toBe("ol[li[p(a) ![[A]] p( b)]]");
    expect(esboco(deMarkdown("1. a\n\n  b\n\n      c"))).toBe("ol[li[p(a) p(b) code(c)]]");
  });

  it("tabela e citação no mesmo item", () => {
    confereCaso("1. x\n   ![[A]]\n\n   | a |\n   |---|\n2. y", "ol[li[p(x) ![[A]] cru(| a |\n|---|)] li[p(y)]]");
    confereCaso("1. x\n   ![[A]]\n   | a |\n   |---|", "ol[li[p(x) ![[A]] cru(| a |\n|---|)]]", "1. x\n   ![[A]]\n\n   | a |\n   |---|");
    confereCaso("1. x\n   | a |\n   |---|\n\n   ![[A]]", "ol[li[p(x) cru(| a |\n|---|) ![[A]]]]");
  });

  it("no código do item, a cerca com 4 espaços ou mais além dele é conteúdo", () => {
    confereCaso("1. x\n   ```\n   a\n       ```\n    - b\n   ```", "ol[li[p(x) code(a\n    ```\n - b)]]");
    confereCaso("7. x\n   ```\n   \t```\n   \t> a\n       > b\n   ```", "ol:7[li[p(x) code(\t```\n\t> a\n    > b)]]");
    confereCaso("1. x\n   ```\n   a\n     ```\n   - b", "ol[li[p(x) code(a) ul[li[p(b)]]]]", "1. x\n   ```\n   a\n   ```\n   - b");
    confereCaso("1. x\n   - y\n     - z\n       ```\n       a\n       ```\n   - w", "ol[li[p(x) ul[li[p(y) ul[li[p(z) code(a)]]] li[p(w)]]]]");
  });

  it("uma nota já estragada abre como está, e para de piorar", () => {
    confereCaso("1. x\n   ```\n       a\n   ```", "ol[li[p(x) code(    a)]]");
    confereCaso("- a\n  1. b\n  \n     \\*\\*x\\*\\*", "ul[li[p(a) ol[li[p(b) p(**x**)]]]]");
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
