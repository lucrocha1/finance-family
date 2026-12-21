import type { ReactNode } from "react";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { useChartColors } from "@/lib/chartColors";
import { cn } from "@/lib/utils";
import { segmentos, type Periodo, type PontoSerie } from "@/modules/financas/lib/carteira";
import { compactBrl } from "@/modules/financas/components/visao-geral/format";

import { brl, corDoSinal, dataCompleta, sinalBrl } from "./formato";

type EvolucaoGraficoProps = {
  serie: PontoSerie[];
  periodo: Periodo;
  onPeriodo: (p: Periodo) => void;
  /** Mostrado no lugar do gráfico (ex.: a tabela dos pontos ainda não está no banco). */
  aviso?: ReactNode;
  /** Linha embaixo do gráfico (ex.: o mês corrente ainda não foi conferido). */
  rodape?: ReactNode;
  className?: string;
};

type Ponto = PontoSerie & { solido: number | null; tracejado: number | null };

const Dica = ({ active, payload }: { active?: boolean; payload?: { payload?: Ponto }[] }) => {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const rendimento = p.valor - p.investido;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
      <p className="font-semibold text-foreground">{`${p.rotulo === "hoje" ? "Hoje" : "Fim do mês"}, ${dataCompleta(p.data)}`}</p>
      <p className="mt-1 flex justify-between gap-4 text-muted-foreground">
        <span>Valor</span>
        <span className="tabular-nums text-data">{brl(p.valor)}</span>
      </p>
      <p className="flex justify-between gap-4 text-muted-foreground">
        <span>Investido</span>
        <span className="tabular-nums text-foreground">{brl(p.investido)}</span>
      </p>
      <p className="flex justify-between gap-4 text-muted-foreground">
        <span>Rendimento</span>
        <span className={cn("tabular-nums", corDoSinal(rendimento))}>{sinalBrl(rendimento)}</span>
      </p>
      <p className="mt-1 text-faint">{p.conferido ? "valores conferidos no mês" : "estimado"}</p>
    </div>
  );
};

const Legenda = ({ children, tracejado, cinza }: { children: string; tracejado?: boolean; cinza?: boolean }) => (
  <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
    <svg width="18" height="6" aria-hidden="true">
      <path d="M0 3h18" stroke={cinza ? "currentColor" : "hsl(var(--data))"} strokeWidth={cinza ? 1.5 : 2.5} strokeDasharray={tracejado ? "4 3" : undefined} />
    </svg>
    {children}
  </span>
);

// Evolução investido × valor, mês a mês. O valor é sólido entre meses conferidos (com ponto de valor) e tracejado
// onde um dos lados é estimado; as bolinhas marcam os meses conferidos.
export const EvolucaoGrafico = ({ serie, periodo, onPeriodo, aviso, rodape, className }: EvolucaoGraficoProps) => {
  const colors = useChartColors();
  const { solido, tracejado } = segmentos(serie);
  const dados: Ponto[] = serie.map((p, i) => ({ ...p, solido: solido[i], tracejado: tracejado[i] }));

  return (
    <section aria-label="Evolução" className={cn("glass flex min-w-0 flex-col gap-3 rounded-xl px-5 pb-4 pt-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-[15px] font-medium text-foreground">Evolução</h2>
          <Legenda>Valor</Legenda>
          <Legenda cinza>Investido</Legenda>
          <Legenda tracejado>Estimado</Legenda>
        </div>
        <SegmentedControl
          size="sm"
          aria-label="Período"
          value={periodo}
          onChange={onPeriodo}
          options={[
            { value: "6m", label: "6m" },
            { value: "12m", label: "12m" },
            { value: "tudo", label: "Tudo" },
          ]}
        />
      </div>
      {aviso ? (
        <div className="grid min-h-[160px] place-items-center rounded-lg bg-white/3 px-4 text-center text-sm text-muted-foreground">{aviso}</div>
      ) : (
        <div className="h-[220px] sm:h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dados} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={colors.grid} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fill: colors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
              <YAxis tick={{ fill: colors.axis, fontSize: 11 }} tickFormatter={(v: number) => compactBrl(v)} tickLine={false} axisLine={false} width={80} domain={["auto", "auto"]} />
              <Tooltip content={<Dica />} cursor={{ stroke: colors.axis, strokeOpacity: 0.4 }} wrapperStyle={{ outline: "none" }} />
              <Line type="linear" dataKey="investido" name="Investido" stroke={colors.axis} strokeWidth={1.6} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="tracejado" name="Estimado" stroke="hsl(var(--data))" strokeWidth={2.2} strokeDasharray="6 5" dot={false} connectNulls={false} isAnimationActive={false} />
              <Line
                type="linear"
                dataKey="solido"
                name="Valor"
                stroke="hsl(var(--data))"
                strokeWidth={2.6}
                dot={{ r: 3.5, fill: "hsl(var(--background))", stroke: "hsl(var(--data))", strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {rodape && <div className="text-[12.5px] text-muted-foreground">{rodape}</div>}
    </section>
  );
};
