import type { MarkdownLexerConfiguration, MarkdownToken, MarkdownTokenizer } from "@tiptap/core";
import { ORDERED_LIST_MARKER_PATTERN, detectMarkerType, parseListMarker } from "@tiptap/extension-list";
import { LINHA_DE_CITACAO } from "./FraseCitada";
import { ALINHAMENTO_DE_TABELA } from "./escapes";

// A leitura da lista numerada. O TipTap não usa a do marked: tem uma própria, que aceita "a." e "iv." e aninha
// com 2 espaços. Ela tirava um espaço a menos do que fica embaixo do item, pulava os itens menos recuados que o
// primeiro e lia como texto a tabela colada no item. Esta decide como ela o que é item e de que item é cada
// linha, para as notas abrirem iguais, e acerta esses três pontos.

type Item = {
  recuo: number;
  marcador: string;
  /** O texto ao lado do marcador e as linhas de baixo, com o recuo que têm no texto. */
  linhas: string[];
  raw: string;
};

const ITEM = new RegExp(`^(\\s*)(${ORDERED_LIST_MARKER_PATTERN})[.)]\\s+(.*)$`);

function lerItem(linha: string): Item | null {
  const m = ITEM.exec(linha);
  // O padrão também casa com "Dr. Fulano"; o detectMarkerType diz se é mesmo letra ou romano.
  if (!m || !(/^\d/.test(m[2]) || detectMarkerType(m[2]))) return null;
  return { recuo: m[1].length, marcador: m[2], linhas: [m[3]], raw: linha };
}

const TOPICO = /^[-+*]\s+/;
const CERCA = /^(`{3,}|~{3,})/;
const TITULO = /^#{1,6}(?:\s|$)/;
const FORMULA = /^\$\$/;
const DIVISORIA = /^(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$/;

/** Uma linha sem recuo, colada na de cima, ainda é do item (texto solto), a não ser que comece um destes. */
const SAI_DO_ITEM = [TOPICO, CERCA, TITULO, FORMULA, DIVISORIA];

/** Na linha de baixo, termina o texto do item. O `---` não: ali ele sublinharia o texto, como num título. */
function comecaBloco(texto: string): boolean {
  if ([TOPICO, CERCA, TITULO, FORMULA, /^>/].some((bloco) => bloco.test(texto))) return true;
  return DIVISORIA.test(texto) && !texto.startsWith("-");
}

/** A tabela colada no texto do item, que é como o editor a grava. Quem diz se é mesmo uma tabela é o marked. */
function comecaTabela(texto: string, seguinte: string, lexer: MarkdownLexerConfiguration): boolean {
  return ALINHAMENTO_DE_TABELA.test(seguinte) && lexer.blockTokens(`${texto}\n${seguinte}`)[0]?.type === "table";
}

/** Os itens do começo do texto, em sequência, cada um com as linhas dele. Só lê até onde a lista vai. */
function recolher(src: string): { itens: Item[]; raw: string } {
  const itens: Item[] = [];
  let depoisDeBranco = false;
  let fim = 0;
  for (let inicio = 0; inicio <= src.length; inicio = fim + 1) {
    const quebra = src.indexOf("\n", inicio);
    const linha = src.slice(inicio, quebra === -1 ? src.length : quebra);
    const item = lerItem(linha);
    if (item) {
      itens.push(item);
      depoisDeBranco = false;
    } else {
      const atual = itens.at(-1);
      if (!atual) break;
      const emBranco = linha.trim() === "";
      const solta = !emBranco && !/^\s/.test(linha);
      if (solta && (depoisDeBranco || SAI_DO_ITEM.some((bloco) => bloco.test(linha)))) break;
      depoisDeBranco ||= emBranco;
      atual.linhas.push(emBranco ? "" : linha);
      atual.raw += `\n${linha}`;
    }
    fim = inicio + linha.length;
  }
  return { itens, raw: src.slice(0, fim) };
}

/** Anda pelo recuo da linha, no máximo até a coluna `limite`. A tabulação vai até o próximo múltiplo de 4. */
function andarNoRecuo(linha: string, limite = Infinity): { coluna: number; resto: string } {
  let coluna = 0;
  let i = 0;
  while (coluna < limite && (linha[i] === " " || linha[i] === "\t")) {
    coluna += linha[i] === "\t" ? 4 - (coluna % 4) : 1;
    i++;
  }
  return { coluna, resto: linha.slice(i) };
}

/** A linha sem até `colunas` do recuo. A tabulação que passa do corte deixa a sobra em espaços. */
function tirarRecuo(linha: string, colunas: number): string {
  const { coluna, resto } = andarNoRecuo(linha, colunas);
  return " ".repeat(Math.max(0, coluna - colunas)) + resto;
}

/**
 * As linhas dos blocos do item, sem o recuo dele: a coluna do primeiro bloco vira o começo da linha. Medir ali,
 * e não pela largura do marcador, serve ao que o editor grava (3 espaços embaixo de "1.") e a quem escreve à
 * mão com 2, 4 ou tabulação. Um tópico que não está dentro do de cima (2 espaços ou mais) passa a ser a medida,
 * para o que vem embaixo dele continuar dele. No código a medida é a cerca: o recuo de dentro é do código e fica.
 */
function semRecuo(linhas: string[]): string {
  let medida: number | null = null;
  let cerca: { fecha: RegExp; medida: number } | null = null;
  return linhas
    .map((linha) => {
      const texto = linha.trimStart();
      if (texto === "") return "";
      if (cerca) {
        const saida = tirarRecuo(linha, cerca.medida);
        if (cerca.fecha.test(texto)) cerca = null;
        return saida;
      }
      const { coluna } = andarNoRecuo(linha);
      if (medida === null || (coluna < medida + 2 && TOPICO.test(texto))) medida = coluna;
      const abre = CERCA.exec(texto);
      if (abre) cerca = { fecha: new RegExp(`^${abre[1]}[~\`]*\\s*$`), medida: Math.min(coluna, medida) };
      return tirarRecuo(linha, medida);
    })
    .join("\n")
    .trim();
}

