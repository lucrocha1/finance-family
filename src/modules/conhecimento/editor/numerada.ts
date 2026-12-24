import type { MarkdownLexerConfiguration, MarkdownToken, MarkdownTokenizer } from "@tiptap/core";
import { ORDERED_LIST_MARKER_PATTERN, detectMarkerType, parseListMarker } from "@tiptap/extension-list";
import { Lexer } from "marked";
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

/**
 * A tabela colada no texto do item, que é como o editor a grava. Quem diz se é mesmo uma tabela é o marked, lendo as
 * duas linhas à parte: a definição de link (`[a]: url`) que houvesse nelas ficaria valendo para a nota inteira.
 */
export function comecaTabela(texto: string, seguinte: string): boolean {
  return ALINHAMENTO_DE_TABELA.test(seguinte) && Lexer.lex(`${texto}\n${seguinte}`)[0]?.type === "table";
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

/** A leitura junta esta linha, logo embaixo da numerada `md`, ao último item dela? */
export const juntaAoUltimoItem = (md: string, linha: string) => recolher(`${md}\n${linha}`).raw.length > md.length;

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
 * A medida é a coluna que vira o começo da linha nos blocos do item. Vem do primeiro bloco, e não da largura do
 * marcador, para servir ao que o editor grava (3 espaços embaixo de "1.") e a quem escreve à mão com 2, 4 ou
 * tabulação. Aqui ela é revista quando outro bloco começa fora de um tópico (o tópico menos de 2 espaços além da
 * medida também está fora). O que vem embaixo de um tópico é medido por ele. E um bloco antes da coluna do
 * conteúdo do item (colado na margem, por exemplo) não diz onde ele começa: não baixa uma medida que já valia, e
 * o seguinte mede de novo.
 */
function novaMedida(medida: number, coluna: number, conteudo: number, colada: boolean, topico: boolean): number {
  if (topico && (colada || coluna < medida + 2)) return coluna;
  if (medida >= conteudo) return coluna < conteudo ? medida : Math.min(medida, coluna);
  // Quem escreve com 2 espaços embaixo de "1." fica uma coluna antes do conteúdo, e o código dele também.
  const base = medida === conteudo - 1 && !colada ? medida : conteudo;
  return coluna < base + 4 ? coluna : base;
}

/**
 * As linhas dos blocos do item, sem o recuo dele. O que está dentro de um tópico guarda o recuo a mais, que é o
 * que o põe lá. No código a medida é a cerca: o recuo de dentro é do código e fica.
 */
function semRecuo(linhas: string[], conteudo: number): string {
  let medida = andarNoRecuo(linhas.find((linha) => linha.trim() !== "") ?? "").coluna;
  let cerca: { fecha: RegExp; medida: number; ate: number } | null = null;
  let noTopico = false;
  /** O bloco de cima terminou: a linha de baixo começa outro, mesmo que seja só texto. */
  let terminou = true;
  /** A linha de cima é uma citação ou um `>`, sem linha em branco no meio. */
  let colada = false;
  return linhas
    .map((linha) => {
      const texto = linha.trimStart();
      if (texto === "") {
        [terminou, colada] = [true, false];
        return "";
      }
      if (cerca) {
        const saida = tirarRecuo(linha, cerca.medida);
        if (cerca.fecha.test(texto) && andarNoRecuo(saida).coluna <= cerca.ate) [cerca, terminou] = [null, true];
        return saida;
      }

      const { coluna } = andarNoRecuo(linha);
      const comeca = terminou || colada || comecaBloco(texto);
      const doTopico = noTopico && (coluna >= medida + 2 || !comeca);
      let corte = medida;
      if (!doTopico) {
        noTopico = TOPICO.test(texto) && !DIVISORIA.test(texto);
        if (comeca) medida = novaMedida(medida, coluna, conteudo, colada, noTopico);
        // Nestas linhas o recuo não quer dizer nada, e sai todo: a colada, que não faz código; a de tabulação
        // num item com espaços; e a que continua um texto que está antes do conteúdo.
        const solta = /^\t+\S/.test(linha) || (!comeca && medida < conteudo - 1);
        const semSentido = !noTopico && (colada || (solta && coluna < Math.max(medida, conteudo) + 4));
        corte = semSentido ? coluna : medida;
      }
      const saida = tirarRecuo(linha, corte);

      const abre = CERCA.exec(texto);
      // A 4 espaços ou mais, ela não abre nem fecha código: é texto.
      const recuoDaCerca = andarNoRecuo(saida).coluna;
      if (abre && (doTopico || recuoDaCerca < 4)) {
        const fecha = new RegExp(`^${abre[1]}[~\`]*\\s*$`);
        cerca = { fecha, medida: Math.min(coluna, corte), ate: (doTopico ? recuoDaCerca : 0) + 3 };
      }
      colada = /^>/.test(texto) || LINHA_DE_CITACAO.test(saida);
      terminou = TITULO.test(texto) || DIVISORIA.test(texto);
      return saida;
    })
    .join("\n")
    .trim();
}

/** O item como o marked o entregaria: o texto num parágrafo e os blocos de baixo. */
function tokensDoItem({ recuo, marcador, linhas, raw }: Item, lexer: MarkdownLexerConfiguration): MarkdownToken[] {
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
          return comecaTabela(texto, (outras[i + 1] ?? "").trimStart());
        });
  const doTexto = fimDoTexto === -1 ? outras : outras.slice(0, fimDoTexto);
  const dosBlocos = outras.slice(doTexto.length);

  const texto = [primeira, ...doTexto.map(comoTexto)].join("\n").trim();
  const blocos = semRecuo(dosBlocos, andarNoRecuo(raw).coluna + marcador.length + 2);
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
