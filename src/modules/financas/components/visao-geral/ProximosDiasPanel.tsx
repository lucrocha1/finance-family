import { Link, useNavigate } from "react-router-dom";
import { CalendarCheck2 } from "lucide-react";

import { cn } from "@/lib/utils";
import type { DueItem } from "@/modules/financas/hooks/useUpcomingDueDates";
import { brl, isoToDate } from "./format";
import { Panel } from "./Panel";

// Próximos 7 dias: vencimentos, faturas e dívidas (o antigo "Compromissos da semana").
export const ProximosDiasPanel = ({ items }: { items: DueItem[] }) => {
  const navigate = useNavigate();
  return (
    <Panel
      title="Próximos 7 dias"
      aside={
        <Link to="/schedule" className="text-xs font-medium text-muted-foreground hover:text-foreground">
          Agenda →
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarCheck2 className="h-4 w-4 text-success" aria-hidden="true" />
          Nada vencendo nos próximos dias
        </p>
      ) : (
        <ul className="space-y-1">
          {items.slice(0, 6).map((item) => {
            const date = isoToDate(item.date);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => navigate(item.routeTarget ?? "/schedule")}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/4"
                >
                  <span className="glass-inner flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md">
                    <span className="text-sm font-semibold leading-none tabular-nums text-foreground">{date.getDate()}</span>
                    <span className="mt-0.5 text-[9px] uppercase text-muted-foreground">
                      {date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{item.description}</span>
                  <span className={cn("shrink-0 text-sm font-medium tabular-nums", item.type === "income" ? "text-success" : "text-destructive")}>
                    {item.type === "income" ? "+" : "−"}
                    {brl(item.amount)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};
