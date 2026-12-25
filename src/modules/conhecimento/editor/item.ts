import type { JSONContent, MarkdownRendererHelpers, RenderContext } from "@tiptap/core";
import { Lexer } from "marked";
import { ALINHAMENTO_DE_TABELA, MARCA_DO_LINK, comecaComLetra, escaparMarcador } from "./escapes";
import { HTML_SAI_DA_LISTA, juntaAoUltimoItem } from "./numerada";

// A escrita do item de lista (tópico, numerada, tarefa). O TipTap cola cada bloco no de cima, e o Markdown lê
// muitos deles como continuação: o `---` faz do texto um título, a tabela entra na citação, o HTML engole tudo.
// Aqui vai uma linha em branco no meio, e só onde colar mudaria o sentido: o resto sai como sempre saiu.

export function paragrafoVazio(no: JSONContent | undefined): boolean {
  return no?.type === "paragraph" && !no.content?.length;
}

const ehCitacao = ({ type }: JSONContent) => type === "blockquote" || type === "destaque";

const REGRAS = Lexer.rules.block;

/** A linha começa outro bloco mesmo colada num parágrafo (`> `, `- `, `1. `, `#`, cerca, `---`, <aside>). */
const interrompe = (linha: string) => REGRAS.normal.paragraph.exec(`a\n${linha}\n`)?.[0] === "a";

type Cru = "tabela" | "html" | "def" | "rodape" | "texto";

/** O que há num bloco de Markdown cru. */
function tipoDoCru(md: string): Cru {
  if (/^ {0,3}\[\^[^\]\s]+\]:/.test(md)) return "rodape";
  if (REGRAS.gfm.html.test(md)) return "html";
  if (REGRAS.gfm.table.test(md)) return "tabela";
  return REGRAS.gfm.def.test(md) ? "def" : "texto";
}

/** O HTML vai até a próxima linha em branco, menos o comentário e as marcas que têm fim, como <pre>. */
const htmlAberto = (md: string) => !!REGRAS.gfm.html.exec(`${md}\na`)?.[0].endsWith("\na");

const SEM_TEXTO = new Set(["codeBlock", "heading", "horizontalRule"]);

/** A última linha ainda tem 4 espaços depois do recuo do item: embaixo dela, o marked termina a lista de tópicos. */
const TERMINA_FUNDA = /(?:^|\n) {6}[^\n]*$/;

/** No fim da citação ou da lista não sobra texto que a linha de baixo continuaria. */
function terminaFechado(no: JSONContent, md: string): boolean {
  const ultimo = no.content?.at(-1);
  if (no.type === "bulletList" || no.type === "taskList") {
    const fim = ultimo?.content?.at(-1);
    return SEM_TEXTO.has(fim?.type ?? "") || (no.type === "taskList" && paragrafoVazio(fim)) || TERMINA_FUNDA.test(md);
  }
  return ultimo?.type === "codeBlock" || (!!ultimo && ehCitacao(ultimo) && terminaFechado(ultimo, ""));
}

/** Uma lista de tarefas logo embaixo de uma de tópicos: o marked lê as duas como uma só. */
const emendaEmTopicos = (acima: JSONContent | undefined, bloco: JSONContent) =>
  bloco.type === "taskList" && acima?.type === "bulletList";

/** Onde está a lista que se escreve agora. O item não sabe, então quem escreve o de fora diz. */
let lugarDaLista = {
  /** Num tópico, e no que está dentro dele, o marked confere cada linha do texto; fora, só as que interrompem um parágrafo. */
  porLinha: false,
  /** Emendada nos tópicos de cima, a tarefa é lida em duas partes: a linha dela, e o resto como outro texto. */
  emendada: false,
};

/** O Markdown de um bloco, embaixo de `acima`. */
export function escreverBloco(
  bloco: JSONContent,
  i: number,
  h: MarkdownRendererHelpers,
  acima: JSONContent | undefined,
  porLinha = false,
): string {
  const deFora = lugarDaLista;
  const emendada = emendaEmTopicos(acima, bloco);
  lugarDaLista = { porLinha: porLinha && !emendada, emendada };
  try {
    return h.renderChild?.(bloco, i) ?? h.renderChildren([bloco]);
  } finally {
    lugarDaLista = deFora;
  }
}

