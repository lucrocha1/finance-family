import { addDays, addMinutes, parseISO, startOfWeek } from "date-fns";
import { isoDoDia } from "./dias";
import type { Metrica, MetricEntry } from "./tipos";

const DOZE_HORAS_MS = 12 * 60 * 60 * 1000;

/** Segundos do registro: lançado (value), fechado (fim − início) ou rodando (agora − início, até o planejado). */
export function segundosDoRegistro(e: MetricEntry, agoraMs: number): number {
  if (e.value !== null) return Math.max(0, Math.round(e.value * 60));
  if (!e.started_at) return 0;
  const inicio = parseISO(e.started_at).getTime();
  if (e.ended_at) return Math.max(0, Math.floor((parseISO(e.ended_at).getTime() - inicio) / 1000));
  const decorrido = Math.max(0, Math.floor((agoraMs - inicio) / 1000));
  return e.planned_minutes ? Math.min(decorrido, e.planned_minutes * 60) : decorrido;
}

export function totalDoDia(es: MetricEntry[], metrica: Metrica, dia: string, agoraMs: number): number {
  return es
    .filter((e) => e.metric === metrica && e.day === dia)
    .reduce((soma, e) => soma + segundosDoRegistro(e, agoraMs), 0);
}

export function semanaDe(dia: string): { de: string; ate: string } {
  const segunda = startOfWeek(parseISO(dia), { weekStartsOn: 1 });
  return { de: isoDoDia(segunda), ate: isoDoDia(addDays(segunda, 6)) };
}

export function totaisDaSemana(
  es: MetricEntry[],
  de: string,
  agoraMs: number,
): { dia: string; trabalho: number; estudo: number; meditacao: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const dia = isoDoDia(addDays(parseISO(de), i));
    return {
      dia,
      trabalho: totalDoDia(es, "trabalho", dia, agoraMs),
      estudo: totalDoDia(es, "estudo", dia, agoraMs),
      meditacao: totalDoDia(es, "meditacao", dia, agoraMs),
    };
  });
}

/** ISO do fim previsto de uma meditação rodando que já passou do tempo escolhido; senão null. */
export function fimDaMeditacaoVencida(e: MetricEntry, agoraMs: number): string | null {
  if (e.metric !== "meditacao" || !e.started_at || e.ended_at || !e.planned_minutes) return null;
  const fim = addMinutes(parseISO(e.started_at), e.planned_minutes);
  return agoraMs >= fim.getTime() ? fim.toISOString() : null;
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

export function formatarCronometro(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${doisDigitos(m)}:${doisDigitos(s)}` : `${doisDigitos(m)}:${doisDigitos(s)}`;
}

export function formatarDuracao(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  if (total < 3600) return `${Math.floor(total / 60)} min`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return m === 0 ? `${h}h` : `${h}h${doisDigitos(m)}`;
}

export function rodandoHaMuito(e: MetricEntry, agoraMs: number): boolean {
  if (!e.started_at || e.ended_at || e.value !== null) return false;
  return agoraMs - parseISO(e.started_at).getTime() >= DOZE_HORAS_MS;
}

/** Sessões fechadas, de outros registros, cujo intervalo cruza o de `e`. */
export function sobrepostas(
  e: Pick<MetricEntry, "id" | "started_at" | "ended_at">,
  outras: MetricEntry[],
): MetricEntry[] {
  if (!e.started_at) return [];
  const ini = parseISO(e.started_at).getTime();
  const fim = e.ended_at ? parseISO(e.ended_at).getTime() : Infinity;
  return outras.filter((o) => {
    if (o.id === e.id || !o.started_at || !o.ended_at) return false;
    return ini < parseISO(o.ended_at).getTime() && parseISO(o.started_at).getTime() < fim;
  });
}
