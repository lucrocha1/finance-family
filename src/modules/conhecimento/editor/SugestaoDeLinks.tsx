import { Extension, InputRule, type Range } from "@tiptap/core";
import type { Node as NoDoTexto } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Suggestion } from "@tiptap/suggestion";
import { FilePlus2 } from "lucide-react";
import type { ReactNode } from "react";
import { filtrarPorTitulo, normalizarTitulo, semAcento } from "../lib/links";
import { TIPO_LABEL } from "../lib/nomes";
import type { PaginaResumo } from "../lib/tipos";
import { lerLinhaDeCitacao } from "./FraseCitada";
import type { PonteDaSugestao } from "./ponteDaSugestao";
import { tituloDeLink } from "./RegrasDoTexto";

// Links entre páginas (desenho, "A página" › Links): `[[` abre a busca por título; no texto, o link com
// destino é ciano e o sem destino fica apagado e pontilhado (chamada 6); clicar abre; parar o mouse mostra
// a prévia. Escolher uma frase na busca, ou digitar `![[Nome]]` numa linha vazia, põe a frase inteira
// (desenho de Livros e Frases, chamadas 3 e 4).

export type ItemDeLink = { tipo: "pagina"; pagina: PaginaResumo } | { tipo: "criar"; titulo: string };

const LIMITE = 8;

/**
 * A busca do `[[` vale enquanto o que vem depois dele parece um título: até 80 caracteres, numa linha, sem
 * `]]` fechando. Mais que isso é um `[[` esquecido no meio do texto (ou "Use [[ para criar links"): a
 * busca sai, e nada do texto vira link.
 */
export const CONSULTA_MAXIMA = 80;

export function consultaDeLink(consulta: string): boolean {
  return consulta.length <= CONSULTA_MAXIMA && !/[\r\n]/.test(consulta) && !consulta.includes("]]");
}

const numaLinha = (t: string) => t.replace(/\s+/g, " ").trim();

/**
 * Até 8 páginas pelo título (sem acento), as frases achadas pelo texto delas e, por último, "Criar «q»" quando
 * nenhum título bate exato.
 */
