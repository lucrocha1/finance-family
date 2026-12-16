import { cn } from "@/lib/utils";
import type { CashSeriesDay } from "@/modules/financas/lib/cashSeries";
import type { ProjectedCashResult } from "@/modules/financas/lib/projectedCash";
import { CashFlowChart } from "./CashFlowChart";
import { brl, dayMonth, plural, signedBrl } from "./format";
import { Panel } from "./Panel";

type CaixaPanelProps = {
  monthStart: Date;
  monthEnd: Date;
  today: Date;
  totalBankBalance: number;
  accountCount: number;
  projection: ProjectedCashResult;
  series: CashSeriesDay[];
  /** Quanto o caixa andou no mês visto (monthNetChange); null num mês futuro. */
  monthNet: number | null;
  loading: boolean;
};

// Caixa (DFC): dinheiro nas contas. Saldo atual, o previsto para o fim do mês visto e o saldo dia a dia.
export const CaixaPanel = ({ monthStart, monthEnd, today, totalBankBalance, accountCount, projection, series, monthNet, loading }: CaixaPanelProps) => {
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const isPast = monthEnd < todayStart;
  const isCurrent = !isPast && monthStart <= todayStart;

  const lastDay = series[series.length - 1];
  const endOfPastMonth = lastDay?.realized ?? totalBankBalance;

  const entra = projection.pendingIncome + projection.investmentInflow + projection.debtInflow;
  const sai = projection.pendingExpense + projection.cardInvoiceTotal + projection.investmentOutflow + projection.debtOutflow;
  const semMovimento = !loading && series.every((day) => day.items.length === 0);

  return (
    <Panel title="Caixa" badge="DFC">
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Saldo atual</p>
          <p className={cn("metric-value mt-1 text-4xl font-light tracking-tight sm:text-5xl", totalBankBalance < 0 && "text-destructive")}>
            {brl(totalBankBalance)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Soma de {plural(accountCount, "conta", "contas")} · hoje, {dayMonth(todayStart)}
          </p>
          {isCurrent && monthNet !== null && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className={cn("font-medium", monthNet >= 0 ? "text-success" : "text-destructive")}>{signedBrl(monthNet)}</span> no mês, até hoje
            </p>
          )}
        </div>

        {isPast ? (
          <div className="sm:border-l sm:border-border sm:pl-6">
            <p className="text-xs text-muted-foreground">Saldo em {dayMonth(monthEnd)}</p>
            <p className={cn("metric-value mt-1 text-4xl font-light tracking-tight sm:text-5xl", endOfPastMonth < 0 && "text-destructive")}>
              {brl(endOfPastMonth)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              No fim daquele mês
              {monthNet !== null && (
                <>
                  {" · "}
                  <span className={cn("font-medium", monthNet >= 0 ? "text-success" : "text-destructive")}>{signedBrl(monthNet)}</span> no mês
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="sm:border-l sm:border-border sm:pl-6">
            <p className="text-xs text-muted-foreground">Previsto para {dayMonth(monthEnd)}</p>
            <p className={cn("metric-value mt-1 text-4xl font-light tracking-tight sm:text-5xl", projection.projected < 0 && "text-destructive")}>
              {brl(projection.projected)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className={cn("font-medium", projection.delta >= 0 ? "text-success" : "text-destructive")}>{signedBrl(projection.delta)}</span>
              {` até o fim do mês · entra ${brl(entra)}, sai ${brl(sai)}`}
            </p>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Fluxo de caixa · saldo de cada dia</p>
        <div className="flex items-center gap-4 text-xs text-muted-foreground" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-data" />
            Realizado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-data" />
            Previsto
          </span>
        </div>
      </div>
      <div className="mt-2">
        <CashFlowChart series={series} todayDay={isCurrent ? todayStart.getDate() : null} />
      </div>
      {semMovimento && <p className="mt-2 text-center text-sm text-muted-foreground">Sem movimentações no período</p>}
    </Panel>
  );
};