/** O que há acima do bloco no item, além daquele em que ele seria colado. */
type Lugar = {
  lista: "bulletList" | "orderedList" | "taskList";
  /** Só o texto do item, com as imagens dele. */
  noTexto: boolean;
  /** O texto de um tópico começa com uma letra (`- J. Silva`): a linha de letra colada nele também é texto. */
  comLetra: boolean;
  porLinha: boolean;
  /** Um `---` colado faria um título: a linha de cima ainda é de um parágrafo. */
  sublinha: boolean;
  /** O bloco de cima é uma lista de tarefas emendada numa de tópicos. */
  emendada: boolean;
  /** Embaixo de uma citação, o texto que vem depois dela. Com espaços na frente, ele a poria na sublista de cima. */
  depois: string;
};

/** Embaixo de um texto. A leitura da tarefa e a da numerada têm regras próprias para as linhas do texto do item. */
function cabeNoTexto(tipo: string, md: string, cru: Cru | null, { lista, noTexto, porLinha }: Lugar): boolean {
  const linha = md.split("\n", 1)[0];
  // O marked também toma por tabela, e separa do texto, um HTML de uma linha com um `---` embaixo.
  if (cru === "tabela" || (cru && !noTexto && REGRAS.gfm.table.test(md))) return true;
  if (cru === "def" || (cru && noTexto && lista === "orderedList")) return false;
  if (interrompe(linha)) return true;
  if (noTexto && lista === "taskList") return tipo === "orderedList" || cru === "rodape";
  return porLinha;
}

/** Colado embaixo de `acima`, o bloco continua sendo outro bloco, e o de cima não muda? */
function cabeColado(acima: JSONContent, mdDeCima: string, abaixo: JSONContent, md: string, lugar: Lugar): boolean {
  const tipo = abaixo.type ?? "";
  if (tipo === "paragraph" || (tipo === "horizontalRule" && lugar.sublinha)) return false;
  // Dentro de uma numerada, a linha com número é sempre um item.
  if (tipo === "orderedList" && lugar.lista === "orderedList") return acima.type !== "orderedList";

  const linha = md.split("\n", 1)[0];
  const cru = tipo === "markdownCru" ? tipoDoCru(md) : null;
  const deCima = acima.type === "markdownCru" ? tipoDoCru(mdDeCima) : null;
  const comLetras = tipo === "orderedList" && comecaComLetra(linha);

  if (SEM_TEXTO.has(acima.type ?? "")) return true;
  if (acima.type === "fraseCitada") return !cru;
  if (acima.type === "paragraph" || acima.type === "image" || deCima === "texto") {
    if (cru === "texto") {
      if (!lugar.noTexto) return false;
      // Uma fórmula ($$) embaixo de uma numerada, ou o que sobrou de uma tabela embaixo de uma tarefa.
      if (lugar.lista === "orderedList") return !juntaAoUltimoItem("1. a", linha);
      return lugar.lista === "taskList" && ALINHAMENTO_DE_TABELA.test(linha);
    }
    if (tipo === "image" || tipo === "fraseCitada") return !deCima;
    if (comLetras && lugar.comLetra) return false;
    return cabeNoTexto(tipo, md, cru, lugar);
  }
  if (tipo === "fraseCitada") return false;

  if (deCima === "tabela") return interrompe(linha);
  if (deCima) return deCima !== "html" || !htmlAberto(mdDeCima);
  if (ehCitacao(acima)) {
    return !linha.startsWith(">") && (terminaFechado(acima, mdDeCima) || interrompe(linha));
  }
  if (acima.type === "orderedList") return tipo !== "orderedList" && !juntaAoUltimoItem(mdDeCima, md + lugar.depois, true);
  if (terminaFechado(acima, mdDeCima)) return true;
  if (acima.type === "bulletList" || lugar.emendada) {
    return cru ? HTML_SAI_DA_LISTA.test(linha) : tipo !== "image" && !comLetras;
  }
  return true; // a lista de tarefas: quem lê é o TipTap, que para na primeira linha com menos recuo
}

/** O `---` embaixo deste bloco faria um título? A nota de rodapé e a lista de letras só continuam o texto de cima. */
function sublinhaDepois({ type }: JSONContent, md: string, continua: boolean): boolean {
  const cru = type === "markdownCru" ? tipoDoCru(md) : null;
  if (type === "paragraph" || type === "image" || type === "fraseCitada" || cru === "texto") return true;
  return continua && (cru === "rodape" || (type === "orderedList" && comecaComLetra(md)));
}

/** As linhas depois da primeira que a leitura da numerada tomaria por item saem com a barra. */
const escaparLinhas = (md: string) => md.split("\n").map((linha, i) => (i ? escaparMarcador(linha) : linha)).join("\n");