/** O item como o marked o entregaria: o texto num parágrafo e os blocos de baixo. */
function tokensDoItem({ recuo, marcador, linhas }: Item, lexer: MarkdownLexerConfiguration): MarkdownToken[] {
  const [primeira, ...outras] = linhas;
  // Nas linhas do texto (Shift+Enter) o corte continua o do TipTap, um espaço menor que o dos blocos embaixo de
  // "1.": é assim que o ItemDeLista as grava.
  const recuoDoTexto = recuo + marcador.length + 1;
  const comoTexto = (linha: string) => linha.slice(Math.min(linha.length - linha.trimStart().length, recuoDoTexto));
  const fimDoTexto =
    primeira.trim() === ""
      ? 0
      : outras.findIndex((linha, i) => {
          const texto = linha.trimStart();
          // A citação aceita até 3 espaços na frente; com mais que isso, é texto.
          if (texto === "" || LINHA_DE_CITACAO.test(comoTexto(linha)) || comecaBloco(texto)) return true;
          return comecaTabela(texto, (outras[i + 1] ?? "").trimStart(), lexer);
        });
  const doTexto = fimDoTexto === -1 ? outras : outras.slice(0, fimDoTexto);
  const dosBlocos = outras.slice(doTexto.length);

  const texto = [primeira, ...doTexto.map(comoTexto)].join("\n").trim();
  const blocos = semRecuo(dosBlocos);
  return [
    ...(texto ? [{ type: "paragraph", raw: texto, text: texto, tokens: lexer.inlineTokens(texto) }] : []),
    ...(blocos ? lexer.blockTokens(blocos) : []),
  ];
}

/** A lista desses itens. O mais recuado que o anterior fica dentro dele; os outros são irmãos. */
function montarLista(itens: Item[], lexer: MarkdownLexerConfiguration): MarkdownToken {
  const items: MarkdownToken[] = [];
  for (let i = 0; i < itens.length; ) {
    const item = itens[i];
    let fim = i + 1;
    while (fim < itens.length && itens[fim].recuo > item.recuo) fim++;
    const tokens = tokensDoItem(item, lexer);
    if (fim > i + 1) tokens.push(montarLista(itens.slice(i + 1, fim), lexer));
    items.push({ type: "list_item", raw: item.raw, tokens });
    i = fim;
  }
  const { start, type } = parseListMarker(itens[0].marcador);
  return { type: "list", ordered: true, start, typeMarker: type, items, raw: itens.map((item) => item.raw).join("\n") };
}

export const LEITURA_DA_NUMERADA: MarkdownTokenizer = {
  name: "orderedList",
  level: "block",
  // Nunca no meio de um parágrafo; ver o `start` da nota de rodapé em extensoes.ts.
  start: () => -1,
  tokenize(src, _tokens, lexer) {
    const { itens, raw } = recolher(src);
    return itens.length ? { ...montarLista(itens, lexer), raw } : undefined;
  },
};
