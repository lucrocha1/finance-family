import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Compromisso, ItemAgenda } from "@/modules/financas/lib/agenda";

import { AgendaLinha } from "./AgendaLinha";

type AgendaPainelProps = {
  titulo: string;
  tom?: "destructive";
  /** À direita do título: o total ou a contagem ("2 itens"). */
  direita?: ReactNode;
  itens: ItemAgenda[];
  hojeIso: string;
  vazio: string;
  onAcao: (item: ItemAgenda) => void;
  onEditar: (c: Compromisso) => void;
  rodape?: ReactNode;
};

// Painel ao lado do calendário: Atrasados ou o dia escolhido.
export const AgendaPainel = ({ titulo, tom, direita, itens, hojeIso, vazio, onAcao, onEditar, rodape }: AgendaPainelProps) => (
  <section aria-label={titulo} className="glass overflow-hidden rounded-xl">
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <h3 className={cn("text-[13px] font-semibold", tom === "destructive" ? "text-destructive" : "text-foreground")}>{titulo}</h3>
      {direita && <span className="text-[12.5px] tabular-nums text-muted-foreground">{direita}</span>}
    </div>
    {itens.length === 0 ? (
      <p className="border-t border-white/6 px-4 py-4 text-[12.5px] text-muted-foreground">{vazio}</p>
    ) : (
      itens.map((item) => <AgendaLinha key={item.chave} item={item} hojeIso={hojeIso} jeito="painel" comBotao onAcao={onAcao} onEditar={onEditar} />)
    )}
    {rodape}
  </section>
);
