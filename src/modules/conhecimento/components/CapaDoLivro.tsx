import { useState } from "react";

import { cn } from "@/lib/utils";
import type { Pagina } from "../lib/tipos";

// A capa de um livro, em pé (2:3). Sem imagem (ou com o arquivo ainda sem endereço, ou quebrada), fica a
// tipográfica, com autor e título: nunca uma imagem quebrada. É enfeite para o leitor de tela, porque
// quem a usa escreve o título e o autor ao lado. Em miniatura o texto some, por não caber.

type Props = {
  pagina: Pick<Pagina, "title" | "author" | "cover">;
  urlDe: (src: string | null) => string | undefined;
  /** A largura vem de quem usa; a altura segue dela. */
  className?: string;
};

export const CapaDoLivro = ({ pagina, urlDe, className }: Props) => {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  const url = pagina.cover ? urlDe(pagina.cover) : undefined;
  const imagem = url && url !== quebrada ? url : undefined;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "@container relative aspect-2/3 overflow-hidden rounded-md bg-gradient-to-br from-white/15 to-white/[0.03] shadow-lg ring-1 ring-inset ring-white/8",
        className,
      )}
    >
      {imagem ? (
        // A capa pode ser um link de fora (a cópia falhou): o site de lá não precisa saber de onde veio o pedido.
        <img
          src={imagem}
          alt=""
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setQuebrada(imagem)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 hidden flex-col justify-between gap-2 p-2.5 @min-[5rem]:flex @min-[11rem]:p-4">
          <span className="line-clamp-2 break-words text-[9px] font-semibold uppercase tracking-wider text-muted-foreground @min-[11rem]:text-[10px]">{pagina.author}</span>
          <span className="line-clamp-4 break-words text-[13px] font-bold leading-tight tracking-tight text-foreground @min-[11rem]:text-xl @min-[11rem]:leading-tight">{pagina.title}</span>
        </div>
      )}
    </div>
  );
};
