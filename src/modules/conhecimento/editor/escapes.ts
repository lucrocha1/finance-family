import type { JSONContent, MarkdownToken } from "@tiptap/core";
import { ORDERED_LIST_MARKER_PATTERN, detectMarkerType } from "@tiptap/extension-list";
import type { MarkdownManager } from "@tiptap/markdown";
import { Lexer, Tokenizer, type Token, type TokenizerExtension, type Tokens } from "marked";
import { LINHA_DE_CITACAO } from "../lib/links";

// O TipTap escapa demais o texto ao escrever Markdown: & < > viram entidades (P&amp;L) e \ ` * _ [ ] ~
// ganham barra sempre (snake\_case). O Markdown guardado é o que a busca, as menções e o Claude leem,
// então aqui só se escapa o que mudaria de sentido ao ler de novo. A barra (\x) é o escape do Markdown
// para qualquer pontuação ASCII; o texto que a pessoa digitou volta igual.

const PONTUACAO_ASCII = /[!-/:-@[-`{-~]/;
const LETRA_OU_NUMERO = /[\p{L}\p{N}]/u;
const ESPACO = /\s/;
/** O que o leitor transformaria em caractere: &amp; &lt; &#38; &#x26; &copy;... */
const ENTIDADE = /^&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z][A-Za-z\d]{0,31});/;

/**
 * Escapa o texto de um nó (fora de código), só onde o Markdown leria outra coisa.
 * Na borda do nó o vizinho é desconhecido (pode ser outra marcação), então lá o escape é o seguro.
 * `realce`: o nó está dentro de ==...==, onde todo = sai escapado (senão fecharia o realce).
 */
export function escaparTexto(texto: string, pai?: string, realce = false): string {
  let saida = "";
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    const antes = texto[i - 1];
    const depois = texto[i + 1];

    if (c === "=" && realce) {
      saida += "\\=";
      continue;
    }
    if (c === "=") {
      // Realce é ==texto==: uma sequência de 2 ou mais = colada em algo pode abrir um realce.
      let fim = i;
      while (texto[fim] === "=") fim++;
      const seguinte = texto[fim];
      const abre = fim - i >= 2 && (seguinte === undefined || !ESPACO.test(seguinte));
      saida += (abre ? "\\=" : "=").repeat(fim - i);
      i = fim - 1;
      continue;
    }

    let escapar = false;
    switch (c) {
      case "*": // ênfase
      case "`": // código
      case "~": // riscado
      case "[": // links ([texto](url), [[página]], [^nota])
      case "]":
        escapar = true;
        break;
      case "_": // ênfase, mas no meio da palavra (snake_case) não abre nem fecha
        escapar = !(antes && depois && LETRA_OU_NUMERO.test(antes) && LETRA_OU_NUMERO.test(depois));
        break;
      case "\\": // só é escape antes de pontuação (C:\pasta fica como está)
        escapar = depois === undefined || PONTUACAO_ASCII.test(depois);
        break;
      case "<": // HTML ou <link>; "a < b" não
        escapar = depois === undefined || !ESPACO.test(depois);
        break;
      case "&": // só o que formaria entidade (AT&T não; &amp; sim)
        escapar = ENTIDADE.test(texto.slice(i));
        break;
    }
    saida += escapar ? `\\${c}` : c;
  }

  // No título, " #" no fim seria a sequência de fechamento (e sumiria).
  if (pai === "heading") saida = saida.replace(/(^|[ \t])(#+[ \t]*)$/, "$1\\$2");
  return saida;
}

/** O marked lê neste link, ou nesta imagem, o mesmo valor que se escreveu? */
const volta = (md: string, campo: "href" | "text", valor: string) =>
  (Lexer.lexInline(md)[0] as Partial<Tokens.Link>)[campo] === valor;

const NO_ENDERECO = new RegExp(`[<>]|\\\\(?=${PONTUACAO_ASCII.source}|$)`, "g");

/** O endereço de um link ou de uma imagem: entre < > se sem eles o leitor leria outro (com espaço, por exemplo). */
export function escaparEndereco(endereco: string): string {
  return volta(`[a](${endereco})`, "href", endereco) ? endereco : `<${endereco.replace(NO_ENDERECO, "\\$&")}>`;
}

/** A legenda de uma imagem. O colchete que não tem par a fecharia antes da hora. */
export function escaparLegenda(legenda: string): string {
  return volta(`![${legenda}](a)`, "text", legenda) ? legenda : legenda.replace(/[[\]]/g, "\\$&");
}

// O começo de uma linha do parágrafo (a primeira ou depois de Shift+Enter) que o leitor tomaria por
// outro bloco. Marcação nunca começa assim (** ` ~~ == [ e as barras do escape), então a regra vale
// para a linha já escrita.
const INICIO_DE_BLOCO = [
  /^( {0,3})(#)(?=#{0,5}(?:[ \t]|$))/, // título
  /^( {0,3})(>)/, // citação
  /^( {0,3})([-+])(?=[ \t]|$)/, // tópico (o * já sai escapado)
  /^( {0,3}\d{1,9})([.)])(?=[ \t]|$)/, // numerada: escapa o ponto
  /^( {0,3})(-)(?=[ \t]*-[ \t]*-[ \t-]*$)/, // divisória
];
const INICIO_DE_BLOCO_DEPOIS_DA_PRIMEIRA = [
  /^( {0,3})([=-])(?=[=-]*[ \t]*$)/, // sublinhado de título (=== ou ---) da linha anterior
];
/** Linha de alinhamento de tabela (|---|:--:|), que faria da linha anterior o cabeçalho. */
export const ALINHAMENTO_DE_TABELA = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

export function escaparInicioDeLinha(md: string): string {
  return md
    .split("\n")
    .map((linha, i) => {
      const regras = i === 0 ? INICIO_DE_BLOCO : [...INICIO_DE_BLOCO, ...INICIO_DE_BLOCO_DEPOIS_DA_PRIMEIRA];
      for (const regra of regras) {
        if (regra.test(linha)) return linha.replace(regra, "$1\\$2");
      }
      // Mesmo sem | ("---:"), a linha de alinhamento faz da linha anterior uma tabela de uma coluna.
      if (i > 0 && ALINHAMENTO_DE_TABELA.test(linha)) return linha.replace("-", "\\-");
      return linha;
    })
    .join("\n");
}

const MARCADOR = new RegExp(`^\\s*(${ORDERED_LIST_MARKER_PATTERN})[.)]\\s+(.*)$`);

/** O que a leitura da numerada (numerada.ts) toma por item na primeira linha: "1. a", mas também "a) b" e "J. Silva". */
export function lerMarcador(md: string): { marcador: string; texto: string } | null {
  const [, marcador, texto] = MARCADOR.exec(md.split("\n", 1)[0]) ?? [];
  // O padrão também casa com "Dr. Fulano"; o detectMarkerType diz se é mesmo letra ou romano.
  return marcador && (/^\d/.test(marcador) || detectMarkerType(marcador)) ? { marcador, texto } : null;
}

/** O item da primeira linha é de letra (ou de mais de 9 algarismos), que o Markdown não tem: para ele, é texto. */
export const comecaComLetra = (md: string) => /^(?:\D|\d{10})/.test(lerMarcador(md)?.marcador ?? "");

/**
 * Num tópico cujo texto começa com uma letra (`- J. Silva`), a linha colada nele também é texto quando começa com
 * outra letra ou com 4 espaços ou mais.
 */
export function continuaComLetra(src: string, tokens: MarkdownToken[]): boolean {
  const acima = tokens.at(-1);
  if (acima?.type !== "text" || !comecaComLetra(acima.raw ?? "")) return false;
  return comecaComLetra(src) || /^\n? {4}/.test(src);
}

/** Com a barra que segura a primeira linha como texto (`J\. Silva`). */
export const escaparMarcador = (md: string) => (lerMarcador(md) ? md.replace(/[.)]/, "\\$&") : md);

