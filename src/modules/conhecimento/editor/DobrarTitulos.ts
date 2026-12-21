import { Extension } from "@tiptap/core";
import type { Node as NoDoTexto } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

// Títulos que abrem e fecham (desenho, chamada 8): os próprios títulos do Markdown. Fechar um título
// esconde, só na tela (decoração), os blocos até o próximo título do mesmo nível ou maior. O que está
// fechado fica no aparelho, por página, pelo índice do título: o mesmo índice de `titulosDoTexto`
// (títulos de nível 1 a 3, no primeiro nível do texto, sem os vazios), que a lateral "Nesta nota" usa.

export const chaveDasDobras = (paginaId: string) => `flow.conhecimento.dobras.${paginaId}`;

type Titulo = { pos: number; no: NoDoTexto; nivel: number };

/** Os títulos que abrem e fecham, na ordem: o índice de cada um é a posição nesta lista. */
export function titulosQueDobram(doc: NoDoTexto): Titulo[] {
  const titulos: Titulo[] = [];
  doc.forEach((no, pos) => {
    if (no.type.name === "heading" && no.attrs.level <= 3 && no.childCount > 0) {
      titulos.push({ pos, no, nivel: no.attrs.level });
    }
  });
  return titulos;
}

/** O que o título esconde: do fim dele até o próximo título do mesmo nível ou maior (ou o fim do texto). */
function secao(doc: NoDoTexto, t: Titulo): { de: number; ate: number } {
  const de = t.pos + t.no.nodeSize;
  let ate = doc.content.size;
  doc.forEach((no, pos) => {
    if (pos >= de && pos < ate && no.type.name === "heading" && no.attrs.level <= t.nivel) ate = pos;
  });
  return { de, ate };
}

type Acao = { alternar: number } | { abrir: number[] };
const chave = new PluginKey<number[]>("dobrarTitulos");

function lerDobras(chaveLocal: string): number[] {
  try {
    const lido: unknown = JSON.parse(localStorage.getItem(chaveLocal) ?? "[]");
    return Array.isArray(lido) ? lido.filter((i): i is number => Number.isInteger(i)) : [];
  } catch {
    return [];
  }
}

function gravarDobras(chaveLocal: string, indices: number[]) {
  try {
    if (indices.length) localStorage.setItem(chaveLocal, JSON.stringify(indices));
    else localStorage.removeItem(chaveLocal);
  } catch {
    // sem armazenamento (modo privado cheio): só não lembra
  }
}

/** Os títulos fechados (posições) que escondem a posição `pos`. */
function quemEsconde(doc: NoDoTexto, fechados: number[], pos: number): number[] {
  return titulosQueDobram(doc)
    .filter((t) => fechados.includes(t.pos))
    .filter((t) => {
      const { de, ate } = secao(doc, t);
      return pos >= de && pos < ate;
    })
    .map((t) => t.pos);
}

/** As posições que ainda são títulos que dobram, sem repetir. */
function soTitulos(doc: NoDoTexto, posicoes: number[]): number[] {
  const validos = new Set(titulosQueDobram(doc).map((t) => t.pos));
  return Array.from(new Set(posicoes)).filter((p) => validos.has(p));
}

function indicesFechados(state: EditorState): number[] {
  const fechados = chave.getState(state) ?? [];
  return titulosQueDobram(state.doc).flatMap((t, i) => (fechados.includes(t.pos) ? [i] : []));
}

/** Abre ou fecha o título em `pos`. Fechando com o cursor dentro da seção, o cursor vai para o título. */
export function alternarTitulo(view: EditorView, pos: number) {
  const { state } = view;
  const titulo = titulosQueDobram(state.doc).find((t) => t.pos === pos);
  if (!titulo) return;
  const tr = state.tr.setMeta(chave, { alternar: pos } satisfies Acao);
  if (!(chave.getState(state) ?? []).includes(pos)) {
    const { de, ate } = secao(state.doc, titulo);
    const { from } = state.selection;
    if (from >= de && from < ate) tr.setSelection(TextSelection.create(state.doc, de - 1));
  }
  view.dispatch(tr);
}

/** Abre o título de índice `indice` e os títulos fechados que o escondem. Devolve a posição dele. */
export function abrirTitulo(view: EditorView, indice: number): number | null {
  const { state } = view;
  const titulo = titulosQueDobram(state.doc)[indice];
  if (!titulo) return null;
  const fechados = chave.getState(state) ?? [];
  const abrir = [titulo.pos, ...quemEsconde(state.doc, fechados, titulo.pos)].filter((p) => fechados.includes(p));
  if (abrir.length) view.dispatch(state.tr.setMeta(chave, { abrir } satisfies Acao));
  return titulo.pos;
}

const SVG = "http://www.w3.org/2000/svg";

