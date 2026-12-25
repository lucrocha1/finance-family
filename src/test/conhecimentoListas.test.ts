import { describe, expect, it } from "vitest";
import { getSchema, type JSONContent } from "@tiptap/core";
import { Lexer, type Tokens } from "marked";
import { extensoesDoTexto } from "@/modules/conhecimento/editor/extensoes";
import { deMarkdown, paraMarkdown } from "@/modules/conhecimento/editor/markdown";

// O que fica dentro de um item de lista (tópico, numerada, tarefa) volta igual ao gravar e abrir de novo.

const texto = (t: string): JSONContent => ({ type: "text", text: t });
const p = (t?: string): JSONContent => ({ type: "paragraph", ...(t ? { content: [texto(t)] } : {}) });
const li = (...content: JSONContent[]): JSONContent => ({ type: "listItem", content });
const tarefa = (...content: JSONContent[]): JSONContent => ({ type: "taskItem", content });
const topicos = (...content: JSONContent[]): JSONContent => ({ type: "bulletList", content });
const numerada = (start: number, ...content: JSONContent[]): JSONContent => ({ type: "orderedList", attrs: { start }, content });
const tarefas = (...content: JSONContent[]): JSONContent => ({ type: "taskList", content });
const cru = (md: string): JSONContent => ({ type: "markdownCru", attrs: { md } });

const BLOCOS: Record<string, JSONContent> = {
  texto: p("pa"),
  duasLinhas: { type: "paragraph", content: [texto("pb"), { type: "hardBreak" }, texto("pc")] },
  divisoria: { type: "horizontalRule" },
  imagem: { type: "image", attrs: { src: "https://x.y/a.png", alt: "x" } },
  codigo: { type: "codeBlock", content: [texto("cod\n  cod2\n1. cod3\n- cod4\n\ncod5")] },
  citacao: { type: "blockquote", content: [p("qa")] },
  destaque: { type: "destaque", attrs: { tipo: "nota", titulo: "T" }, content: [p("da")] },
  tabela: cru("| k |\n|---|\n| 1 |"),
  html: cru("<aside>\noi\n</aside>"),
  frase: { type: "fraseCitada", attrs: { titulo: "A" } },
  topicos: topicos(li(p("ua")), li(p("ub"))),
  numerada: numerada(1, li(p("na")), li(p("nb"))),
  numerada2: numerada(2, li(p("oa")), li(p("ob"))),
  tarefas: tarefas(tarefa(p("ta")), tarefa(p("tb"))),
  titulo: { type: "heading", attrs: { level: 2 }, content: [texto("ha")] },
};

/** Onde os blocos ficam, embaixo do texto "x" (ou de texto nenhum) e com um irmão "z" depois. */
const RECIPIENTES: Record<string, (blocos: JSONContent[]) => JSONContent[]> = {
  pagina: (b) => b,
  citacao: (b) => [{ type: "blockquote", content: b }],
  destaque: (b) => [{ type: "destaque", attrs: { tipo: "nota", titulo: "T" }, content: b }],
  topico: (b) => [topicos(li(p("x"), ...b), li(p("z")))],
  topicoVazio: (b) => [topicos(li(p(), ...b), li(p("z")))],
  topicoEmTopico: (b) => [topicos(li(p("w"), topicos(li(p("x"), ...b))), li(p("z")))],
  tarefa: (b) => [tarefas(tarefa(p("x"), ...b), tarefa(p("z")))],
  tarefaVazia: (b) => [tarefas(tarefa(p(), ...b), tarefa(p("z")))],
  tarefaEmTopico: (b) => [topicos(li(p("w"), tarefas(tarefa(p("x"), ...b))), li(p("z")))],
  numerada: (b) => [numerada(1, li(p("x"), ...b), li(p("z")))],
  numerada10: (b) => [numerada(10, li(p("x"), ...b), li(p("z")))],
  numeradaVazia: (b) => [numerada(1, li(p(), ...b), li(p("z")))],
  numeradaEmTopico: (b) => [topicos(li(p("w"), numerada(1, li(p("x"), ...b))), li(p("z")))],
  numeradaEmNumerada: (b) => [numerada(1, li(p("w"), numerada(1, li(p("x"), ...b))), li(p("z")))],
  topicoEmNumerada: (b) => [numerada(1, li(p("w"), topicos(li(p("x"), ...b))), li(p("z")))],
  tarefaEmNumerada: (b) => [numerada(1, li(p("w"), tarefas(tarefa(p("x"), ...b))), li(p("z")))],
};

// Listas vizinhas do mesmo tipo viram uma só: o Markdown não as separa.
const LISTAS: Record<string, string> = { topicos: "ul", numerada: "ol", numerada2: "ol", tarefas: "tl" };
const seJuntam = (a: string, b: string) => LISTAS[a] !== undefined && LISTAS[a] === LISTAS[b];
const NOMES = Object.keys(BLOCOS);
const PARES = NOMES.flatMap((a) => NOMES.filter((b) => !seJuntam(a, b)).map((b) => [a, b]));

