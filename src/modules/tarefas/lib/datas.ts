import { addDays, differenceInCalendarDays, format, nextMonday, parseISO } from "date-fns";
import type { Task } from "./tipos";

export function isoDoDia(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export type GrupoData = "atrasadas" | "hoje" | "amanha" | "proximos7" | "depois" | "semData";

export const GRUPOS_DATA: { id: GrupoData; titulo: string }[] = [
  { id: "atrasadas", titulo: "Atrasadas" },
  { id: "hoje", titulo: "Hoje" },
  { id: "amanha", titulo: "Amanhã" },
  { id: "proximos7", titulo: "Próximos 7 dias" },
  { id: "depois", titulo: "Depois" },
  { id: "semData", titulo: "Sem data" },
];

type Tom = "atrasado" | "hoje" | "normal";

/** Dias de `iso` até `hoje` (positivo = no futuro). */
function diasAte(iso: string, hoje: string): number {
  return differenceInCalendarDays(parseISO(iso), parseISO(hoje));
}

export function dataDeReferencia(t: Pick<Task, "do_date" | "due_date">): string | null {
  return t.do_date ?? t.due_date;
}

export function grupoDaTarefa(t: Pick<Task, "do_date" | "due_date">, hoje: string): GrupoData {
  if (t.due_date && diasAte(t.due_date, hoje) < 0) return "atrasadas";
  if (t.due_date && diasAte(t.due_date, hoje) === 0) return "hoje";
  const ref = dataDeReferencia(t);
  if (!ref) return "semData";
  const dias = diasAte(ref, hoje);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "amanha";
  if (dias <= 7) return "proximos7";
  return "depois";
}

export function formatarData(iso: string, hoje: string): string {
  const d = parseISO(iso);
  return d.getFullYear() === parseISO(hoje).getFullYear() ? format(d, "dd/MM") : format(d, "dd/MM/yyyy");
}

export function desde(t: Pick<Task, "do_date">, hoje: string): string | null {
  if (!t.do_date || diasAte(t.do_date, hoje) >= 0) return null;
  return `desde ${formatarData(t.do_date, hoje)}`;
}

/** Cor do texto do prazo (design system: vencido vermelho, hoje amarelo). */
export const COR_DO_PRAZO = { atrasado: "text-destructive", hoje: "text-warning", normal: "text-muted-foreground" } as const;

export function textoDoPrazo(due: string, hoje: string): { texto: string; tom: Tom } {
  const dias = diasAte(due, hoje);
  if (dias < -1) return { texto: `prazo venceu há ${-dias} dias`, tom: "atrasado" };
  if (dias === -1) return { texto: "prazo venceu ontem", tom: "atrasado" };
  if (dias === 0) return { texto: "prazo hoje", tom: "hoje" };
  if (dias === 1) return { texto: "prazo amanhã", tom: "normal" };
  return { texto: `prazo ${formatarData(due, hoje)}`, tom: "normal" };
}

export function textoDoPrazoProjeto(due: string, hoje: string): { texto: string; tom: Tom } {
  const dias = diasAte(due, hoje);
  if (dias < 0) return { texto: `atrasado ${-dias} ${dias === -1 ? "dia" : "dias"}`, tom: "atrasado" };
  if (dias === 0) return { texto: "vence hoje", tom: "hoje" };
  if (dias === 1) return { texto: "falta 1 dia", tom: "normal" };
  return { texto: `faltam ${dias} dias`, tom: "normal" };
}

export function atalhosDeData(hoje: string): { label: string; valor: string | null }[] {
  const h = parseISO(hoje);
  return [
    { label: "Hoje", valor: isoDoDia(h) },
    { label: "Amanhã", valor: isoDoDia(addDays(h, 1)) },
    { label: "Próxima semana", valor: isoDoDia(nextMonday(h)) },
    { label: "Sem data", valor: null },
  ];
}
