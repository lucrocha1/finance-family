import { Extension, InputRule } from "@tiptap/core";
import type { Node as NoDoTexto } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Suggestion } from "@tiptap/suggestion";
import { FilePlus2 } from "lucide-react";
import type { ReactNode } from "react";
import { filtrarPorTitulo, normalizarTitulo } from "../lib/links";
import { TIPO_LABEL } from "../lib/nomes";
import type { PaginaResumo } from "../lib/tipos";
import type { PonteDaSugestao } from "./ponteDaSugestao";
import { tituloDeLink } from "./RegrasDoTexto";

// Links entre páginas (desenho, "A página" › Links): `[[` abre a busca por título; no texto, o link com
// destino é ciano e o sem destino fica apagado e pontilhado (chamada 6); clicar abre; parar o mouse mostra
// a prévia.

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

/** Até 8 páginas pelo título (sem acento) e, por último, "Criar «q»" quando nenhum título bate exato. */
export function sugerirLinks(paginas: PaginaResumo[], consulta: string): ItemDeLink[] {
  if (!consultaDeLink(consulta)) return [];
  // `]`, `|`, `#`, `^`: a pessoa está escrevendo o link à mão (texto mostrado, âncora); a busca sai.
  if (/[[\]|#^]/.test(consulta)) return [];
  const achadas: ItemDeLink[] = filtrarPorTitulo(paginas, consulta)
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
  return (
    <>
      <span className="flex-1 truncate">{item.pagina.title}</span>
      <span className="shrink-0 text-[11px] text-muted-foreground">{TIPO_LABEL[item.pagina.kind]}</span>
    </>
  );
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
        new InputRule({
          find: LINK_DIGITADO,
          handler: ({ state, range, match }) => {
            const titulo = tituloDeLink(match[1]);
            if (!titulo) return null;
            const texto = match[3] == null ? null : match[3].replace(/\|/g, "");
            const link = state.schema.nodes.wikiLink.create({ titulo, ancora: match[2] ?? null, texto });
            state.tr.replaceWith(range.from, range.to, link);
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
            editor
              .chain()
              .focus()
              .insertContentAt(range, { type: "wikiLink", attrs: { titulo, ancora: null, texto: null } })
              .run();
          },
          render: ponte.render,
        }),
      ];
    },
  });
}

// --- O link no texto: cor pelo destino, clique e prévia ---

const COM_DESTINO = "cursor-pointer text-data underline-offset-2 hover:underline";
const SEM_DESTINO = "cursor-pointer text-data/60 underline decoration-dashed underline-offset-2";

export const chaveDosLinks = new PluginKey<DecorationSet>("linksNoTexto");

function marcarLinks(doc: NoDoTexto, temDestino: (titulo: string) => boolean): DecorationSet {
  const marcas: Decoration[] = [];
  doc.descendants((no, pos) => {
    if (no.type.name !== "wikiLink") return true;
    const destino = temDestino(no.attrs.titulo ?? "");
    marcas.push(
      Decoration.node(pos, pos + no.nodeSize, {
        class: destino ? COM_DESTINO : SEM_DESTINO,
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
