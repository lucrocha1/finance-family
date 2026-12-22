import type { Editor, Extensions } from "@tiptap/core";
import { FileHandler } from "@tiptap/extension-file-handler";
import { Placeholder } from "@tiptap/extension-placeholder";
import { NodeSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor } from "@tiptap/react";
import { GripVertical } from "lucide-react";
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type DragEvent as EventoDeArrastar,
  type MouseEvent as EventoDoMouse,
  type Ref,
} from "react";
import { TIPOS_DE_IMAGEM } from "../lib/arquivos";
import { lerCitacao } from "../lib/frases";
import { normalizarTitulo } from "../lib/links";
import type { PaginaResumo, Previa } from "../lib/tipos";
import { comVistas } from "./BlocosDoTexto";
import { DobrarTitulos, abrirTitulo } from "./DobrarTitulos";
import { extensoesDoTexto } from "./extensoes";
import { ListaDaSugestao } from "./ListaDaSugestao";
import { deMarkdown, paraMarkdown } from "./markdown";
import { desenharBloco, menuDeBlocos, type ItemDoMenu } from "./MenuDeBlocos";
import { PonteDaSugestao } from "./ponteDaSugestao";
import { PreviaDoLink } from "./PreviaDoLink";
import { RegrasDoTexto, imagemSegura } from "./RegrasDoTexto";
import { chaveDoItemDeLink, chaveDosLinks, desenharLink, linksNoTexto, sugestaoDeLinks, type ItemDeLink } from "./SugestaoDeLinks";

// O editor do texto de uma página (desenho, "A página" › Editor e Links). Abre o Markdown pelo contrato
// (`deMarkdown`) e devolve o Markdown na forma do contrato a cada mudança da pessoa. A tela passa
// `key={versaoDoTexto}` para abrir outro texto (o editor não troca de texto montado).

export type ComandosDoEditor = { irParaTitulo(indice: number): void };

type Props = {
  paginaId: string;
  markdown: string;
  onMudar(md: string): void;
  paginas: PaginaResumo[];
  onAbrirLink(titulo: string): void;
  previa(titulo: string): Promise<Previa | null>;
  enviarImagem(f: File): Promise<string | null>;
  urlDe(src: string): string | undefined;
  comandos?: Ref<ComandosDoEditor>;
};

// O texto, no tom do Flow (sem a tipografia do Tailwind): cor só no link (ciano); o realce é cinza, como um marca-texto.
const ESTILO_DO_TEXTO = [
  "min-h-32 text-[15px] leading-[1.65] text-foreground/90 outline-none",
  "[&>*:first-child]:mt-0 [&_p]:my-1.5",
  "[&_h1]:mt-7 [&_h1]:mb-2 [&_h1]:text-[22px] [&_h1]:font-semibold [&_h1]:leading-snug [&_h1]:tracking-tight [&_h1]:text-foreground",
  "[&_h2]:mt-6 [&_h2]:mb-1.5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug [&_h2]:text-foreground",
  "[&_h3]:mt-5 [&_h3]:mb-1 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground",
  "[&_h4]:mt-4 [&_h4]:font-semibold [&_h5]:mt-4 [&_h5]:font-semibold [&_h6]:mt-4 [&_h6]:font-semibold",
  "[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_li]:my-0.5 [&_li]:marker:text-muted-foreground [&_li>p]:my-0",
  "[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0.5",
  "[&_ul[data-type=taskList]>li]:flex [&_ul[data-type=taskList]>li]:gap-2",
  "[&_ul[data-type=taskList]>li>label]:mt-[0.3em] [&_ul[data-type=taskList]>li>label]:shrink-0",
  "[&_ul[data-type=taskList]>li>div]:min-w-0 [&_ul[data-type=taskList]>li>div]:flex-1 [&_ul[data-type=taskList]>li>div>p]:my-0",
  "[&_input[type=checkbox]]:size-4 [&_input[type=checkbox]]:accent-foreground",
  "[&_li[data-checked=true]>div]:text-muted-foreground [&_li[data-checked=true]>div]:line-through",
  "[&_[data-destaque]_p]:my-0.5",
  "[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-white/15 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_hr]:my-6 [&_hr]:border-white/10",
  "[&_code]:rounded-sm [&_code]:bg-white/8 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]",
  "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-white/8 [&_pre]:bg-white/4",
  "[&_pre]:px-3.5 [&_pre]:py-3 [&_pre]:font-mono [&_pre]:text-[13px] [&_pre]:leading-relaxed",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[length:inherit]",
  "[&_mark]:rounded-sm [&_mark]:bg-white/10 [&_mark]:px-0.5 [&_mark]:text-foreground",
  "[&_a]:text-data [&_a]:underline [&_a]:underline-offset-2",
  "[&_.ProseMirror-selectednode]:rounded-lg [&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-white/25",
  // O texto de ajuda: no texto vazio sempre; na linha vazia, com o cursor nela.
  "[&_.is-empty]:before:pointer-events-none [&_.is-empty]:before:float-left [&_.is-empty]:before:h-0 [&_.is-empty]:before:text-faint",
  "[&_.is-editor-empty]:before:content-[attr(data-placeholder)] [&.ProseMirror-focused_.is-empty]:before:content-[attr(data-placeholder)]",
].join(" ");