/** A seta do título (como no mockup): aponta para a direita fechada e para baixo aberta. */
function seta(view: EditorView, getPos: () => number | undefined, fechado: boolean): HTMLElement {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.contentEditable = "false";
  botao.className =
    "mr-1.5 inline-flex size-5 items-center justify-center rounded-sm align-[-0.15em] text-faint hover:bg-white/5 hover:text-muted-foreground";
  botao.setAttribute("aria-expanded", String(!fechado));
  botao.setAttribute("aria-label", fechado ? "Abrir seção" : "Fechar seção");

  const icone = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2.4",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: `transition-transform motion-reduce:transition-none${fechado ? "" : " rotate-90"}`,
  })) {
    icone.setAttribute(k, v);
  }
  const caminho = document.createElementNS(SVG, "path");
  caminho.setAttribute("d", "m9 18 6-6-6-6");
  icone.appendChild(caminho);
  botao.appendChild(icone);

  // Sem mexer no cursor nem no foco: o clique só abre ou fecha.
  botao.addEventListener("mousedown", (e) => e.preventDefault());
  botao.addEventListener("click", (e) => {
    e.preventDefault();
    const p = getPos();
    if (p != null) alternarTitulo(view, p - 1);
  });
  return botao;
}

function decoracoes(state: EditorState): DecorationSet {
  const fechados = chave.getState(state) ?? [];
  const lista: Decoration[] = [];
  for (const t of titulosQueDobram(state.doc)) {
    const fechado = fechados.includes(t.pos);
    lista.push(
      Decoration.widget(t.pos + 1, (view, getPos) => seta(view, getPos, fechado), {
        side: -1,
        key: `dobra-${fechado ? "fechada" : "aberta"}`,
        ignoreSelection: true,
        stopEvent: () => true,
      }),
    );
    if (!fechado) continue;
    lista.push(Decoration.node(t.pos, t.pos + t.no.nodeSize, { "data-fechado": "" }));
    const { de, ate } = secao(state.doc, t);
    state.doc.forEach((no, pos) => {
      if (pos >= de && pos < ate) lista.push(Decoration.node(pos, pos + no.nodeSize, { style: "display: none" }));
    });
  }
  return DecorationSet.create(state.doc, lista);
}

export const DobrarTitulos = Extension.create<{ paginaId: string }>({
  name: "dobrarTitulos",

  addOptions() {
    return { paginaId: "" };
  },

  addProseMirrorPlugins() {
    const chaveLocal = chaveDasDobras(this.options.paginaId);
    let gravado = JSON.stringify(lerDobras(chaveLocal));
    let cache: { state: { doc: NoDoTexto; fechados: number[] }; set: DecorationSet } | null = null;

    return [
      new Plugin<number[]>({
        key: chave,
        state: {
          init: (_, state) => {
            const indices = lerDobras(chaveLocal);
            return titulosQueDobram(state.doc).flatMap((t, i) => (indices.includes(i) ? [t.pos] : []));
          },
          apply(tr, fechados, _antes, depois) {
            let novos = fechados;
            if (tr.docChanged) {
              novos = soTitulos(
                depois.doc,
                fechados.flatMap((p) => {
                  const m = tr.mapping.mapResult(p);
                  return m.deleted ? [] : [m.pos];
                }),
              );
            }
            const acao = tr.getMeta(chave) as Acao | undefined;
            if (acao && "alternar" in acao) {
              const pos = acao.alternar;
              novos = novos.includes(pos) ? novos.filter((p) => p !== pos) : soTitulos(depois.doc, [...novos, pos]);
            } else if (acao && "abrir" in acao) {
              const abrir = acao.abrir;
              novos = novos.filter((p) => !abrir.includes(p));
            }
            // O cursor nunca fica escondido: se ele cai numa seção fechada (setas, desfazer), ela abre.
            if (tr.selectionSet || tr.docChanged) {
              const escondem = quemEsconde(depois.doc, novos, depois.selection.from);
              if (escondem.length) novos = novos.filter((p) => !escondem.includes(p));
            }
            const igual = novos.length === fechados.length && novos.every((p, i) => p === fechados[i]);
            return igual ? fechados : novos;
          },
        },
        view: () => ({
          update(view) {
            const agora = JSON.stringify(indicesFechados(view.state));
            if (agora === gravado) return;
            gravado = agora;
            gravarDobras(chaveLocal, JSON.parse(agora));
          },
        }),
        props: {
          decorations(state) {
            const fechados = chave.getState(state) ?? [];
            if (cache && cache.state.doc === state.doc && cache.state.fechados === fechados) return cache.set;
            const set = decoracoes(state);
            cache = { state: { doc: state.doc, fechados }, set };
            return set;
          },
        },
      }),
    ];
  },
});
