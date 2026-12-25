import { cn } from "@/lib/utils";
import { linhaDaOrigem } from "../lib/frases";
import type { Pagina } from "../lib/tipos";

/** Quem disse e de onde veio, numa linha; sem nada, "Sem origem", apagado. */
export function LinhaDaOrigem({ frase, origem, className }: { frase: Pagina; origem: Pagina | null; className?: string }) {
  const linha = linhaDaOrigem(frase, origem);
  return <span className={cn("break-words", linha ? "text-muted-foreground" : "text-faint", className)}>{linha ?? "Sem origem"}</span>;
}
