import { endOfMonth, endOfWeek, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { formatarData, isoDoDia } from "./datas";
import type { Task } from "./tipos";

// O filtro de período de Tarefas. A semana começa na segunda.

export type PeriodoRapido = "todas" | "hoje" | "semana" | "mes";
export type Periodo = { tipo: PeriodoRapido } | { tipo: "personalizado"; de: string; ate: string };
export type Intervalo = { de: string; ate: string };

export const PERIODOS_RAPIDOS: PeriodoRapido[] = ["todas", "hoje", "semana", "mes"];

const NOME: Record<PeriodoRapido, string> = { todas: "Todas", hoje: "Hoje", semana: "Esta semana", mes: "Este mês" };

export function intervaloDoPeriodo(p: Periodo, hoje: string): Intervalo | null {
  const h = parseISO(hoje);
  switch (p.tipo) {
    case "todas":
      return null;
    case "hoje":
      return { de: hoje, ate: hoje };
    case "semana":
      return { de: isoDoDia(startOfWeek(h, { weekStartsOn: 1 })), ate: isoDoDia(endOfWeek(h, { weekStartsOn: 1 })) };
    case "mes":
      return { de: isoDoDia(startOfMonth(h)), ate: isoDoDia(endOfMonth(h)) };
    case "personalizado":
      return { de: p.de, ate: p.ate };
  }
}

/**
 * Aberta: entra se a data de quando fazer ou o prazo cai no período; se o período inclui hoje, entra
 * também a que ficou de antes (ainda está pendente). Feita ou cancelada: entra pelo dia em que foi fechada.
 */
export function tarefaNoPeriodo(t: Task, { de, ate }: Intervalo, hoje: string): boolean {
  if (t.status === "feito" || t.status === "cancelado") {
    if (!t.completed_at) return false;
    const dia = isoDoDia(new Date(t.completed_at));
    return de <= dia && dia <= ate;
  }
  const datas = [t.do_date, t.due_date].filter((d): d is string => d !== null);
  if (datas.some((d) => de <= d && d <= ate)) return true;
  const incluiHoje = de <= hoje && hoje <= ate;
  return incluiHoje && datas.some((d) => d < hoje);
}

export function filtrarPorPeriodo(tarefas: Task[], intervalo: Intervalo | null, hoje: string): Task[] {
  if (!intervalo) return tarefas;
  return tarefas.filter((t) => tarefaNoPeriodo(t, intervalo, hoje));
}

export function textoDoPeriodo(p: Periodo, hoje: string): string {
  if (p.tipo !== "personalizado") return NOME[p.tipo];
  if (p.de === p.ate) return formatarData(p.de, hoje);
  return `${formatarData(p.de, hoje)} – ${formatarData(p.ate, hoje)}`;
}
