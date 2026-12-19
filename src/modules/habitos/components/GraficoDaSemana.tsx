import { format, parseISO } from "date-fns";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import { CHART_COLORS, rampColor } from "@/lib/chartColors";
import { cn } from "@/lib/utils";
import { DIAS_DA_SEMANA } from "../lib/dias";
import { METRICA_LABEL } from "../lib/tipos";

type DiaDaSemana = { dia: string; trabalho: number; estudo: number; meditacao: number };

const SERIES = [
  { chave: "trabalho", cor: rampColor(0) },
  { chave: "estudo", cor: rampColor(2) },
  { chave: "meditacao", cor: rampColor(4) },
] as const;

const aHoras = (seg: number) => Math.round((seg / 3600) * 100) / 100;

// Barras das três métricas por dia (seg a dom), em horas. Os rótulos embaixo são botões:
// escolhem o dia sem depender de acertar a barra.
export const GraficoDaSemana = ({
  dias,
  diaEscolhido,
  onEscolherDia,
}: {
  dias: DiaDaSemana[];
  diaEscolhido: string;
  onEscolherDia: (dia: string) => void;
}) => {
  const dados = dias.map((d) => ({
    dia: d.dia,
    trabalho: aHoras(d.trabalho),
    estudo: aHoras(d.estudo),
    meditacao: aHoras(d.meditacao),
  }));

  return (
    <div className="space-y-2">
      <ResponsiveContainer width="100%" height={160}>
        <BarChart
          data={dados}
          barCategoryGap="20%"
          onClick={(estado) => {
            const dia = estado?.activeLabel;
            if (typeof dia === "string") onEscolherDia(dia);
          }}
        >
          <XAxis dataKey="dia" hide />
          <Tooltip
            cursor={{ fillOpacity: 0.06 }}
            contentStyle={{
              backgroundColor: CHART_COLORS.tooltipBg,
              border: `1px solid ${CHART_COLORS.tooltipBorder}`,
              borderRadius: "0.75rem",
              color: CHART_COLORS.tooltipText,
            }}
            itemStyle={{ color: CHART_COLORS.tooltipText }}
            labelStyle={{ color: CHART_COLORS.tooltipText }}
            labelFormatter={(dia) => format(parseISO(String(dia)), "dd/MM")}
            formatter={(valor, nome) => [`${valor} h`, METRICA_LABEL[nome as keyof typeof METRICA_LABEL] ?? nome]}
          />
          {SERIES.map(({ chave, cor }) => (
            <Bar key={chave} dataKey={chave} fill={cor} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {dados.map((d) => (
                <Cell key={d.dia} fill={cor} fillOpacity={d.dia === diaEscolhido ? 1 : 0.55} />
              ))}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      <ul aria-label="Legenda" className="flex justify-center gap-4 text-xs text-muted-foreground">
        {SERIES.map(({ chave, cor }) => (
          <li key={chave} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: cor }} />
            {METRICA_LABEL[chave]}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-7 gap-1">
        {dias.map((d, i) => {
          const escolhido = d.dia === diaEscolhido;
          return (
            <button
              key={d.dia}
              type="button"
              aria-pressed={escolhido}
              onClick={() => onEscolherDia(d.dia)}
              className={cn(
                "flex flex-col items-center rounded-full px-1 py-1 text-xs",
                escolhido ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{DIAS_DA_SEMANA[i].curto}</span>
              <span className="tabular-nums text-[10px] text-faint">{format(parseISO(d.dia), "dd/MM")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
