import { useState } from "react";
import { BarChart3, BookOpen, GraduationCap, Lightbulb, Mic, Newspaper, NotebookPen, PlayCircle, Quote, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { FONTE_LABEL, TIPO_LABEL } from "../lib/nomes";
import type { Fonte, Pagina } from "../lib/tipos";

// A capa de um conteúdo: a imagem cortada no centro ou, sem imagem, a capa tipográfica (vidro cinza,
// o título e o ícone da fonte). Sem endereço ainda (arquivo carregando) ou com a imagem quebrada,
// fica a tipográfica: nunca uma imagem quebrada. Desenho: chamada 12.
// No topo da página (`tamanho="pagina"`) a capa vai de ponta a ponta e sem o título, que vem logo abaixo.

const ICONE_DA_FONTE: Record<Fonte, LucideIcon> = {
  curso: GraduationCap,
  video: PlayCircle,
  artigo: Newspaper,
  podcast: Mic,
  pesquisa: BarChart3,
  outro: Lightbulb,
};

const ICONE_DO_TIPO = { nota: NotebookPen, livro: BookOpen, frase: Quote };

type CapaProps = {
  pagina: Pick<Pagina, "title" | "kind" | "source" | "cover">;
  urlDe: (src: string | null) => string | undefined;
  tamanho: "cartao" | "pagina";
};

export const Capa = ({ pagina, urlDe, tamanho }: CapaProps) => {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  const url = pagina.cover ? urlDe(pagina.cover) : undefined;
  const imagem = url && url !== quebrada ? url : undefined;
  const Icone = pagina.kind === "conteudo" ? ICONE_DA_FONTE[pagina.source ?? "outro"] : ICONE_DO_TIPO[pagina.kind];
  const rotulo = pagina.kind === "conteudo" ? FONTE_LABEL[pagina.source ?? "outro"] : TIPO_LABEL[pagina.kind];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-gradient-to-br from-white/10 to-white/[0.02]",
        tamanho === "cartao" ? "aspect-video rounded-t-xl border-b border-white/6" : "h-44 border-b border-white/6 sm:h-56",
      )}
    >
      {imagem && (
        // A capa pode ser um link de fora: o site de lá não precisa saber de onde veio o pedido.
        <img
          src={imagem}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setQuebrada(imagem)}
          className="absolute inset-0 size-full object-cover object-center"
        />
      )}
      {imagem ? (
        tamanho === "cartao" && (
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-background/90 to-transparent" />
        )
      ) : (
        <>
          <span className="absolute left-3.5 top-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{rotulo}</span>
          <Icone aria-hidden="true" strokeWidth={1.5} className="absolute right-3 top-2.5 size-5 text-muted-foreground" />
        </>
      )}
      {tamanho === "cartao" && (
        <p className="absolute inset-x-3.5 bottom-3 line-clamp-3 text-base font-semibold leading-tight tracking-tight text-foreground">
          {pagina.title}
        </p>
      )}
    </div>
  );
};
