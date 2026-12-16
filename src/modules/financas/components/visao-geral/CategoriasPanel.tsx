import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { toCategorySlices } from "@/lib/categorySlices";
import { groupByCategory, type ResultTx } from "@/modules/financas/lib/monthResult";
import { brl, compactBrl } from "./format";
import { Panel } from "./Panel";

type CategoriasPanelProps = {
  transactions: ResultTx[];
  debtPaymentTxIds: Set<string>;
  loading: boolean;
};

type Tipo = "expense" | "income";
type Situacao = "done" | "pending";

const SITUACOES: Record<Tipo, { value: Situacao; label: string }[]> = {
  expense: [
    { value: "done", label: "Pago" },
    { value: "pending", label: "A pagar" },
  ],
  income: [
    { value: "done", label: "Recebido" },
    { value: "pending", label: "A receber" },
  ],
};

type SliceTooltipProps = { active?: boolean; payload?: { payload?: { name?: string; value?: number; percentage?: number; color?: string } }[] };

const SliceTooltip = ({ active, payload }: SliceTooltipProps) => {
  const slice = payload?.[0]?.payload;
  if (!active || !slice) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-md">
      <div className="mb-1 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: slice.color }} />
        <span className="text-xs font-semibold text-foreground">{slice.name}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-semibold tabular-nums text-foreground">{brl(Number(slice.value || 0))}</span>
        <span className="text-xs text-muted-foreground">{(slice.percentage ?? 0).toFixed(1).replace(".", ",")}%</span>
      </div>
    </div>
  );
};

// Por categoria: despesas (pago / a pagar) ou receitas (recebido / a receber) do mês, 5 maiores e "Outros".
export const CategoriasPanel = ({ transactions, debtPaymentTxIds, loading }: CategoriasPanelProps) => {
  const [tipo, setTipo] = useState<Tipo>("expense");
  const [situacao, setSituacao] = useState<Situacao>("done");

  const { rows, total } = useMemo(
    () => toCategorySlices(groupByCategory(transactions, { type: tipo, situation: situacao, debtPaymentTxIds }), 5),
    [transactions, tipo, situacao, debtPaymentTxIds],
  );

  return (
    <Panel
      title="Por categoria"
      aside={
        <div className="flex flex-wrap gap-2">
          <SegmentedControl
            size="sm"
            aria-label="Despesas ou receitas"
            value={tipo}
            onChange={setTipo}
            options={[
              { value: "expense", label: "Despesas" },
              { value: "income", label: "Receitas" },
            ]}
          />
          <SegmentedControl size="sm" aria-label="Situação" value={situacao} onChange={setSituacao} options={SITUACOES[tipo]} />
        </div>
      }
    >
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <div className="relative aspect-square h-[180px] w-full max-w-[180px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              {rows.length ? (
                <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {rows.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
              ) : (
                <Pie data={[{ value: 1 }]} dataKey="value" innerRadius="62%" outerRadius="90%" stroke="none" fill="hsl(var(--border))" isAnimationActive={false} />
              )}
              <Tooltip content={<SliceTooltip />} cursor={false} wrapperStyle={{ outline: "none" }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-sm font-semibold tabular-nums text-foreground">{compactBrl(total)}</p>
            <p className="text-[10px] tracking-wider text-muted-foreground">TOTAL</p>
          </div>
        </div>

        <div className="w-full min-w-0 space-y-2.5">
          {rows.length ? (
            rows.map((slice) => (
              <div key={slice.key} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: slice.color }} />
                    <span className="truncate text-foreground">{slice.name}</span>
                  </span>
                  <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                    <span className="font-medium text-foreground">{brl(slice.value)}</span>
                    <span className="w-10 text-right text-xs text-muted-foreground">{slice.percentage.toFixed(0)}%</span>
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-white/6">
                  <div className="h-1 rounded-full" style={{ width: `${slice.percentage}%`, backgroundColor: slice.color }} />
                </div>
              </div>
            ))
          ) : (
            !loading && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {tipo === "expense" ? "Sem despesas no período" : "Sem receitas no período"}
              </p>
            )
          )}
        </div>
      </div>
    </Panel>
  );
};
