import { Pencil, PiggyBank, Plus, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { priorityLabel, type PlannedItemRow } from "@/modules/financas/lib/plannedItems";

import { brl, dataCompleta } from "./formato";

type PlanejadosListaProps = {
  itens: PlannedItemRow[];
  onNovo: () => void;
  onEditar: (item: PlannedItemRow) => void;
  onAgendar: (item: PlannedItemRow) => void;
  onExcluir: (item: PlannedItemRow) => void;
};

// Aba Planejados: o que ele quer investir no futuro. Não entra em conta nenhuma até ser agendado.
export const PlanejadosLista = ({ itens, onNovo, onEditar, onAgendar, onExcluir }: PlanejadosListaProps) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-muted-foreground">Investimentos que você quer fazer. Não entram nas contas até serem agendados.</p>
      <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={onNovo}>
        <Plus className="mr-1.5 h-4 w-4" />
        Novo planejado
      </Button>
    </div>
    {itens.length === 0 ? (
      <EmptyState icon={PiggyBank} title="Nenhum investimento planejado" description="Anote o que quer investir, sem precisar de data ainda." />
    ) : (
      <section aria-label="Planejados" className="glass overflow-hidden rounded-xl">
        {itens.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/6 px-5 py-3.5 first:border-t-0">
            <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[14.5px] font-medium text-foreground">{item.description}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    item.priority === "high" ? "bg-warning/15 text-warning" : "bg-white/6 text-muted-foreground",
                  )}
                >
                  {priorityLabel[item.priority]}
                </span>
              </span>
              <span className="text-[12.5px] text-muted-foreground">
                {item.target_date ? `Meta: ${dataCompleta(item.target_date)}` : "Sem data"}
                {item.notes ? ` · ${item.notes}` : ""}
              </span>
            </div>
            <span className="tabular-nums text-[15px] text-foreground">{brl(Number(item.amount || 0))}</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3" onClick={() => onAgendar(item)}>
                Agendar
              </Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground" aria-label="Editar planejado" onClick={() => onEditar(item)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-muted-foreground hover:text-destructive"
                aria-label="Excluir planejado"
                onClick={() => onExcluir(item)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </section>
    )}
  </div>
);