type Combinacao = string[];

const esquema = getSchema(extensoesDoTexto());
/** O documento como o editor o guarda, com os atributos padrão. */
const documento = (recipiente: string, nomes: Combinacao) =>
  esquema.nodeFromJSON({ type: "doc", content: RECIPIENTES[recipiente](nomes.map((nome) => BLOCOS[nome])) }).toJSON() as JSONContent;

function voltaIgual(doc: JSONContent): boolean {
  const md = paraMarkdown(doc);
  const aberto = deMarkdown(md);
  return JSON.stringify(aberto) === JSON.stringify(doc) && paraMarkdown(aberto) === md;
}

const porNome = (combinacoes: Combinacao[]) => combinacoes.map((nomes) => nomes.join("+") || "(nada)");

describe("o que fica dentro de um item de lista volta igual", () => {
  it.each(Object.keys(RECIPIENTES))("com um ou dois blocos: %s", (recipiente) => {
    const semItem = ["pagina", "citacao", "destaque"].includes(recipiente); // sem nada dentro, não há o que gravar
    const combinacoes = [...(semItem ? [] : [[]]), ...NOMES.map((nome) => [nome]), ...PARES];
    const falhas = combinacoes.filter((nomes) => !voltaIgual(documento(recipiente, nomes)));
    expect(porNome(falhas)).toEqual([]);
  });

  // A linha em branco que separa dois blocos. As de dentro do código e dos textos levam o recuo do item.
  const SEPARACAO = /\n\n/;
  const EM_LISTA = ["topico", "tarefa", "numerada"];
  const separados = (recipiente: string) =>
    PARES.map((nomes) => ({ nomes, md: paraMarkdown(documento(recipiente, nomes)) })).filter(({ md }) => SEPARACAO.test(md));

  /** Os blocos do primeiro item para quem lê o Markdown fora do Flow. Dois textos seguidos, ou duas listas, são um. */
  const semRepetir = (tipos: string[]) => tipos.filter((tipo, i) => tipo !== tipos[i - 1]).join(" ");
  function foraDoFlow(md: string): string {
    const [item] = (Lexer.lex(md)[0] as Tokens.List).items;
    const tipos = item.tokens.map((t) => (t.type === "text" || t.type === "paragraph" ? "texto" : t.type));
    return semRepetir(tipos.filter((tipo) => tipo !== "space" && tipo !== "checkbox"));
  }

  it.each(EM_LISTA)("a linha em branco vai só onde colar muda o sentido: %s", (recipiente) => {
    // Antes de um texto e perto da frase ela sempre foi gravada, e nas notas que já existem ela fica.
    const sempre = ["texto", "duasLinhas", "frase"];
    const aToa = separados(recipiente).filter(({ nomes, md }) => {
      const colado = md.replace(SEPARACAO, "\n");
      const igual = JSON.stringify(deMarkdown(colado)) === JSON.stringify(deMarkdown(md)) && foraDoFlow(colado) === foraDoFlow(md);
      return igual && !nomes.some((nome) => sempre.includes(nome));
    });
    expect(porNome(aToa.map(({ nomes }) => nomes))).toEqual([]);
  });

  // Emendas que já eram gravadas coladas, e no Flow voltam iguais: não mudam nas notas que existem.
  const JA_ERA_ASSIM: Record<string, string[]> = {
    topico: [],
    tarefa: ["divisoria+texto", "divisoria+duasLinhas"], // o `---` embaixo do texto da tarefa
    numerada: ["html+numerada", "html+numerada2"],
  };

  it.each(EM_LISTA)("quem lê o Markdown fora do Flow vê os mesmos blocos: %s", (recipiente) => {
    const TIPOS: Record<string, string> = {
      texto: "texto", duasLinhas: "texto", imagem: "texto", divisoria: "hr", codigo: "code", citacao: "blockquote",
      tabela: "table", html: "html", topicos: "list", numerada: "list", numerada2: "list", tarefas: "list", titulo: "heading",
    };
    const diferentes = separados(recipiente).filter(({ nomes, md }) => {
      const soDoFlow = nomes.some((nome) => !TIPOS[nome]); // a frase e o destaque
      return !soDoFlow && foraDoFlow(md) !== semRepetir(["texto", ...nomes.map((nome) => TIPOS[nome])]);
    });
    expect(porNome(diferentes.map(({ nomes }) => nomes))).toEqual(JA_ERA_ASSIM[recipiente]);
  });
});