/** O primeiro bloco depois das citações, se é um texto. */
function textoDepois(blocos: JSONContent[]): JSONContent | undefined {
  const bloco = blocos.find((b) => !ehCitacao(b) && !paragrafoVazio(b));
  return bloco?.type === "paragraph" || bloco?.type === "markdownCru" ? bloco : undefined;
}

/** O texto do item é só uma citação (`- ![[Nome]]`): a leitura dela leva junto as linhas em branco de baixo. */
const SO_CITACAO = new RegExp(`^\\S+ !${MARCA_DO_LINK}\\[\\[[^[\\]]*\\]\\][ \\t]*$`);

/**
 * O item inteiro: a linha do marcador, que já vem pronta, e os blocos embaixo dela, no recuo da largura do marcador.
 * O parágrafo vazio sozinho não volta se houver outro tipo de bloco depois dele, e o que fica embaixo de uma citação,
 * para a pessoa continuar, não é conteúdo.
 */
export function escreverItem(cabeca: string, item: JSONContent, h: MarkdownRendererHelpers, ctx: RenderContext): string {
  const lista = ctx.parentType as Lugar["lista"];
  const recuo = " ".repeat(/^\S+ /.exec(cabeca)?.[0].length ?? 2);
  const [texto, ...blocos] = item.content ?? [];
  const temCitacao = blocos.some((bloco) => bloco.type === "fraseCitada");

  const comLetra = lista === "bulletList" && comecaComLetra(cabeca.slice(2));
  let saida = comLetra ? cabeca : escaparLinhas(cabeca);
  /** O marcador sozinho na linha. A tarefa sem texto tem o [ ]. */
  const soMarcador = lista !== "taskList" && /^\S+ $/.test(cabeca);
  /** O bloco não tem em cima um texto que ele possa continuar. */
  let semTextoEmCima = soMarcador || lugarDaLista.emendada;
  let [acima, mdDeCima] = [texto, ""];
  const lugar: Lugar = {
    lista,
    noTexto: !semTextoEmCima,
    comLetra,
    porLinha: lugarDaLista.porLinha || lista === "bulletList",
    sublinha: !soMarcador && lista !== "taskList",
    emendada: false,
    depois: "",
  };
  blocos.forEach((bloco, i) => {
    const vazio = paragrafoVazio(bloco);
    const sozinho = !paragrafoVazio(acima) && (blocos[i + 1] ?? bloco).type !== "paragraph";
    // Num tópico, a leitura faz das linhas em branco o primeiro vazio, menos depois de uma citação, ou entre as
    // tarefas (quem as lê é o TipTap) e outro bloco.
    const entreTarefas = acima?.type === "taskList" && !lugar.emendada && !!blocos[i + 1];
    const nasLinhas = lista === "bulletList" && !entreTarefas && !(i === 0 && SO_CITACAO.test(cabeca));
    let md = vazio && !nasLinhas ? "&nbsp;" : escreverBloco(bloco, i + 1, h, acima, lugar.porLinha);
    if (bloco.type === "paragraph" && (lista === "orderedList" || lugar.porLinha)) md = escaparLinhas(md);
    if (vazio ? temCitacao || sozinho : md.trim() === "") return;

    const seguinte = ehCitacao(bloco) && acima.type === "orderedList" ? textoDepois(blocos.slice(i + 1)) : undefined;
    lugar.depois = seguinte ? `\n\n${escreverBloco(seguinte, i + 2, h, bloco)}` : "";
    const colado = semTextoEmCima ? bloco.type !== "paragraph" : cabeColado(acima, mdDeCima, bloco, md, lugar);
    // Um parágrafo embaixo do marcador sozinho seria o texto do item.
    if (soMarcador && semTextoEmCima && !colado) saida += "&nbsp;";
    saida += (colado ? "\n" : "\n\n") + md.split("\n").map((linha) => recuo + linha).join("\n");

    lugar.sublinha = sublinhaDepois(bloco, md, colado && lugar.sublinha && acima.type !== "fraseCitada");
    lugar.noTexto &&= colado && bloco.type === "image";
    lugar.porLinha &&= bloco.type !== "bulletList"; // depois de uma sublista de tópicos, o marked volta à regra de fora
    lugar.emendada = emendaEmTopicos(acima, bloco);
    semTextoEmCima = false;
    [acima, mdDeCima] = [bloco, md];
  });
  // O marked não lê como lista a que começa com "- " e mais nada na linha.
  const marcadorSozinho = lista === "bulletList" && (ctx.index === 0 || temCitacao);
  return marcadorSozinho ? saida.replace(/^- (?=\n|$)/, "-") : saida;
}
