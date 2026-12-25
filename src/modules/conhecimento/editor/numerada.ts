import type { MarkdownLexerConfiguration, MarkdownToken, MarkdownTokenizer } from "@tiptap/core";
import { getListMarker, parseListMarker } from "@tiptap/extension-list";
import { Lexer } from "marked";
import { LINHA_DE_CITACAO } from "./FraseCitada";
import { ALINHAMENTO_DE_TABELA, cercaQueFecha, continuaComLetra, estaNoItem, lerMarcador } from "./escapes";

// A leitura da lista numerada. O TipTap não usa a do marked: tem uma própria, que aceita "a." e "iv." e aninha
// com 2 espaços. Esta aceita o mesmo, e decide pela coluna de que item é cada linha: o que está à direita do
// marcador é do item, e a numerada que há ali é uma lista de dentro dele, lida do mesmo jeito.

type Item = {
  coluna: number;
  marcador: string;
  /** O texto ao lado do marcador. */
  texto: string;
  /** As linhas do item como estão na nota, a do marcador e as de baixo. */
  linhas: string[];
  depoisDeBranco: boolean;
  /** O código que está aberto na última linha. */
  cerca: { coluna: number; fecha: RegExp } | null;
  /** A última linha fechou um código, ou é um título ou uma divisória: não há texto que a de baixo continue. */
  semTexto: boolean;
  /**
   * Onde começa, nas linhas, a citação colada na sublista e no recuo do item de cima. É dele, a não ser que uma linha
   * depois dela volte para o conteúdo deste.
   */
  citacaoDeCima: number | null;
};