export function sugerirLinks(paginas: PaginaResumo[], consulta: string): ItemDeLink[] {
  if (!consultaDeLink(consulta)) return [];
  // `]`, `|`, `#`, `^`: a pessoa está escrevendo o link à mão (texto mostrado, âncora); a busca sai.
  if (/[[\]|#^]/.test(consulta)) return [];
  const peloTitulo = filtrarPorTitulo(paginas, consulta);
  const busca = semAcento(consulta.trim());
  const pelaFrase = paginas.filter(
    (p) => p.kind === "frase" && !peloTitulo.includes(p) && semAcento(numaLinha(p.quote ?? "")).includes(busca),
  );
  const achadas: ItemDeLink[] = [...peloTitulo, ...pelaFrase]
    .slice(0, LIMITE)
    .map((pagina) => ({ tipo: "pagina", pagina }));
  const titulo = tituloDeLink(consulta);
  const existe = paginas.some((p) => normalizarTitulo(p.title) === normalizarTitulo(titulo));
  return titulo && !existe ? [...achadas, { tipo: "criar", titulo }] : achadas;
}

export const chaveDoItemDeLink = (item: ItemDeLink) => (item.tipo === "pagina" ? item.pagina.id : `criar:${item.titulo}`);

export function desenharLink(item: ItemDeLink): ReactNode {
  if (item.tipo === "criar") {
    return (
      <>
        <FilePlus2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="flex-1 truncate text-muted-foreground">Criar «{item.titulo}»</span>
      </>
    );
  }
  const { kind, title, quote } = item.pagina;
  return (
    <>
      <span className="flex-1 truncate">{kind === "frase" && quote ? numaLinha(quote) : title}</span>
      <span className="shrink-0 text-[11px] text-muted-foreground">{TIPO_LABEL[kind]}</span>
    </>
  );
}

// --- A frase inteira: onde cabe e como entra ---

/**
 * O que há no parágrafo antes e depois de um trecho. Cada posição é um caractere (a quebra de linha é \n; um
 * link, um sinal qualquer), então a conta no texto vale como posição.
 */
function emVolta(doc: NoDoTexto, { from, to }: Range) {
  const $de = doc.resolve(from);
  const texto = $de.parent.textBetween(0, $de.parent.content.size, null, (no) =>
    no.type.name === "hardBreak" ? "\n" : "\uFFFC",
  );
  return { antes: texto.slice(0, $de.parentOffset), depois: texto.slice(to - $de.start()) };
}

/** O que fica em cima da frase. O "!" digitado para citar sai junto; o de uma palavra ("Olha!") fica. */
const emCima = (antes: string) => antes.replace(/(^|\s)!$/, "$1").trimEnd();

/** Na linha (um parágrafo tem várias, com Shift+Enter) só há o trecho e, antes dele, `exceto`. */
function sozinhoNaLinha(doc: NoDoTexto, trecho: Range, exceto = ""): boolean {
  const { antes, depois } = emVolta(doc, trecho);
  return antes.slice(antes.lastIndexOf("\n") + 1).trim() === exceto && depois.split("\n", 1)[0].trim() === "";
}

/**
 * A frase inteira é um bloco e parte o parágrafo onde entra. Não cabe em título nem na linha do marcador de um
 * item de lista, onde o Markdown a leria como "!" e link: ali só abaixo do texto do item.
 */
export function cabeFraseInteira(state: EditorState, de: number): boolean {
  const $de = state.doc.resolve(de);
  if ($de.parent.type.name !== "paragraph") return false;
  const naLinhaDoMarcador = ["listItem", "taskItem"].includes($de.node(-1).type.name) && $de.index(-1) === 0;
  return !naLinhaDoMarcador || emCima(emVolta(state.doc, { from: de, to: de }).antes) !== "";
}

/** Troca o trecho pela frase inteira: o texto de antes em cima, e o de depois num parágrafo embaixo, com o cursor. */
function inserirFraseInteira(tr: Transaction, trecho: Range, attrs: Record<string, unknown>): true {
  const $de = tr.doc.resolve(trecho.from);
  const paragrafo = $de.parent;
  const { antes, depois } = emVolta(tr.doc, trecho);
  const cima = paragrafo.cut(0, emCima(antes).length);
  const baixo = paragrafo.cut(paragrafo.content.size - depois.trimStart().length);
  const blocos = [tr.doc.type.schema.nodes.fraseCitada.create(attrs), baixo];
  if (cima.content.size > 0) blocos.unshift(cima);
  tr.replaceWith($de.before(), $de.after(), blocos);
  const fim = $de.before() + blocos.reduce((soma, bloco) => soma + bloco.nodeSize, 0);
  tr.setSelection(TextSelection.create(tr.doc, fim - baixo.nodeSize + 1)).scrollIntoView();
  return true;
}

/** O link digitado com o nome que uma página pode ter, ou null se não sobra nome. */
function atributosDigitados(titulo: string, ancora?: string | null, texto?: string | null) {
  const limpo = tituloDeLink(titulo);
  return limpo ? { titulo: limpo, ancora: ancora ?? null, texto: texto?.replace(/\|/g, "") ?? null } : null;
}

/** `![[Nome]]` ocupando a linha até o cursor (a mesma regra da leitura do Markdown), ao fechar os `]]`. */
function citacaoDigitada(texto: string) {
  const inicio = texto.lastIndexOf("\n") + 1;
  const linha = texto.slice(inicio);
  const lida = linha.endsWith("]]") ? lerLinhaDeCitacao(linha) : null;
  return lida && { index: inicio, text: linha, data: lida.attrs };
}

/** `[[Título]]`, `[[Título#Seção]]`, `[[Título|texto]]` digitados inteiros viram link ao fechar os `]]`. */
const LINK_DIGITADO = /\[\[([^[\]|#^\n]+)([#^][^[\]|\n]*)?(?:\|([^[\]\n]*))?\]\]$/;

type OpcoesDaSugestao = {
  ponte: PonteDaSugestao<ItemDeLink>;
  paginas: () => PaginaResumo[];
  paginaId: string;
};

export function sugestaoDeLinks({ ponte, paginas, paginaId }: OpcoesDaSugestao) {
  return Extension.create({
    name: "sugestaoDeLinks",

    addInputRules() {
      return [
        // Antes da regra do link, que também casaria com o fim de `![[Nome]]`.
        new InputRule({
          find: citacaoDigitada,
          handler: ({ state, range, match }) => {
            const { titulo, ancora, texto } = match.data ?? {};
            const attrs = atributosDigitados(titulo, ancora, texto);
            if (!attrs || !cabeFraseInteira(state, range.from) || !sozinhoNaLinha(state.doc, range)) return null;
            inserirFraseInteira(state.tr, range, attrs);
          },
        }),
        new InputRule({
          find: LINK_DIGITADO,
          handler: ({ state, range, match }) => {
            const attrs = atributosDigitados(match[1], match[2], match[3]);
            if (!attrs) return null;
            state.tr.replaceWith(range.from, range.to, state.schema.nodes.wikiLink.create(attrs));
          },
        }),
      ];
    },

    addProseMirrorPlugins() {
      return [
        Suggestion<ItemDeLink, ItemDeLink>({
          editor: this.editor,
          pluginKey: new PluginKey("sugestaoDeLinks"),
          char: "[[",
          allowSpaces: true,
          allowedPrefixes: null,
          allow: ({ state, range }) => {
            const $de = state.doc.resolve(range.from);
            return !$de.parent.type.spec.code && !$de.marks().some((m) => m.type.spec.code);
          },
          shouldShow: ({ query, transaction }) => ponte.podeMostrar(query, transaction, consultaDeLink(query)),
          items: ({ query }) =>
            sugerirLinks(
              paginas().filter((p) => p.id !== paginaId),
              query,
            ),
          command: ({ editor, range, props }) => {
            const titulo = props.tipo === "pagina" ? props.pagina.title : props.titulo;
            const attrs = { titulo, ancora: null, texto: null };
            const frase = props.tipo === "pagina" && props.pagina.kind === "frase";
            // "!" e link sozinhos na linha são a citação: com o "!" já ali, qualquer página entra como bloco. A
            // que ainda não existe, não: o bloco dela não teria onde clicar para criar.
            const citar = frase || (props.tipo === "pagina" && sozinhoNaLinha(editor.state.doc, range, "!"));
            const inteira = citar && cabeFraseInteira(editor.state, range.from);
            editor
              .chain()
              .focus()
              .command(({ tr, commands }) =>
                inteira
                  ? inserirFraseInteira(tr, range, attrs)
                  : commands.insertContentAt(range, { type: "wikiLink", attrs }),
              )
              .run();
          },
          render: ponte.render,
        }),
      ];
    },
  });
}

// --- O link no texto: cor pelo destino, clique e prévia ---

export const COR_COM_DESTINO = "text-data underline-offset-2 hover:underline";
export const COR_SEM_DESTINO = "text-data/60 underline decoration-dashed underline-offset-2";

export const chaveDosLinks = new PluginKey<DecorationSet>("linksNoTexto");

function marcarLinks(doc: NoDoTexto, temDestino: (titulo: string) => boolean): DecorationSet {
  const marcas: Decoration[] = [];
  doc.descendants((no, pos) => {
    if (no.type.name !== "wikiLink") return true;
    const destino = temDestino(no.attrs.titulo ?? "");
    marcas.push(
      Decoration.node(pos, pos + no.nodeSize, {
        class: `cursor-pointer ${destino ? COR_COM_DESTINO : COR_SEM_DESTINO}`,
        "data-destino": destino ? "sim" : "nao",
      }),
    );
    return false;
  });
  return DecorationSet.create(doc, marcas);
}

const linkDe = (alvo: EventTarget | null): HTMLElement | null =>
  alvo instanceof Element ? (alvo.closest("[data-wiki-link]") as HTMLElement | null) : null;

const tituloDe = (link: HTMLElement) => (link.getAttribute("data-titulo") ?? "").trim();

type OpcoesDosLinks = {
  temDestino: (titulo: string) => boolean;
  abrir: (titulo: string) => void;
  mostrarPrevia: (titulo: string, link: HTMLElement) => void;
  esconderPrevia: () => void;
};

/** Pintar o link pelo destino (a página existe?), abrir no clique e, parado 400 ms, mostrar a prévia. */
export function linksNoTexto({ temDestino, abrir, mostrarPrevia, esconderPrevia }: OpcoesDosLinks) {
  return Extension.create({
    name: "linksNoTexto",

    addProseMirrorPlugins() {
      let espera: ReturnType<typeof setTimeout> | undefined;
      let sobre: HTMLElement | null = null;
      const largar = () => {
        clearTimeout(espera);
        espera = undefined;
        if (sobre) esconderPrevia();
        sobre = null;
      };
      const temMouse = () => !window.matchMedia?.("(hover: none)").matches;

      return [
        new Plugin<DecorationSet>({
          key: chaveDosLinks,
          state: {
            init: (_, state) => marcarLinks(state.doc, temDestino),
            // Recalcula quando o texto muda ou quando as páginas mudam (meta da tela).
            apply: (tr, marcas, _antes, depois) =>
              tr.docChanged || tr.getMeta(chaveDosLinks) ? marcarLinks(depois.doc, temDestino) : marcas,
          },
          props: {
            decorations: (state) => chaveDosLinks.getState(state),
            handleDOMEvents: {
              click: (_view, evento) => {
                const link = linkDe(evento.target);
                if (!link) return false;
                largar();
                evento.preventDefault();
                abrir(tituloDe(link));
                return true;
              },
              mouseover: (_view, evento) => {
                const link = linkDe(evento.target);
                if (link === sobre) return false;
                largar();
                if (!link || !temMouse()) return false;
                sobre = link;
                espera = setTimeout(() => mostrarPrevia(tituloDe(link), link), 400);
                return false;
              },
              mouseout: (_view, evento) => {
                const para = evento.relatedTarget;
                if (sobre && !(para instanceof Node && sobre.contains(para))) largar();
                return false;
              },
            },
          },
          view: () => ({ destroy: largar }),
        }),
      ];
    },
  });
}
