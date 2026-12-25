import { useState } from "react";
import { BarChart3, GraduationCap, Lightbulb, Mic, Newspaper, NotebookPen, PlayCircle, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { FONTE_LABEL } from "../lib/nomes";
import type { Fonte, Pagina } from "../lib/tipos";

// A capa de um conteúdo: a imagem cortada no centro ou, sem imagem, o vidro cinza com o nome e o ícone da
// fonte. Sem endereço ainda (arquivo carregando) ou com a imagem quebrada, fica a cinza: nunca uma imagem
// quebrada. O título nunca vai por cima, porque muitas capas já têm texto: quem usa a capa o escreve embaixo.
// No topo da página (`tamanho="pagina"`) a capa vai de ponta a ponta.

const ICONE_DA_FONTE: Record<Fonte, LucideIcon> = {
  curso: GraduationCap,
  video: PlayCircle,
  artigo: Newspaper,
  podcast: Mic,
  pesquisa: BarChart3,
  outro: Lightbulb,
};

type CapaProps = {
  pagina: Pick<Pagina, "kind" | "source" | "cover">;
  urlDe: (src: string | null) => string | undefined;
  tamanho: "cartao" | "pagina";
};

export const Capa = ({ pagina, urlDe, tamanho }: CapaProps) => {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  const url = pagina.cover ? urlDe(pagina.cover) : undefined;
  const imagem = url && url !== quebrada ? url : undefined;
  const Icone = pagina.kind === "nota" ? NotebookPen : ICONE_DA_FONTE[pagina.source ?? "outro"];
  const rotulo = pagina.kind === "nota" ? "Nota" : FONTE_LABEL[pagina.source ?? "outro"];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-gradient-to-br from-white/10 to-white/[0.02]",
        tamanho === "cartao" ? "aspect-video rounded-t-xl border-b border-white/6" : "h-44 border-b border-white/6 sm:h-56",
      )}
    >
      {imagem && (
        <img src={imagem} alt="" loading="lazy" onError={() => setQuebrada(imagem)} className="absolute inset-0 size-full object-cover object-center" />
      )}
      {!imagem && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <Icone aria-hidden="true" strokeWidth={1.5} className="size-7" />
          <span className="text-[10px] font-semibold uppercase tracking-wider">{rotulo}</span>
        </span>
      )}
    </div>
  );
};