/**
 * Vai na frente de cada [[link]] só enquanto o Markdown é escrito (não existe em texto nenhum). O TipTap põe
 * uma barra no "!" que vem antes de um "[", porque viraria imagem; "![[Nome]]" não vira.
 */
export const MARCA_DO_LINK = "\uFDD0";
const semMarcas = (md: string) => md.split(MARCA_DO_LINK).join("");

/**
 * Um "!" e um link sozinhos na linha seriam lidos como a frase citada: ali o "!" ganha a barra. O texto do
 * item de lista não precisa, porque na linha do marcador a citação já é "!" e link.
 */
export function escaparCitacao(md: string, textoDoItem: boolean): string {
  return md
    .split("\n")
    .map((linha, i) => {
      if ((i === 0 && textoDoItem) || !linha.includes(`!${MARCA_DO_LINK}`)) return linha;
      return LINHA_DE_CITACAO.test(semMarcas(linha)) ? linha.replace("!", "\\!") : linha;
    })
    .join("\n");
}

/** O "!" antes de um link, com o que vem depois quando começa por (: até o fim do parágrafo. */
const EXCLAMACAO_E_LINK = new RegExp(`!${MARCA_DO_LINK}(?=(\\[\\[[^[\\]]*\\]\\]\\([\\s\\S]*?(?=\\n\\n|$))?)`, "g");
/** A regra de link e imagem do próprio marked. */
const LINK_OU_IMAGEM = Lexer.rules.inline.gfm.link;