type EstadoDaPrevia = { titulo: string; ancora: DOMRect; previa: Previa | null | undefined };

/** A imagem enviada entra onde a pessoa soltou (ou no cursor), com legenda e endereço no contrato. */
function inserirImagem(editor: Editor, src: string, onde?: number) {
  const imagem = { type: "image", attrs: imagemSegura({ src, alt: null, title: null }) };
  if (onde == null) editor.chain().focus().insertContent(imagem).run();
  else editor.chain().insertContentAt(Math.min(onde, editor.state.doc.content.size), imagem).run();
}

export function EditorDeTexto(props: Props) {
  // As extensões nascem uma vez; o que muda nas props (páginas, links assinados) elas leem daqui.
  const atual = useRef(props);
  atual.current = props;
  const destinos = useMemo(() => new Set(props.paginas.map((p) => normalizarTitulo(p.title))), [props.paginas]);
  const destinosAtuais = useRef(destinos);
  destinosAtuais.current = destinos;

  const [inicio] = useState(() => {
    const doc = deMarkdown(props.markdown);
    return { doc, md: paraMarkdown(doc), paginaId: props.paginaId };
  });
  // O último Markdown visto: só uma mudança que muda o Markdown chega à tela (abrir e sair não grava,
  // nem o parágrafo vazio que o editor acrescenta no fim).
  const ultimo = useRef(inicio.md);

  const raiz = useRef<HTMLDivElement>(null);
  const seletorDeImagem = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(0);
  const [alca, setAlca] = useState<{ pos: number; top: number } | null>(null);
  const sobOMouse = useRef<HTMLElement | null>(null);
  // A coluna da alça (24 px) encosta no texto: o mouse passa do bloco para ela sem sair do editor.
  const alcaNaTela = useRef<HTMLButtonElement>(null);
  const [previa, setPrevia] = useState<EstadoDaPrevia | null>(null);
  const imagens = useRef(new Set<() => void>());
  const citacoes = useRef(new Set<() => void>());
  const [ponteDosBlocos] = useState(() => new PonteDaSugestao<ItemDoMenu>());
  const [ponteDosLinks] = useState(() => new PonteDaSugestao<ItemDeLink>());

  const [extensoes] = useState<Extensions>(() => {
    const enviar = async (editor: Editor, arquivos: File[], onde?: number) => {
      let lugar = onde;
      for (const arquivo of arquivos) {
        setEnviando((n) => n + 1);
        try {
          const src = await atual.current.enviarImagem(arquivo);
          if (src && !editor.isDestroyed) inserirImagem(editor, src, lugar);
          lugar = undefined; // a próxima entra depois desta (onde o cursor ficou)
        } finally {
          setEnviando((n) => n - 1);
        }
      }
    };
    return [
      ...comVistas(extensoesDoTexto(), {
        urlDe: (src) => atual.current.urlDe(src),
        imagens: imagens.current,
        citacao: (titulo) => lerCitacao(titulo, atual.current.paginas),
        abrir: (titulo) => atual.current.onAbrirLink(titulo),
        citacoes: citacoes.current,
      }),
      RegrasDoTexto,
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading" ? `Título ${node.attrs.level}` : "Escreva, ou / para blocos",
      }),
      FileHandler.configure({
        allowedMimeTypes: TIPOS_DE_IMAGEM,
        consumePasteEvent: true,
        onPaste: (editor, arquivos) => void enviar(editor, arquivos),
        onDrop: (editor, arquivos, pos) => void enviar(editor, arquivos, pos),
      }),
      DobrarTitulos.configure({ paginaId: inicio.paginaId }),
      menuDeBlocos({ ponte: ponteDosBlocos, escolherImagem: () => seletorDeImagem.current?.click() }),
      sugestaoDeLinks({ ponte: ponteDosLinks, paginas: () => atual.current.paginas, paginaId: inicio.paginaId }),
      linksNoTexto({
        temDestino: (titulo) => destinosAtuais.current.has(normalizarTitulo(titulo)),
        abrir: (titulo) => atual.current.onAbrirLink(titulo),
        mostrarPrevia: (titulo, link) => {
          const ancora = link.getBoundingClientRect();
          if (!destinosAtuais.current.has(normalizarTitulo(titulo))) {
            setPrevia({ titulo, ancora, previa: null });
            return;
          }
          setPrevia({ titulo, ancora, previa: undefined });
          const ok = (previa: Previa | null) => setPrevia((p) => (p?.titulo === titulo ? { ...p, previa } : p));
          atual.current.previa(titulo).then(ok, () => ok(null));
        },
        esconderPrevia: () => setPrevia(null),
      }),
    ];
  });

  const [editorProps] = useState(() => ({
    attributes: { class: ESTILO_DO_TEXTO, "aria-label": "Texto da página" },
  }));

  const editor = useEditor({
    extensions: extensoes,
    content: inicio.doc,
    editorProps,
    onUpdate: ({ editor: e, transaction }) => {
      if (!transaction.docChanged) return;
      setAlca(null);
      const md = paraMarkdown(e.getJSON());
      if (md === ultimo.current) return;
      ultimo.current = md;
      atual.current.onMudar(md);
    },
  });

  useImperativeHandle(
    props.comandos,
    () => ({
      irParaTitulo(indice: number) {
        const pos = abrirTitulo(editor.view, indice);
        if (pos == null) return;
        const dom = editor.view.nodeDOM(pos);
        if (dom instanceof HTMLElement) dom.scrollIntoView?.({ behavior: "smooth", block: "start" });
      },
    }),
    [editor],
  );

  // Páginas mudaram (uma nova, uma renomeada, uma frase corrigida): os links e as frases citadas se pintam
  // de novo, sem mexer no texto.
  useEffect(() => {
    if (editor.isDestroyed) return;
    const tr = editor.state.tr.setMeta(chaveDosLinks, true).setMeta("addToHistory", false);
    editor.view.dispatch(tr.setMeta("skipTrailingNode", true));
    citacoes.current.forEach((desenhar) => desenhar());
  }, [editor, destinos]);

  // A cada desenho da tela (um link assinado chegou, por exemplo), as imagens olham de novo o link.
  useEffect(() => {
    imagens.current.forEach((desenhar) => desenhar());
  });

  // --- A alça de arrastar: ao lado do bloco sob o mouse; arrastar move o bloco (arrastar nativo) ---
  const aoMover = (e: EventoDoMouse) => {
    const view = editor.view;
    if (!(e.target instanceof Node) || !view.dom.contains(e.target) || !raiz.current) return;
    let bloco: Node | null = e.target;
    while (bloco && bloco.parentNode !== view.dom) bloco = bloco.parentNode;
    if (!(bloco instanceof HTMLElement)) return;
    // Mesmo bloco de antes (e o texto não mudou, ou a alça teria saído): a posição dele já se sabe.
    let pos: number | null = alca && sobOMouse.current === bloco ? alca.pos : null;
    if (pos === null) {
      view.state.doc.forEach((_no, p) => {
        if (pos === null && view.nodeDOM(p) === bloco) pos = p;
      });
    }
    if (pos === null) return;
    sobOMouse.current = bloco;
    const top = bloco.getBoundingClientRect().top - raiz.current.getBoundingClientRect().top;
    if (alca?.pos !== pos || alca.top !== top) setAlca({ pos, top });
  };

  const selecionarBloco = () => {
    if (!alca) return null;
    const { state } = editor.view;
    if (alca.pos >= state.doc.content.size || state.doc.resolve(alca.pos).depth !== 0) return null;
    const selecao = NodeSelection.create(state.doc, alca.pos);
    editor.view.dispatch(state.tr.setSelection(selecao));
    return selecao;
  };

  const arrastar = (e: EventoDeArrastar) => {
    const selecao = selecionarBloco();
    if (!selecao) {
      e.preventDefault();
      return;
    }
    const view = editor.view;
    const { dom, text, slice } = view.serializeForClipboard(selecao.content());
    e.dataTransfer.clearData();
    e.dataTransfer.setData("text/html", dom.innerHTML);
    e.dataTransfer.setData("text/plain", text);
    e.dataTransfer.effectAllowed = "copyMove";
    const bloco = view.nodeDOM(selecao.from);
    if (bloco instanceof HTMLElement) e.dataTransfer.setDragImage(bloco, 0, 0);
    // O ProseMirror solta o bloco onde a pessoa largar e tira do lugar antigo (como no arrastar dele).
    const arrastando = { slice, move: true, node: selecao };
    view.dragging = arrastando;
  };

  return (
    <div
      ref={raiz}
      className="relative"
      onMouseMove={aoMover}
      onMouseLeave={(e) => {
        // Ir do texto para a alça não é sair: ela fica enquanto o mouse está nela.
        if (e.relatedTarget instanceof Node && alcaNaTela.current?.contains(e.relatedTarget)) return;
        setAlca(null);
      }}
    >
      {alca && (
        <button
          ref={alcaNaTela}
          type="button"
          draggable
          aria-label="Arrastar bloco"
          title="Arrastar para mover · clicar para selecionar"
          style={{ top: alca.top }}
          className="absolute -left-6 hidden h-6 w-6 cursor-grab items-center justify-center rounded-sm text-faint hover:bg-white/5 hover:text-muted-foreground active:cursor-grabbing md:flex"
          onMouseDown={selecionarBloco}
          onClick={() => editor.view.focus()}
          onDragStart={arrastar}
          onDragEnd={() => {
            editor.view.dragging = null;
            setAlca(null);
          }}
        >
          <GripVertical className="h-4 w-4" aria-hidden />
        </button>
      )}

      <EditorContent editor={editor} />

      <ListaDaSugestao ponte={ponteDosBlocos} rotulo="Blocos" chave={(item) => item.id} desenhar={desenharBloco} />
      <ListaDaSugestao ponte={ponteDosLinks} rotulo="Páginas" chave={chaveDoItemDeLink} desenhar={desenharLink} />
      {previa && <PreviaDoLink titulo={previa.titulo} previa={previa.previa} ancora={previa.ancora} />}

      <input
        ref={seletorDeImagem}
        type="file"
        accept={TIPOS_DE_IMAGEM.join(",")}
        hidden
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (!arquivo) return;
          setEnviando((n) => n + 1);
          atual.current
            .enviarImagem(arquivo)
            .then((src) => {
              if (src && !editor.isDestroyed) inserirImagem(editor, src);
            })
            .finally(() => setEnviando((n) => n - 1));
        }}
      />
      {enviando > 0 && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Enviando imagem…
        </p>
      )}
    </div>
  );
}