describe("o que vem depois da numerada sai dela, com o recuo de quem escreve", () => {
  const RECUOS = { "3 espaços": "   ", "4 espaços": "    ", tabulação: "\t" };
  const ITENS = { topico: ["- a", topicos, li], tarefa: ["- [ ] a", tarefas, tarefa] } as const;
  const citacao = (...content: JSONContent[]): JSONContent => ({ type: "blockquote", content });
  const codigo = (t: string): JSONContent => ({ type: "codeBlock", content: [texto(t)] });
  const titulo = (t: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [texto(t)] });
  const ANTES: [md: string, bloco: JSONContent][] = [
    ["p", p("p")],
    ["- p", topicos(li(p("p")))],
    ["> p", citacao(p("p"))],
    ["```\np\n```", codigo("p")],
    ["## p", titulo("p")],
  ];
  const DEPOIS: [md: string, bloco: JSONContent][] = [
    ["f", p("f")],
    ["- f", topicos(li(p("f")))],
    ["> f", citacao(p("f"))],
    ["```\n1. f\nz\n```", codigo("1. f\nz")],
    ["---", { type: "horizontalRule" }],
  ];
  const casos = Object.keys(ITENS).flatMap((item) => Object.keys(RECUOS).map((recuo) => [item, recuo]));

  it.each(casos)("em %s, com %s", (item, recuo) => {
    const [marcador, lista, itemDe] = ITENS[item as keyof typeof ITENS];
    const recuar = (md: string) => md.replace(/^/gm, RECUOS[recuo as keyof typeof RECUOS]);
    const falhas = ANTES.flatMap(([antes, deCima]) =>
      DEPOIS.filter(([depois, deBaixo]) => {
        const md = [marcador, ...[antes, "1. b\n2. c", depois].map(recuar)].join("\n\n");
        const certo = lista(itemDe(p("a"), deCima, numerada(1, li(p("b")), li(p("c"))), deBaixo));
        // O espaço que sobra do recuo na frente de um parágrafo não é daqui.
        const aberto = JSON.stringify(deMarkdown(md)).replace(/"text":" +/g, '"text":"');
        return aberto !== JSON.stringify(esquema.nodeFromJSON({ type: "doc", content: [certo] }).toJSON());
      }).map(([depois]) => `${antes} + ${depois}`),
    );
    expect(falhas).toEqual([]);
  });
});

describe("o texto que parece marcador volta como texto", () => {
  /** Cada linha é uma quebra (Shift+Enter) no mesmo parágrafo. */
  const comLinhas = (t: string): JSONContent => ({
    type: "paragraph",
    content: t.split("\n").flatMap((linha, i) => [...(i ? [{ type: "hardBreak" }] : []), texto(linha)]),
  });
  const TEXTOS = ["J. Silva", "1. Introdução", "2024. ano", "a) b", "1234567890. a", "J. Silva\nM. Souza", "a\nJ. Silva", "a\n2024. ano\nb) c"];
  const EMBAIXO: Record<string, JSONContent[]> = {
    nada: [],
    texto: [p("pa")],
    codigo: [BLOCOS.codigo],
    frase: [BLOCOS.frase],
    topicos: [BLOCOS.topicos],
    numerada: [BLOCOS.numerada],
    numerada2: [BLOCOS.numerada2],
    letras: [{ type: "orderedList", attrs: { start: 1, type: "a" }, content: [li(p("la")), li(p("lb"))] }],
    numeroGrande: [numerada(1234567890, li(p("ga")))],
  };
  const NO_COMECO: Record<string, (t: JSONContent, b: JSONContent[]) => JSONContent[]> = {
    topico: (t, b) => [topicos(li(t, ...b), li(p("z")))],
    numerada: (t, b) => [numerada(1, li(t, ...b), li(p("z")))],
    tarefa: (t, b) => [tarefas(tarefa(t, ...b), tarefa(p("z")))],
    topicoEmNumerada: (t, b) => [numerada(1, li(p("w"), topicos(li(t, ...b))), li(p("z")))],
    segundoTextoDoTopico: (t, b) => [topicos(li(p("w"), t, ...b), li(p("z")))],
    segundoTextoDaNumerada: (t, b) => [numerada(1, li(p("w"), t, ...b), li(p("z")))],
    segundoTextoDaTarefa: (t, b) => [tarefas(tarefa(p("w"), t, ...b), tarefa(p("z")))],
    segundoTextoDaTarefaEmTopico: (t, b) => [topicos(li(p("w"), tarefas(tarefa(p("w"), t, ...b))))],
    pagina: (t, b) => [t, ...b],
    citacao: (t, b) => [{ type: "blockquote", content: [t, ...b] }],
    destaque: (t, b) => [{ type: "destaque", attrs: { tipo: "nota", titulo: "T" }, content: [t, t, ...b] }],
  };

  it.each(Object.keys(NO_COMECO))("em cada lugar, com e sem blocos embaixo: %s", (onde) => {
    const falhas = TEXTOS.flatMap((t) =>
      Object.entries(EMBAIXO)
        .map(([nome, blocos]) => ({ nome, doc: { type: "doc", content: NO_COMECO[onde](comLinhas(t), blocos) } }))
        .filter(({ doc }) => !voltaIgual(esquema.nodeFromJSON(doc).toJSON() as JSONContent))
        .map(({ nome }) => `${t} + ${nome}`),
    );
    expect(falhas).toEqual([]);
  });
});