/** O Markdown pronto, sem as marcas. A barra fica só onde seria mesmo uma imagem: `\![[Nome]](endereço)`. */
function terminar(md: string): string {
  const viraImagem = (resto?: string) => !!resto && LINK_OU_IMAGEM.test(`!${semMarcas(resto)}`);
  return semMarcas(md.replace(EXCLAMACAO_E_LINK, (_, resto?: string) => (viraImagem(resto) ? "\\!" : "!")));
}

const MARCADOR_SOZINHO = /^( {0,3}[-+*])[ \t]+(?=\n|$)/;

/** A lista que começa com o marcador e um espaço, sem mais nada na linha: o marked só a reconhece sem o espaço. */
const LISTA_COM_ITEM_VAZIO: TokenizerExtension = {
  name: "listaComItemVazio",
  level: "block",
  tokenizer(src) {
    const [comEspaco, semEspaco] = MARCADOR_SOZINHO.exec(src) ?? [];
    if (!comEspaco) return undefined;
    const lista = this.lexer.options.tokenizer?.list(semEspaco + src.slice(comEspaco.length));
    return lista && { ...lista, raw: comEspaco + lista.raw.slice(semEspaco.length) };
  },
};

/**
 * A definição de link (`[1]: endereço`) de um nome que já tem uma: o marked a jogaria fora. Aqui ela fica no lugar
 * dela, e os links continuam indo para a primeira.
 */
const DEFINICAO_REPETIDA: TokenizerExtension = {
  name: "definicaoRepetida",
  level: "block",
  tokenizer(src, tokens) {
    const acima = tokens.at(-1)?.type;
    if (acima === "paragraph" || acima === "text") return undefined; // é mais uma linha do texto
    const definicao = this.lexer.options.tokenizer?.def(src);
    return definicao && this.lexer.tokens.links[definicao.tag] ? definicao : undefined;
  },
};

/**
 * A caixa vazia no fim da lista, com `espaco` depois dela. O marked apara o fim das listas, e sem espaço nenhum o
 * TipTap não vê uma tarefa: lê um tópico com o texto "[ ]".
 */
export const comCaixaNoFim = (md: string, espaco: string) =>
  md.replace(/(?:^|\n)[ \t]*[-+*][ \t]+\[[ xX]\](?=\n*$)/, `$&${espaco}`);