const TOPICO = /^[-+*]\s+/;
const CERCA = /^(?:`{3}|~{3})/;
const TITULO = /^#{1,6}(?:\s|$)/;
const FORMULA = /^\$\$/;
const DIVISORIA = /^(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$/;

/** Uma linha sem recuo, colada na de cima, ainda é do item (texto solto), a não ser que comece um destes. */
const SAI_DO_ITEM = [TOPICO, CERCA, TITULO, FORMULA, DIVISORIA];

/** O HTML que o marked aceita fora do recuo do item, em vez de continuar o texto dele. */
export const HTML_SAI_DA_LISTA = /^ ?<(?:[a-z].*>|!--)/i;

/** Na linha de baixo, termina um texto. O `---` não: ele o sublinharia, como num título (menos no texto do item). */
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

/** A coluna em que a linha começa. O espaço que não quebra, que vem no texto colado da web, vale um espaço. */
const colunaDe = (linha: string) => andarNoRecuo(linha.replace(/[^\S\t ]/g, " ")).coluna;

/** A tabulação que não continua o recuo do marcador: ao lado de 3 espaços, ela passa uma coluna e é o mesmo nível. */
const noMesmoNivel = (marcador: string, linha: string) =>
  /^ *\t/.test(linha) && !linha.startsWith(marcador.slice(0, marcador.search(/\S/)));

/** Os números não precisam estar em ordem. A letra, sim: "M." depois de "J." seria gravada como "K.". */
function continua(itens: Item[], marcador: string): boolean {
  const { start, type } = parseListMarker(itens[0].marcador);
  return type ? marcador === getListMarker(type, start - 1 + itens.length, "") : /^\d/.test(marcador);
}

/**
 * A linha que não está no conteúdo da numerada, mas antes desta coluna, pode ser do que há em volta dela. Na página, só a
 * da margem. Num item, também a da coluna do marcador, que é dele; a 4 espaços, não: fora da lista ela viraria código.
 * No item da numerada o recuo é tirado antes de ler, e qualquer uma pode.
 */
const NA_PAGINA = 1;
const NO_ITEM = 4;
const NO_ITEM_DA_NUMERADA = Infinity;

/** Põe a linha na lista: num item novo ou no último, que leva também as numeradas de dentro dele. Ou diz que não é dela. */
function juntar(itens: Item[], linha: string, deFora: number): boolean {
  const atual = itens.at(-1);
  const coluna = colunaDe(linha);
  const texto = linha.trimStart();
  // À esquerda da cerca, a numerada não é do código: ele ficou aberto.
  const marcador = atual?.cerca && coluna >= atual.cerca.coluna ? null : lerMarcador(linha);
  const dentro = !!atual && coluna > atual.coluna + (noMesmoNivel(atual.linhas[0], linha) ? 1 : 0);
  if (marcador && !dentro) {
    if (atual && (atual.citacaoDeCima !== null || !continua(itens, marcador.marcador))) return false;
    itens.push({ ...marcador, coluna, linhas: [linha], depoisDeBranco: false, cerca: null, semTexto: false, citacaoDeCima: null });
    return true;
  }
  if (!atual) return false;
  const solta = texto !== "" && !dentro && coluna < deFora;
  if (solta && (atual.depoisDeBranco || SAI_DO_ITEM.some((bloco) => bloco.test(texto)))) return false;
  if (solta && deFora !== NA_PAGINA && !atual.cerca) {
    if (atual.semTexto || HTML_SAI_DA_LISTA.test(texto)) return false;
    if (texto.startsWith(">")) atual.citacaoDeCima ??= atual.linhas.length;
  }
  if (texto !== "" && coluna >= atual.coluna + atual.marcador.length + 2) atual.citacaoDeCima = null;
  // A numerada de dentro começa outro texto, que a linha solta pode continuar.
  atual.depoisDeBranco = texto === "" || (atual.depoisDeBranco && !marcador);
  if (atual.cerca && !marcador) {
    atual.semTexto = coluna < atual.cerca.coluna + 4 && atual.cerca.fecha.test(texto);
    if (atual.semTexto) atual.cerca = null;
  } else {
    const fecha = cercaQueFecha(texto);
    atual.cerca = fecha && { coluna, fecha };
    atual.semTexto = TITULO.test(texto) || DIVISORIA.test(texto);
  }
  atual.linhas.push(linha);
  return true;
}

/** Tira do último item a citação que é do item de cima, e diz quantas linhas a lista tem. */
function fechar(itens: Item[]): number {
  const ultimo = itens.at(-1);
  if (ultimo && ultimo.citacaoDeCima !== null) ultimo.linhas.length = ultimo.citacaoDeCima;
  return itens.reduce((total, item) => total + item.linhas.length, 0);
}

/** A leitura junta o que está em `abaixo`, colado na numerada `md`, ao último item dela? */
export function juntaAoUltimoItem(md: string, abaixo: string, deDentro = false): boolean {
  const itens: Item[] = [];
  const daLista = md.split("\n");
  const deFora = deDentro ? NO_ITEM : NA_PAGINA;
  for (const linha of [...daLista, ...abaixo.split("\n")]) if (!juntar(itens, linha, deFora)) break;
  return fechar(itens) > daLista.length;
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
 * Os blocos embaixo do texto do item, lidos sem o recuo dele. O que está dentro de um tópico guarda o recuo a mais,
 * que é o que o põe lá. No código a medida é a cerca: o recuo de dentro é do código e fica.
 */
function lerBlocos(linhas: string[], conteudo: number, lexer: MarkdownLexerConfiguration): MarkdownToken[] {
  const tokens: MarkdownToken[] = [];
  let md: string[] = [];
  const lerOsDeCima = () => {
    const texto = md.join("\n").trim();
    if (texto) tokens.push(...lexer.blockTokens(texto));
    md = [];
  };

  let medida = andarNoRecuo(linhas.find((linha) => linha.trim() !== "") ?? "").coluna;
  let cerca: { fecha: RegExp; medida: number; ate: number } | null = null;
  let noTopico = false;
  /** O bloco de cima terminou: a linha de baixo começa outro, mesmo que seja só texto. */
  let terminou = true;
  /** A linha de cima é uma citação ou um `>`, sem linha em branco no meio. */
  let colada = false;
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const texto = linha.trimStart();
    if (texto === "") {
      [terminou, colada] = [true, false];
      md.push("");
      continue;
    }

    const { coluna } = andarNoRecuo(linha);
    const maisFundo = noTopico && coluna >= medida + 2;
    // À esquerda da cerca, a numerada não é do código: ele ficou aberto.
    if (lerMarcador(linha) && !maisFundo && !(cerca && coluna >= cerca.medida)) {
      lerOsDeCima();
      const itens: Item[] = [];
      for (let fim = i; fim < linhas.length && juntar(itens, linhas[fim], NO_ITEM_DA_NUMERADA); ) fim++;
      i += fechar(itens) - 1;
      tokens.push(montarLista(itens, lexer));
      [cerca, terminou] = [null, true];
      continue;
    }
    if (cerca) {
      const saida = tirarRecuo(linha, cerca.medida);
      if (cerca.fecha.test(texto) && andarNoRecuo(saida).coluna <= cerca.ate) [cerca, terminou] = [null, true];
      md.push(saida);
      continue;
    }

    const comeca = terminou || colada || comecaBloco(texto);
    const doTopico = maisFundo || (noTopico && !comeca);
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

    const fecha = cercaQueFecha(texto);
    // A 4 espaços ou mais, ela não abre nem fecha código: é texto.
    const recuoDaCerca = andarNoRecuo(saida).coluna;
    if (fecha && (doTopico || recuoDaCerca < 4)) {
      cerca = { fecha, medida: Math.min(coluna, corte), ate: (doTopico ? recuoDaCerca : 0) + 3 };
    }
    colada = /^>/.test(texto) || LINHA_DE_CITACAO.test(saida);
    terminou = TITULO.test(texto) || DIVISORIA.test(texto);
    md.push(saida);
  }
  lerOsDeCima();
  return tokens;
}

/** O item como o marked o entregaria: o texto num parágrafo e os blocos de baixo. */
function tokensDoItem({ coluna, marcador, texto, linhas }: Item, lexer: MarkdownLexerConfiguration): MarkdownToken[] {
  const [primeira, ...outras] = linhas;
  const espacos = (linha: string) => linha.length - linha.trimStart().length;
  // Nas linhas do texto (Shift+Enter) o corte continua o do TipTap, um espaço menor que o dos blocos embaixo de
  // "1.": é assim que o ItemDeLista as grava.
  const recuoDoTexto = espacos(primeira) + marcador.length + 1;
  const comoTexto = (linha: string) => linha.slice(Math.min(espacos(linha), recuoDoTexto));
  const recuoDosBlocos = coluna + marcador.length + 2;
  const fimDoTexto =
    texto.trim() === ""
      ? 0
      : outras.findIndex((linha, i) => {
          const conteudo = linha.trimStart();
          // A citação aceita até 3 espaços na frente; com mais que isso, é texto.
          if (conteudo === "" || LINHA_DE_CITACAO.test(comoTexto(linha))) return true;
          if (comecaBloco(conteudo) || (DIVISORIA.test(conteudo) && colunaDe(linha) < recuoDosBlocos + 4)) return true;
          return !!lerMarcador(linha) || comecaTabela(conteudo, (outras[i + 1] ?? "").trimStart());
        });
  const doTexto = fimDoTexto === -1 ? outras : outras.slice(0, fimDoTexto);
  // Ele as grava com 2 espaços embaixo de qualquer marcador. Num maior que "1." o corte tiraria mais do que isso, um
  // espaço do texto a cada gravação: ali nenhum espaço é do texto.
  const semEspacos = marcador.length > 1 ? (linha: string) => linha.trimStart() : comoTexto;
  const md = [texto, ...doTexto.map(semEspacos)].join("\n").trim();
  return [
    ...(md ? [{ type: "paragraph", raw: md, text: md, tokens: lexer.inlineTokens(md) }] : []),
    ...lerBlocos(outras.slice(doTexto.length), recuoDosBlocos, lexer),
  ];
}

function montarLista(itens: Item[], lexer: MarkdownLexerConfiguration): MarkdownToken {
  const { start, type } = parseListMarker(itens[0].marcador);
  const items = itens.map((item) => ({
    type: "list_item",
    raw: item.linhas.join("\n"),
    tokens: tokensDoItem(item, lexer),
  }));
  return { type: "list", ordered: true, start, typeMarker: type, items, raw: items.map((item) => item.raw).join("\n") };
}

export const LEITURA_DA_NUMERADA: MarkdownTokenizer = {
  name: "orderedList",
  level: "block",
  // Nunca no meio de um parágrafo; ver o `start` da nota de rodapé em extensoes.ts.
  start: () => -1,
  tokenize(src, tokens, lexer) {
    if (continuaComLetra(src, tokens)) return undefined;
    const deFora = estaNoItem() ? NO_ITEM : NA_PAGINA;
    // Só lê até onde a lista vai.
    const itens: Item[] = [];
    for (let inicio = 0, fim; inicio <= src.length; inicio = fim + 1) {
      fim = src.indexOf("\n", inicio);
      if (fim === -1) fim = src.length;
      if (!juntar(itens, src.slice(inicio, fim), deFora)) break;
    }
    return fechar(itens) ? montarLista(itens, lexer) : undefined;
  },
};
