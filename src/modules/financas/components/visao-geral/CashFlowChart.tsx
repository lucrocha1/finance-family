import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useChartColors } from "@/lib/chartColors";
import { cn } from "@/lib/utils";
import type { CashSeriesDay } from "@/modules/financas/lib/cashSeries";
import { brl, compactBrl, isoToDate } from "./format";

type CashFlowChartProps = {
  series: CashSeriesDay[];
  /** Dia de hoje no mês visto; null fora do mês atual (sem a marca "Hoje"). */
  todayDay: number | null;
};

const weekdayDate = (iso: string) => {
  const date = isoToDate(iso);
  const weekday = date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`;
};

type TooltipProps = { active?: boolean; payload?: { payload?: CashSeriesDay }[] };

// Dica do dia: o saldo (realizado e/ou previsto) e o que entrou e saiu, com o nome de cada lançamento.
const DayTooltip = ({ active, payload }: TooltipProps) => {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="max-w-[260px] rounded-xl border border-border bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-md">
      <p className="text-xs font-semibold text-foreground">{weekdayDate(day.date)}</p>
      {day.realized !== null && (
        <p className="mt-1 flex justify-between gap-4 text-xs text-muted-foreground">
          <span>Saldo</span>
          <span className="tabular-nums text-foreground">{brl(day.realized)}</span>
        </p>
      )}
      {day.projected !== null && (day.realized === null || day.projected !== day.realized) && (
        <p className="mt-1 flex justify-between gap-4 text-xs text-muted-foreground">
          <span>Previsto</span>
          <span className="tabular-nums text-foreground">{brl(day.projected)}</span>
        </p>
      )}
      {day.items.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-border pt-2">
          {day.items.slice(0, 6).map((item, index) => (
            <li key={`${item.label}-${index}`} className="flex justify-between gap-4 text-xs">
              <span className="truncate text-muted-foreground">{item.label}</span>
              <span className={cn("shrink-0 tabular-nums", item.amount >= 0 ? "text-success" : "text-destructive")}>
                {item.amount > 0 ? "+" : ""}
                {brl(item.amount)}
              </span>
            </li>
          ))}
          {day.items.length > 6 && <li className="text-xs text-faint">e mais {day.items.length - 6}</li>}
        </ul>
      )}
    </div>
  );
};

// Saldo do caixa dia a dia: linha cheia até hoje (realizado), tracejada até o fim do mês (previsto).
export const CashFlowChart = ({ series, todayDay }: CashFlowChartProps) => {
  const colors = useChartColors();
  return (
    <div className="h-[220px] sm:h-[260px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={series} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="caixaRealizado" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--data))" stopOpacity={0.35} />
              <stop offset="100%" stopColor="hsl(var(--data))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={colors.grid} vertical={false} />
          <XAxis dataKey="day" tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis tick={{ fill: colors.axis, fontSize: 11 }} tickFormatter={(value: number) => compactBrl(value)} tickLine={false} axisLine={false} width={72} domain={["auto", "auto"]} />
          <Tooltip content={<DayTooltip />} cursor={{ stroke: colors.axis, strokeOpacity: 0.4 }} wrapperStyle={{ outline: "none" }} />
          {todayDay !== null && (
            <ReferenceLine x={todayDay} stroke={colors.axis} strokeDasharray="2 4" label={{ value: "Hoje", position: "insideTopLeft", fill: colors.axis, fontSize: 11 }} />
          )}
          <Area type="monotone" dataKey="realized" name="Realizado" stroke="hsl(var(--data))" strokeWidth={2} fill="url(#caixaRealizado)" connectNulls={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="projected" name="Previsto" stroke="hsl(var(--data))" strokeWidth={2} strokeDasharray="6 5" dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
