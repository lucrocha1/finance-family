import { cn } from "@/lib/utils";
import { resultVariation, type MonthExtras, type MonthResult } from "@/modules/financas/lib/monthResult";
import { brl, plural } from "./format";
import { Panel } from "./Panel";

type ResultadoPanelProps = {
  realized: MonthResult;
  planned: MonthResult;
  previous: MonthResult;
  monthKind: "past" | "current" | "future";
  /** Nome do mês anterior, com maiúscula ("Novembro"). */
  previousMonthLabel: string;
  extras: MonthExtras;
};

const resultTone = (value: number) => (value >= 0 ? "text-success" : "text-destructive");

// Resultado do mês (DRE pessoal): receitas, despesas e resultado pela data em que aconteceram.
export const ResultadoPanel = ({ realized, planned, previous, monthKind, previousMonthLabel, extras }: ResultadoPanelProps) => {
  const columns = [monthKind === "current" ? "Até hoje" : "Realizado", "Previsto no mês", previousMonthLabel];
  const values = [realized, planned, previous];
  const variation = resultVariation(realized.result, previous.result);
  const percent = variation.percent.toFixed(1).replace(".", ",");
  const agenda = extras.agendaIncome + extras.agendaExpense > 0;

  return (
    <Panel title="Resultado do mês" badge="DRE">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="pb-2 text-left font-normal">
                <span className="sr-only">Linha</span>
              </th>
              {columns.map((column) => (
                <th key={column} scope="col" className="pb-2 text-right font-normal">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <tr className="border-t border-border">
              <th scope="row" className="py-2.5 text-left font-normal text-muted-foreground">Receitas</th>
              {values.map((v, i) => (
                <td key={columns[i]} className="py-2.5 text-right text-foreground">{brl(v.income)}</td>
              ))}
            </tr>
            <tr className="border-t border-border">
              <th scope="row" className="py-2.5 text-left font-normal text-muted-foreground">(−) Despesas</th>
              {values.map((v, i) => (
                <td key={columns[i]} className="py-2.5 text-right text-foreground">{brl(v.expense)}</td>
              ))}
            </tr>
          </tbody>
          <tfoot className="tabular-nums">
            <tr className="border-t border-white/15">
              <th scope="row" className="pt-2.5 text-left font-semibold text-foreground">(=) Resultado</th>
              {values.map((v, i) => (
                <td key={columns[i]} className={cn("pt-2.5 text-right font-semibold", resultTone(v.result))}>
                  {v.result > 0 ? "+" : ""}
                  {brl(v.result)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-5 space-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
        {monthKind !== "future" && (
          <p className={cn("font-medium", variation.improved ? "text-success" : "text-destructive")}>
            {`${variation.improved ? "↗" : "↘"} ${percent}% ${variation.improved ? "melhor" : "pior"} que ${previousMonthLabel.toLowerCase()}`}
          </p>
        )}
        <p>
          {extras.installmentCount > 0 && `${plural(extras.installmentCount, "compra parcelada", "compras parceladas")} · ${brl(extras.installmentToPay)} a pagar · `}
          {`${plural(extras.recurringCount, "recorrente", "recorrentes")} no mês`}
        </p>
        {agenda && <p>{`Agenda do mês: ${brl(extras.agendaIncome)} a receber · ${brl(extras.agendaExpense)} a pagar`}</p>}
        <p className="text-faint">
          Compra no cartão conta no mês da compra. Pagar a fatura não é despesa: só tira dinheiro do caixa. Dívidas e empréstimos ficam só no caixa.
        </p>
      </div>
    </Panel>
  );
};
