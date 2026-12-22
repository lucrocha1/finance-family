import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { Suggestion } from "@tiptap/suggestion";
import {
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Pilcrow,
  Quote,
  SquareCode,
  StickyNote,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { semAcento } from "../lib/links";
import type { PonteDaSugestao } from "./ponteDaSugestao";

// O menu de blocos (desenho, "A página" › Editor): `/` no começo de um bloco abre a lista; digitar filtra.

export type IdDoBloco =
  | "texto"
  | "titulo1"
  | "titulo2"
  | "titulo3"
  | "topicos"
  | "numerada"
  | "tarefas"
  | "destaque"
  | "citacao"
  | "divisoria"
  | "imagem"
  | "codigo";

export type ItemDoMenu = { id: IdDoBloco; label: string; atalho?: string };

/** Os blocos, na ordem do menu, com o atalho de Markdown que faz o mesmo ao digitar. */
export const MENU_DE_BLOCOS: ItemDoMenu[] = [
  { id: "texto", label: "Texto" },
  { id: "titulo1", label: "Título 1", atalho: "#" },
  { id: "titulo2", label: "Título 2", atalho: "##" },
  { id: "titulo3", label: "Título 3", atalho: "###" },
  { id: "topicos", label: "Tópicos", atalho: "-" },
  { id: "numerada", label: "Lista numerada", atalho: "1." },
  { id: "tarefas", label: "Lista de tarefas", atalho: "[]" },
  { id: "destaque", label: "Destaque" },
  { id: "citacao", label: "Citação", atalho: ">" },
  { id: "divisoria", label: "Divisória", atalho: "---" },
  { id: "imagem", label: "Imagem" },
  { id: "codigo", label: "Código", atalho: "```" },
];

const ICONE: Record<IdDoBloco, LucideIcon> = {
  texto: Pilcrow,
  titulo1: Heading1,
  titulo2: Heading2,
  titulo3: Heading3,
  topicos: List,
  numerada: ListOrdered,
  tarefas: ListTodo,
  destaque: StickyNote,
  citacao: Quote,
  divisoria: Minus,
  imagem: ImageIcon,
  codigo: SquareCode,
};

/** Os itens cujo nome (sem acento) ou id contêm o que foi digitado depois da `/`. */
export function filtrarBlocos(consulta: string): ItemDoMenu[] {
  const busca = semAcento(consulta.trim());
  if (busca === "") return MENU_DE_BLOCOS;
  return MENU_DE_BLOCOS.filter((item) => semAcento(item.label).includes(busca) || item.id.includes(busca));
}

/** Troca o bloco onde está a `/` (que sai junto) pelo bloco escolhido. */
export function aplicarBloco(editor: Editor, range: Range, id: IdDoBloco, escolherImagem: () => void) {
  const c = editor.chain().focus().deleteRange(range);
  switch (id) {
    case "texto":
      c.setParagraph();
      break;
    case "titulo1":
    case "titulo2":
    case "titulo3":
      c.setHeading({ level: Number(id.slice(-1)) as 1 | 2 | 3 });
      break;
    case "topicos":
      if (!editor.isActive("bulletList")) c.toggleBulletList();
      break;
    case "numerada":
      if (!editor.isActive("orderedList")) c.toggleOrderedList();
      break;
    case "tarefas":
      if (!editor.isActive("taskList")) c.toggleTaskList();
      break;
    case "destaque":
      // O tipo muda depois pelo ícone do destaque; nasce como nota.
      c.wrapIn("destaque", { tipo: "nota", titulo: null });
      break;
    case "citacao":
      if (!editor.isActive("blockquote")) c.toggleBlockquote();
      break;
    case "divisoria":
      c.setHorizontalRule();
      break;
    case "codigo":
      c.setCodeBlock();
      break;
    case "imagem":
      c.run();
      escolherImagem();
      return;
  }
  c.run();
}

/** Uma linha do menu: ícone, nome e o atalho de Markdown. */
export function desenharBloco(item: ItemDoMenu): ReactNode {
  const Icone = ICONE[item.id];
  return (
    <>
      <Icone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex-1 truncate">{item.label}</span>
      {item.atalho && <span className="font-mono text-[11px] text-faint">{item.atalho}</span>}
    </>
  );
}

type Opcoes = { ponte: PonteDaSugestao<ItemDoMenu>; escolherImagem: () => void };

export function menuDeBlocos({ ponte, escolherImagem }: Opcoes) {
  return Extension.create({
    name: "menuDeBlocos",

    addProseMirrorPlugins() {
      return [
        Suggestion<ItemDoMenu, ItemDoMenu>({
          editor: this.editor,
          pluginKey: new PluginKey("menuDeBlocos"),
          char: "/",
          startOfLine: true,
          // Só no começo do bloco, e não dentro de código.
          allow: ({ state, range }) => {
            const $de = state.doc.resolve(range.from);
            return $de.parentOffset === 0 && !$de.parent.type.spec.code;
          },
          // Como no `[[`: abre ao digitar a `/`, não quando o cursor chega numa `/palavra` antiga.
          shouldShow: ({ query, transaction }) => ponte.podeMostrar(query, transaction),
          items: ({ query }) => filtrarBlocos(query),
          command: ({ editor, range, props }) => aplicarBloco(editor, range, props.id, escolherImagem),
          render: ponte.render,
        }),
      ];
    },
  });
}
