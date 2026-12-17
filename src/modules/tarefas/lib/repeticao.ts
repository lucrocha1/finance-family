import type { RepeatUnit } from "./tipos";

const SINGULAR: Record<RepeatUnit, string> = { dia: "dia", semana: "semana", mes: "mês", ano: "ano" };
const PLURAL: Record<RepeatUnit, string> = { dia: "dias", semana: "semanas", mes: "meses", ano: "anos" };

export function fraseDaRepeticao(every: number, unit: RepeatUnit): string {
  if (every === 1) return unit === "semana" ? "toda semana" : `todo ${SINGULAR[unit]}`;
  return `a cada ${every} ${PLURAL[unit]}`;
}

export function explicacaoDaRepeticao(every: number, unit: RepeatUnit): string {
  const medida = `${every} ${every === 1 ? SINGULAR[unit] : PLURAL[unit]}`;
  return `A próxima nasce ${medida} depois de você marcar esta como feita.`;
}
