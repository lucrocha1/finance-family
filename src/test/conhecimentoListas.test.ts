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
const comCodigo = (nomes: Combinacao) => nomes.includes("codigo");
const comNumerada = (nomes: Combinacao) => nomes.some((nome) => LISTAS[nome] === "ol");
const embaixoDeNumerada = (nomes: Combinacao) => nomes.length > 1 && LISTAS[nomes[0]] === "ol";
const naNumerada = (nomes: Combinacao) => comCodigo(nomes) || embaixoDeNumerada(nomes);
const emListaNaNumerada = (nomes: Combinacao) => comCodigo(nomes) || comNumerada(nomes);

/**
 * O que ainda não volta, e é da leitura da numerada (editor/numerada.ts): ela lê como item a linha "1. cod3" de dentro
 * do código, põe na sublista o que vem embaixo dela e tira do tópico a numerada que está dentro dele.
 */
const FALTA: Record<string, (nomes: Combinacao) => boolean> = {
  numerada: naNumerada,
  numerada10: naNumerada,
  numeradaVazia: naNumerada,
  numeradaEmTopico: naNumerada,
  numeradaEmNumerada: naNumerada,
  topicoEmNumerada: emListaNaNumerada,
  tarefaEmNumerada: emListaNaNumerada,
};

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
    expect(porNome(falhas)).toEqual(porNome(combinacoes.filter(FALTA[recipiente] ?? (() => false))));
  });

  // A linha em branco que separa dois blocos. As de dentro do código e dos textos levam o recuo do item.
  const SEPARACAO = /\n\n/;
  const EM_LISTA = ["topico", "tarefa", "numerada"];
  const separados = (recipiente: string) =>
    PARES.filter((nomes) => !FALTA[recipiente]?.(nomes))
      .map((nomes) => ({ nomes, md: paraMarkdown(documento(recipiente, nomes)) }))
      .filter(({ md }) => SEPARACAO.test(md));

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
