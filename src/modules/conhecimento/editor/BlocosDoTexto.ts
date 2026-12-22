import type { AnyExtension, Extensions, Node as NoDoEsquema, NodeViewRenderer } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { DestaqueNaTela } from "./DestaqueNaTela";
import { vistaDaFraseCitada, type OpcoesDaFraseCitada } from "./FraseCitadaNaTela";

// Como os blocos aparecem na tela. Só o desenho: o esquema e o Markdown continuam os de extensoes.ts.

// --- Imagem: pelo link assinado (`urlDe`); enquanto não chega, ou se falhar, um quadro neutro ---

type OpcoesDaImagem = {
  urlDe: (src: string) => string | undefined;
  /** As imagens na tela; a tela chama cada uma de novo quando um link assinado chega. */
  imagens: Set<() => void>;
};

function vistaDaImagem({ urlDe, imagens }: OpcoesDaImagem): NodeViewRenderer {
  return ({ node: inicial }) => {
    let no = inicial;
    let quebrada: string | null = null;

    const dom = document.createElement("figure");
    dom.className = "my-3";
    const img = document.createElement("img");
    img.className = "block max-h-[32rem] max-w-full rounded-lg";
    img.draggable = false;
    const quadro = document.createElement("div");
    quadro.className = "glass-inner flex h-40 w-full items-center justify-center text-xs text-muted-foreground";
    const legenda = document.createElement("figcaption");
    legenda.className = "mt-1.5 text-xs text-muted-foreground";
    dom.append(img, quadro, legenda);

    const desenhar = () => {
      const url = urlDe(no.attrs.src ?? "");
      const pronta = !!url && url !== quebrada;
      if (pronta && img.getAttribute("src") !== url) img.setAttribute("src", url);
      img.alt = no.attrs.alt ?? "";
      img.hidden = !pronta;
      quadro.hidden = pronta;
      quadro.textContent = url && url === quebrada ? "Imagem indisponível" : "Carregando imagem…";
      legenda.textContent = no.attrs.alt ?? "";
      legenda.hidden = !no.attrs.alt;
    };
    img.addEventListener("error", () => {
      quebrada = img.getAttribute("src");
      desenhar();
    });

    imagens.add(desenhar);
    desenhar();
    return {
      dom,
      update: (novo) => {
        if (novo.type !== no.type) return false;
        no = novo;
        desenhar();
        return true;
      },
      ignoreMutation: () => true,
      destroy: () => {
        imagens.delete(desenhar);
      },
    };
  };
}

// --- Markdown cru: o que o editor não conhece, em fonte mono, editado como texto ---

const vistaDoCru: NodeViewRenderer = ({ node: inicial, getPos, editor }) => {
  let no = inicial;
  const dom = document.createElement("div");
  dom.className = "relative my-3";
  const area = document.createElement("textarea");
  area.className =
    "block w-full resize-none overflow-hidden rounded-lg border border-white/8 bg-white/4 px-3 py-2.5 font-mono text-[13px] leading-relaxed text-muted-foreground outline-none focus:border-white/20";
  area.spellcheck = false;
  area.rows = 1;
  area.value = no.attrs.md ?? "";
  area.readOnly = !editor.isEditable;
  area.setAttribute("aria-label", "Markdown cru");
  const selo = document.createElement("span");
  selo.className = "pointer-events-none absolute right-2.5 top-1.5 text-[10px] uppercase tracking-wide text-faint";
  selo.textContent = "Markdown";
  dom.append(area, selo);

  const ajustar = () => {
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  };
  requestAnimationFrame(ajustar);

  area.addEventListener("input", () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "md", area.value));
    ajustar();
  });
  // Apagar tudo e apertar Backspace tira o bloco.
  area.addEventListener("keydown", (e) => {
    if (e.key !== "Backspace" || area.value !== "") return;
    const pos = getPos();
    if (typeof pos !== "number") return;
    e.preventDefault();
    editor.chain().deleteRange({ from: pos, to: pos + no.nodeSize }).focus().run();
  });

  return {
    dom,
    update: (novo) => {
      if (novo.type !== no.type) return false;
      no = novo;
      if (area.value !== novo.attrs.md) {
        area.value = novo.attrs.md ?? "";
        ajustar();
      }
      return true;
    },
    // O que acontece dentro da caixa de texto é dela, não do editor.
    stopEvent: (e) => e.target === area,
    ignoreMutation: () => true,
  };
};

// --- Destaque: em DestaqueNaTela (React, pelos ícones e pelo menu do tipo) ---

const vistaDoDestaque = ReactNodeViewRenderer(DestaqueNaTela);

/** As extensões do texto com o desenho de tela da imagem, da frase citada, do Markdown cru e do destaque. */
export function comVistas(extensoes: Extensions, opcoes: OpcoesDaImagem & OpcoesDaFraseCitada): Extensions {
  const vistas: Record<string, () => NodeViewRenderer> = {
    image: () => vistaDaImagem(opcoes),
    fraseCitada: () => vistaDaFraseCitada(opcoes),
    markdownCru: () => vistaDoCru,
    destaque: () => vistaDoDestaque,
  };
  return extensoes.map((ext): AnyExtension => {
    const vista = vistas[ext.name];
    return vista ? (ext as NoDoEsquema).extend({ addNodeView: vista }) : ext;
  });
}
