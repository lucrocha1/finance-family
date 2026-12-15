// Cores de gráfico do Flow: tema único escuro. Ciano é dado, verde é positivo,
// vermelho é negativo. Séries múltiplas usam a rampa de ciano, da maior para a menor.

export type ChartColors = {
  income: string;
  expense: string;
  primary: string;
  primarySoft: string;
  brandDark: string;
  accentBright: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  warning: string;
  info: string;
};

/** Rampa de ciano: a maior fatia/série leva o tom mais forte. */
export const DATA_RAMP = ["#22d3ee", "#06b6d4", "#0891b2", "#0e7490", "#155e75"] as const;

/** Cor de "Outros" (o que passa da 5ª posição). */
export const DATA_OTHER = "#3f3f46";

/** Cor da posição `rank` (0 = maior). Fora da rampa vira "Outros". */
export function rampColor(rank: number): string {
  return rank >= 0 && rank < DATA_RAMP.length ? DATA_RAMP[rank] : DATA_OTHER;
}

export const CHART_COLORS: ChartColors = {
  income: "#4ade80",
  expense: "#f87171",
  primary: DATA_RAMP[0],
  primarySoft: "rgba(34, 211, 238, 0.18)",
  brandDark: "#155e75",
  accentBright: DATA_RAMP[0],
  grid: "rgba(255, 255, 255, 0.06)",
  axis: "#8a8a93",
  tooltipBg: "rgba(22, 22, 26, 0.92)",
  tooltipBorder: "rgba(255, 255, 255, 0.09)",
  tooltipText: "#f4f4f5",
  warning: "#f4f4f5",
  info: DATA_RAMP[0],
};

export const useChartColors = (): ChartColors => CHART_COLORS;