/** O que se lê agora está num tópico ou numa tarefa? A leitura da numerada não sabe, então quem lê o item diz. */
let noItem = false;
export const estaNoItem = () => noItem;

export function lerNoItem<T>(sim: boolean, ler: () => T): T {
  const deFora = noItem;
  noItem = sim;
  try {
    return ler();
  } finally {
    noItem = deFora;
  }
}

/** Se a linha abre um código (o ```assim``` não abre), a cerca que o fecha: a mesma, com o mesmo tamanho ou maior. */
export function cercaQueFecha(texto: string): RegExp | null {
  const abre = /^(`{3,}(?!.*`)|~{3,})/.exec(texto);
  return abre && new RegExp(`^${abre[1]}[~\`]*\\s*$`);
}

/** O bloco que junta a si as linhas de baixo, pelo começo dele. O comentário (`<!--`) e o `<?` terminam sozinhos. */
type Regra = "blockquote" | "html" | "table";
const REGRA_DO_BLOCO: Record<string, Regra> = { ">": "blockquote", "<": "html", "|": "table" };
const COMECO_DO_BLOCO = /^ {0,3}(?!<[!?])([>|<])/;

/** Quantas marcas de HTML a linha abre, menos as que ela fecha. */
const marcasAbertas = (linha: string) =>
  (linha.match(/<(?!(?:br|hr|img)\b)[a-z]/gi) ?? []).length - (linha.match(/<\/[a-z]/gi) ?? []).length;

/**
 * Onde começa a primeira linha com número ou letra colada embaixo do bloco, ou -1. No HTML, só depois que ele fecha as
 * marcas e os códigos que abriu. No parágrafo a letra não conta: a gravação não põe barra nela (`J. Silva`). E da citação
 * sai também a fórmula (`$$`), como sai da numerada.
 */
function ondeTermina(src: string, regra: Regra | "paragraph"): number {
  let abertas = 0;
  let cerca: RegExp | null = null;
  for (let i = 0, fim; i < src.length; i = fim) {
    fim = src.indexOf("\n", i) + 1 || src.length;
    const linha = src.slice(i, fim);
    const texto = linha.trim();
    if (i > 0) {
      if (texto === "") return -1;
      const ehItem = lerMarcador(linha) && !(regra === "paragraph" && comecaComLetra(linha));
      const ehFormula = regra === "blockquote" && texto.startsWith("$$");
      if ((ehItem || ehFormula) && abertas <= 0 && !cerca) return i;
    }
    if (regra !== "html") continue;
    abertas += marcasAbertas(texto);
    cerca = cerca ? (cerca.test(texto) ? null : cerca) : cercaQueFecha(texto);
  }
  return -1;
}

let tokensDeCima: Token[] = [];
const embaixoDeNumerada = () => noItem && tokensDeCima.some((token) => token.type === "list" && token.ordered);

/**
 * Num item, embaixo de uma numerada, a linha com número colada em outro bloco é outro item, como na leitura da
 * numerada. O marked a leria como mais uma linha da citação, da tabela, do HTML ou do texto.
 */
const BLOCO_ANTES_DO_NUMERO: TokenizerExtension = {
  name: "blocoAntesDoNumero",
  level: "block",
  // É por aqui que o marked sabe onde o parágrafo termina. No tópico (sem `top`) não há parágrafo, e procurar em cada
  // linha dele sairia caro.
  start(src) {
    return this.lexer.state.top && embaixoDeNumerada() ? ondeTermina(src, "paragraph") : -1;
  },
  tokenizer(src, tokens) {
    tokensDeCima = tokens;
    const regra = REGRA_DO_BLOCO[COMECO_DO_BLOCO.exec(src)?.[1] ?? ""];
    if (!regra || !embaixoDeNumerada()) return undefined;
    const fim = ondeTermina(Lexer.rules.block.gfm[regra].exec(src)?.[0] ?? "", regra);
    return fim === -1 ? undefined : this.lexer.options.tokenizer?.[regra](src.slice(0, fim));
  },
};

