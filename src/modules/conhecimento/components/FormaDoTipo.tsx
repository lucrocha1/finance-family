import { cn } from "@/lib/utils";
import type { TipoDeNo } from "../lib/nomes";

// Todas ocupam 10 px de largura, para os nomes ao lado ficarem alinhados numa lista.
const FORMA: Record<TipoDeNo, string> = {
  nota: "mx-px size-2 rounded-full bg-muted-foreground",
  conteudo: "mx-px size-2 rounded-[2px] bg-foreground/70",
  livro: "mx-0.5 h-2.5 w-1.5 rounded-[1px] bg-foreground/70",
  frase: "mx-[1.5px] size-[7px] rotate-45 rounded-[1px] bg-muted-foreground",
  materia: "size-2.5 bg-muted-foreground [clip-path:polygon(25%_6.7%,75%_6.7%,100%_50%,75%_93.3%,25%_93.3%,0_50%)]",
};

/** A marca de cada tipo, a mesma forma do ponto no Grafo. A cor pode vir de `className`. */
export function FormaDoTipo({ kind, className }: { kind: TipoDeNo; className?: string }) {
  return <span aria-hidden="true" data-forma={kind} className={cn("inline-block shrink-0", FORMA[kind], className)} />;
}
