import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { Lightbulb, Pilcrow, ScrollText, StickyNote, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// O destaque (chamada 9): vidro com o ícone do tipo e o título. Atenção em amarelo; os outros em cinza.

const TIPOS: Record<string, { label: string; Icone: LucideIcon }> = {
  resumo: { label: "Resumo", Icone: ScrollText },
  ideia: { label: "Ideia", Icone: Lightbulb },
  nota: { label: "Nota", Icone: StickyNote },
  atencao: { label: "Atenção", Icone: TriangleAlert },
};

export function DestaqueNaTela({ node, updateAttributes, editor, getPos }: ReactNodeViewProps) {
  // Tipo desconhecido aparece como nota (e volta igual no Markdown).
  const tipo = Object.prototype.hasOwnProperty.call(TIPOS, node.attrs.tipo) ? (node.attrs.tipo as string) : "nota";
  const { label, Icone } = TIPOS[tipo];
  const atencao = tipo === "atencao";
  const doNo: string = node.attrs.titulo ?? "";
  const [titulo, setTitulo] = useState(doNo);
  const [visto, setVisto] = useState(doNo);
  // Mudou fora daqui (desfazer, outro texto): a caixa acompanha.
  if (doNo !== visto) {
    setVisto(doNo);
    setTitulo(doNo);
  }

  const gravarTitulo = (valor: string) => {
    setTitulo(valor);
    setVisto(valor);
    updateAttributes({ titulo: valor === "" ? null : valor });
  };

  // Tira a caixa e deixa o texto de dentro no lugar dela (o título sai).
  const voltarATexto = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor
      .chain()
      .command(({ tr }) => {
        tr.replaceWith(pos, pos + node.nodeSize, node.content);
        return true;
      })
      .setTextSelection(pos + 1)
      .focus()
      .run();
  };

  return (
    <NodeViewWrapper
      data-destaque=""
      data-tipo={node.attrs.tipo}
      className={cn("glass-inner my-3 flex gap-2.5 px-3.5 py-3", atencao && "border-warning/45")}
    >
      <div contentEditable={false} className="pt-0.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={!editor.isEditable}>
            <button
              type="button"
              aria-label={`Destaque: ${label}. Mudar o tipo`}
              className={cn(
                "flex size-5 items-center justify-center rounded-sm hover:bg-white/5",
                atencao ? "text-warning" : "text-muted-foreground",
              )}
            >
              <Icone className="h-4 w-4" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {Object.entries(TIPOS).map(([valor, t]) => (
              <DropdownMenuItem key={valor} onSelect={() => updateAttributes({ tipo: valor })}>
                <t.Icone className={cn("h-4 w-4", valor === "atencao" ? "text-warning" : "text-muted-foreground")} />
                {t.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={voltarATexto}>
              <Pilcrow className="h-4 w-4 text-muted-foreground" />
              Voltar a texto
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-w-0 flex-1">
        <div contentEditable={false}>
          <input
            value={titulo}
            // Sem título, o nome do tipo faz de título (como no Obsidian).
            placeholder={label}
            aria-label="Título do destaque"
            readOnly={!editor.isEditable}
            onChange={(e) => gravarTitulo(e.target.value.replace(/[\r\n]+/g, " "))}
            onBlur={() => {
              if (titulo.trim() !== titulo) gravarTitulo(titulo.trim());
            }}
            onKeyDown={(e) => {
              // Enter vai para o texto do destaque.
              if (e.key !== "Enter") return;
              e.preventDefault();
              const pos = getPos();
              if (typeof pos === "number") editor.chain().focus().setTextSelection(pos + 2).run();
            }}
            className="w-full bg-transparent text-[13.5px] font-semibold text-foreground outline-none placeholder:text-foreground"
          />
        </div>
        <NodeViewContent className="text-[13.5px] leading-[1.55] text-foreground/85" />
      </div>
    </NodeViewWrapper>
  );
}
