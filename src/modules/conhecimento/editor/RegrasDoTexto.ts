import { Extension, combineTransactionSteps, getChangedRanges } from "@tiptap/core";
import { Slice, type Node as NoDoTexto, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { deMarkdown } from "./markdown";

// O que o editor não deixa entrar porque o contrato do Markdown não escreve de volta igual (Tarefa 3):
// quebra de linha em título, link com [ ] | no texto, legenda de imagem com ] ou quebra de linha,
// endereço com espaço, tipo de destaque com espaço. E o Markdown colado passa pelo `deMarkdown`.

/** Título de página para um link novo: sem `[ ] | # ^` (o banco também não aceita), numa linha. */
export function tituloDeLink(texto: string): string {
  return texto.replace(/[[\]|#^]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
}

function textoDeLink(texto: string | null): string | null {
  return texto == null ? null : texto.replace(/[[\]|]/g, "").replace(/\s+/g, " ");
}

type AtributosDaImagem = { src: string | null; alt: string | null; title: string | null };

/** `![legenda](endereço "título")`: legenda sem colchete nem quebra de linha, endereço sem espaço. */
export function imagemSegura<T extends Partial<AtributosDaImagem>>(a: T): T {
  const src = a.src == null ? a.src : a.src.trim().replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
  const alt = a.alt == null ? a.alt : a.alt.replace(/[[\]]/g, "").replace(/\s*[\r\n]+\s*/g, " ").replace(/\\+$/, "");
  const title = a.title == null ? a.title : a.title.replace(/\s*[\r\n]+\s*/g, " ");
  return { ...a, src, alt, title };
}

const TIPO_VALIDO = /^[^\]\s]+$/;

/** O link e a frase citada, que é o mesmo link sozinho na linha: sem título, não há o que escrever. */
const TEM_TITULO_DE_PAGINA = new Set(["wikiLink", "fraseCitada"]);

/** Os atributos que o nó deveria ter, ou null se já estão certos (ou não é um nó que se confere). */
function atributosCertos(no: NoDoTexto): Record<string, unknown> | null {
  const a = no.attrs;
  let certos: Record<string, unknown> = a;
  if (no.type.name === "image") certos = imagemSegura(a as AtributosDaImagem);
  else if (TEM_TITULO_DE_PAGINA.has(no.type.name)) certos = { ...a, titulo: tituloDeLink(a.titulo ?? ""), texto: textoDeLink(a.texto) };
  else if (no.type.name === "destaque") {
    const titulo = a.titulo == null ? null : String(a.titulo).replace(/\s*[\r\n]+\s*/g, " ");
    certos = { ...a, tipo: TIPO_VALIDO.test(a.tipo ?? "") ? a.tipo : "nota", titulo };
  } else return null;
  return Object.keys(certos).some((k) => certos[k] !== a[k]) ? certos : null;
}

/** Conserta, nas partes que mudaram, o que o contrato não escreveria igual. */
function consertar(transacoes: readonly Transaction[], antes: NoDoTexto, tr: Transaction): Transaction | null {
  const doc = tr.doc;
  const consertos = new Map<number, (t: Transaction) => void>();
  const transform = combineTransactionSteps(antes, [...transacoes]);
  for (const { newRange } of getChangedRanges(transform)) {
    const de = Math.max(0, newRange.from);
    const ate = Math.min(doc.content.size, newRange.to);
    doc.nodesBetween(de, ate, (no, pos, pai) => {
      if (no.type.name === "hardBreak" && pai?.type.name === "heading") {
        consertos.set(pos, (t) => t.replaceWith(pos, pos + 1, doc.type.schema.text(" ")));
        return false;
      }
      const certos = atributosCertos(no);
      if (!certos) return true;
      if (TEM_TITULO_DE_PAGINA.has(no.type.name) && !certos.titulo) consertos.set(pos, (t) => t.delete(pos, pos + no.nodeSize));
      else consertos.set(pos, (t) => t.setNodeMarkup(pos, undefined, certos));
      return true;
    });
  }
  if (!consertos.size) return null;
  // Do fim para o começo: um conserto não desloca a posição dos que vêm antes.
  for (const pos of Array.from(consertos.keys()).sort((a, b) => b - a)) consertos.get(pos)?.(tr);
  return tr;
}

/** Só um marcador de tópico, que é uma lista vazia. */
const SO_MARCADOR = /^(\s*)([-+*]\s*)$/;

/** O Markdown colado como pedaço do texto, pelo mesmo leitor que abre a página. O marcador sozinho é texto. */
export function fatiaDeMarkdown(schema: Schema, md: string): Slice {
  return Slice.maxOpen(schema.nodeFromJSON(deMarkdown(md.replace(SO_MARCADOR, "$1\\$2"))).content);
}

export const RegrasDoTexto = Extension.create({
  name: "regrasDoTexto",
  // Antes da quebra de linha (Shift+Enter) do StarterKit.
  priority: 1000,

  addKeyboardShortcuts() {
    // Título com quebra de linha viraria título + parágrafo no Markdown: no título, Shift+Enter não faz nada.
    const noTitulo = () => this.editor.isActive("heading");
    return { "Shift-Enter": noTitulo, "Mod-Enter": noTitulo };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("regrasDoTexto"),
        appendTransaction(transacoes, antes, depois) {
          if (!transacoes.some((t) => t.docChanged)) return null;
          return consertar(transacoes, antes.doc, depois.tr);
        },
        props: {
          // Texto colado é lido como Markdown pelo contrato (bloco desconhecido fica cru). Colar como texto
          // simples (Ctrl+Shift+V) segue o padrão: uma linha por parágrafo.
          clipboardTextParser(texto, _contexto, simples, view) {
            if (simples) return null as unknown as Slice;
            return fatiaDeMarkdown(view.state.schema, texto);
          },
          // O VS Code põe o código colorido em HTML junto: o que vale ali é o texto (o Markdown).
          handlePaste(view, evento) {
            const dados = evento.clipboardData;
            if (!dados?.types.includes("vscode-editor-data")) return false;
            if (view.state.selection.$from.parent.type.spec.code) return false;
            const texto = dados.getData("text/plain");
            if (!texto) return false;
            const tr = view.state.tr.replaceSelection(fatiaDeMarkdown(view.state.schema, texto));
            view.dispatch(tr.scrollIntoView().setMeta("paste", true).setMeta("uiEvent", "paste"));
            return true;
          },
        },
      }),
    ];
  },
});
