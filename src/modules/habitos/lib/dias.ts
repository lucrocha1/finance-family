import { format, getISODay, parseISO } from "date-fns";
import type { Habit } from "./tipos";

export function isoDoDia(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

/** 1 = segunda … 7 = domingo. */
export function diaDaSemana(dia: string): number {
  return getISODay(parseISO(dia));
}

export function ehDoDia(h: Pick<Habit, "weekdays">, dia: string): boolean {
  return h.weekdays.includes(diaDaSemana(dia));
}

export const DIAS_DA_SEMANA: { n: number; curto: string }[] = [
  { n: 1, curto: "seg" },
  { n: 2, curto: "ter" },
  { n: 3, curto: "qua" },
  { n: 4, curto: "qui" },
  { n: 5, curto: "sex" },
  { n: 6, curto: "sáb" },
  { n: 7, curto: "dom" },
];

export function normalizarDias(weekdays: number[]): number[] {
  return [...new Set(weekdays)].sort((a, b) => a - b);
}

export function textoDosDias(weekdays: number[]): string {
  const dias = normalizarDias(weekdays);
  const chave = dias.join(",");
  if (chave === "1,2,3,4,5,6,7") return "Todo dia";
  if (chave === "1,2,3,4,5") return "Seg a sex";
  if (chave === "6,7") return "Fim de semana";
  return dias.map((n) => DIAS_DA_SEMANA.find((d) => d.n === n)?.curto ?? "").join(" · ");
}