/** A citação do marked: dentro dela é como na página, mesmo quando ela está num item. */
function lerCitacao(this: Tokenizer, src: string) {
  return lerNoItem(false, () => Tokenizer.prototype.blockquote.call(this, src));
}

/** A lista do marked. Quando ela junta tópicos e tarefas, o TipTap os separa pelo texto de cada item. */
function lerLista(this: Tokenizer, src: string) {
  const { lexer } = this;
  // O tópico `- J. Silva` já vai com a primeira linha lida como texto, e a leitura da numerada não a toma.
  const blockTokens = (md: string, tokens: Token[]) => {
    const texto = comecaComLetra(md) && this.text(md);
    if (!texto) return lexer.blockTokens(md, tokens);
    const naFila = lexer.inlineQueue.at(-1);
    const lidos = lexer.blockTokens(md.slice(texto.raw.length), [...tokens, texto]);
    // O marked tira 4 espaços das linhas que continuam o texto. O `raw` ainda os tem, e a marcação sai da fila.
    texto.text = texto.raw.replace(/\n\s*$/, "");
    if (naFila) naFila.src = texto.text;
    return lidos;
  };
  const doItem = Object.create(lexer, { blockTokens: { value: blockTokens } });
  const lista = lerNoItem(true, () => Tokenizer.prototype.list.call(Object.create(this, { lexer: { value: doItem } }), src));
  const ultimo = lista?.items.at(-1);
  if (ultimo) ultimo.raw = comCaixaNoFim(ultimo.raw, " ");
  return lista;
}

type EscritaDeTexto = (texto: string, no: JSONContent, pai?: JSONContent) => string;

/**
 * Troca o escape de texto do gerenciador de Markdown do TipTap pelo `escaparTexto`.
 *
 * O @tiptap/markdown não tem opção para isso: o escape fica no método privado
 * `encodeTextForMarkdown(texto, nó, pai)`. Este é o único lugar que mexe nele. Se o TipTap mudar o
 * método, isto falha alto (e os testes de conhecimentoMarkdown.test.ts também).
 *
 * E tira do `serialize` a marca dos links: é por ele que sai todo Markdown, da nota inteira ou de um pedaço.
 * E ensina ao marked do gerenciador, que é só dele, os itens vazios e a definição repetida.
 */
export function comEscapesDoFlow<T extends MarkdownManager>(gerente: T): T {
  const privado = gerente as unknown as { encodeTextForMarkdown?: EscritaDeTexto };
  const doTipTap = privado.encodeTextForMarkdown;
  if (typeof doTipTap !== "function") {
    throw new Error("@tiptap/markdown mudou: sem encodeTextForMarkdown para trocar (ver editor/escapes.ts).");
  }
  privado.encodeTextForMarkdown = function (texto, no, pai) {
    // Em código o TipTap devolve o texto como está. A sonda pergunta a ele se é código, sem copiar a
    // regra dele (marca `code` ou pai `codeBlock`).
    if (doTipTap.call(this, "*", no, pai) === "*") return texto;
    const realce = (no.marks ?? []).some((marca) => marca.type === "highlight");
    return escaparTexto(texto, pai?.type, realce);
  };
  gerente.instance.use({
    extensions: [LISTA_COM_ITEM_VAZIO, DEFINICAO_REPETIDA, BLOCO_ANTES_DO_NUMERO],
    tokenizer: { list: lerLista, blockquote: lerCitacao },
  });
  // Por aqui o TipTap lê só o que está embaixo de uma tarefa emendada em tópicos.
  gerente.instance.lexer = (src) => lerNoItem(true, () => Lexer.lex(src, gerente.instance.defaults));
  const escrever = gerente.serialize.bind(gerente);
  gerente.serialize = (no) => terminar(escrever(no));
  return gerente;
}
