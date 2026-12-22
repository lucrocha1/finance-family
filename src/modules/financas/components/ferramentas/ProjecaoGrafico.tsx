import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useChartColors } from "@/lib/chartColors";

import { brl } from "./formato";

/** Um ponto por ano a partir de hoje: `mes` é o lugar no eixo, `rotulo` o ano nele e `quando` o mês do valor (mar/2028). */
export type PontoProjecao = { mes: number; rotulo: string; quando: string; valor: number; posto: number };

type ProjecaoGraficoProps = {
  pontos: PontoProjecao[];
  meta: number | null;
  /** O mês em que a meta é alcançada (dentro do prazo), para a marca. */
  mesDaMeta: number | null;
  descricao: string;
};

const umaCasa = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
/** 280000 → "280 mil", com espaço que não quebra a linha. */
const valorDoEixo = (v: number) =>
  v >= 1_000_000 ? `${umaCasa.format(v / 1_000_000)}\u00a0mi` : v >= 1000 ? `${umaCasa.format(v / 1000)}\u00a0mil` : umaCasa.format(v);

const Dica = ({ active, payload }: { active?: boolean; payload?: { payload?: PontoProjecao }[] }) => {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
      <p className="font-semibold text-foreground">{p.quando}</p>
      <p className="mt-1 flex justify-between gap-4 text-muted-foreground">
        <span>Vai ter</span>
        <span className="tabular-nums text-data">{brl(p.valor)}</span>
      </p>
      <p className="flex justify-between gap-4 text-muted-foreground">
        <span>Você pôs</span>
        <span className="tabular-nums text-foreground">{brl(p.posto)}</span>
      </p>
    </div>
  );
};

const Legenda = ({ children, cinza }: { children: string; cinza?: boolean }) => (
  <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
    <svg width="18" height="6" aria-hidden="true">
      <path d="M0 3h18" stroke={cinza ? "currentColor" : "hsl(var(--data))"} strokeWidth={cinza ? 1.6 : 2.4} strokeDasharray={cinza ? "5 4" : undefined} />
    </svg>
    {children}
  </span>
);

// A projeção ano a ano: quanto vai ter (ciano, com área), o que você pôs (cinza tracejado) e a meta (pontilhada).
export const ProjecaoGrafico = ({ pontos, meta, mesDaMeta, descricao }: ProjecaoGraficoProps) => {
  const colors = useChartColors();
  const rotulos = new Map(pontos.map((p) => [p.mes, p.rotulo]));
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={descricao} className="h-[214px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pontos} margin={{ top: 12, right: 20, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={colors.grid} vertical={false} />
            <XAxis
              dataKey="mes"
              type="number"
              domain={["dataMin", "dataMax"]}
              ticks={pontos.map((p) => p.mes)}
              tickFormatter={(mes: number) => rotulos.get(mes) ?? ""}
              tick={{ fill: colors.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis tick={{ fill: colors.axis, fontSize: 11 }} tickFormatter={valorDoEixo} tickLine={false} axisLine={false} width={60} />
            <Tooltip content={<Dica />} cursor={{ stroke: colors.axis, strokeOpacity: 0.4 }} wrapperStyle={{ outline: "none" }} />
            <Area type="monotone" dataKey="valor" name="Vai ter" stroke="hsl(var(--data))" strokeWidth={2.4} fill="hsl(var(--data))" fillOpacity={0.1} dot={false} isAnimationActive={false} />
            <Line type="linear" dataKey="posto" name="Você pôs" stroke={colors.axis} strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            {meta !== null && <ReferenceLine y={meta} stroke={colors.axis} strokeDasharray="2 4" />}
            {meta !== null && mesDaMeta !== null && <ReferenceDot x={mesDaMeta} y={meta} r={4} fill="hsl(var(--background))" stroke="hsl(var(--data))" strokeWidth={2} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Legenda>quanto vai ter</Legenda>
        <Legenda cinza>o que você pôs</Legenda>
      </div>
    </div>
  );
};
