import { addDays, differenceInCalendarDays, format, getDay } from "date-fns";
import { minutos } from "./horario";
import type { Materia, Semestre } from "./tipos";

const COMECO_DA_NOITE = "18:00";

// Pelos componentes, no fuso local: new Date("AAAA-MM-DD") é UTC e voltaria um dia no Brasil.
export function paraData(dia: string): Date {
  const [ano, mes, numero] = dia.split("-").map(Number);
  return new Date(ano, mes - 1, numero);
}
const paraDia = (data: Date) => format(data, "yyyy-MM-dd");
const diaDaSemana = (data: Date) => getDay(data) || 7; // 1 = segunda, 7 = domingo

export type Aula = { courseId: string; curto: string; start: string; end: string };

// O que contém hoje; senão, o próximo a começar; senão, o último.
export function semestreDaTela(semestres: Semestre[], hoje: string): Semestre | null {
  const emOrdem = [...semestres].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  return (
    emOrdem.find((s) => s.starts_on <= hoje && hoje <= s.ends_on) ??
    emOrdem.find((s) => s.starts_on > hoje) ??
    emOrdem[emOrdem.length - 1] ??
    null
  );
}

const diaSemAula = (s: Semestre, dia: string) => s.days_off.find((d) => d.from <= dia && dia <= d.to);

export function aulasDoDia(s: Semestre, materias: Materia[], dia: string): Aula[] {
  if (dia < s.starts_on || dia > s.ends_on || diaSemAula(s, dia)) return [];
  const semana = diaDaSemana(paraData(dia));
  return materias
    .filter((m) => m.term_id === s.id && m.result === "cursando")
    .flatMap((m) =>
      m.slots
        .filter((b) => b.weekday === semana)
        .map((b) => ({ courseId: m.id, curto: m.short_name, start: b.start, end: b.end })),
    )
    .sort((a, b) => minutos(a.start) - minutos(b.start));
}

export type SituacaoDoDia =
  | { tipo: "aula"; aulas: Aula[] }
  | { tipo: "sem-aula"; motivo: string | null; proxima: { dia: string; aulas: Aula[] } | null }
  | { tipo: "antes"; dias: number }
  | { tipo: "depois" };

function proximaAula(s: Semestre, materias: Materia[], hoje: string) {
  for (let data = addDays(paraData(hoje), 1); paraDia(data) <= s.ends_on; data = addDays(data, 1)) {
    const aulas = aulasDoDia(s, materias, paraDia(data));
    if (aulas.length) return { dia: paraDia(data), aulas };
  }
  return null;
}

export function situacaoDoDia(s: Semestre, materias: Materia[], hoje: string): SituacaoDoDia {
  if (hoje < s.starts_on) {
    return { tipo: "antes", dias: differenceInCalendarDays(paraData(s.starts_on), paraData(hoje)) };
  }
  if (hoje > s.ends_on) return { tipo: "depois" };
  const aulas = aulasDoDia(s, materias, hoje);
  if (aulas.length) return { tipo: "aula", aulas };
  return { tipo: "sem-aula", motivo: diaSemAula(s, hoje)?.reason || null, proxima: proximaAula(s, materias, hoje) };
}

export type BotaoDeFalta = { rotulo: string; aulas: Aula[] };

// "A noite toda" só com duas aulas à noite, para nunca marcar junto uma aula da manhã.
export function botoesDeFalta(aulas: Aula[]): BotaoDeFalta[] {
  if (aulas.length === 0) return [];
  if (aulas.length === 1) return [{ rotulo: "Faltei", aulas }];
  if (aulas.length === 2 && aulas.every((a) => a.start >= COMECO_DA_NOITE)) {
    return [
      { rotulo: "Faltei a noite toda", aulas },
      { rotulo: "Só a primeira", aulas: [aulas[0]] },
      { rotulo: "Só a segunda", aulas: [aulas[1]] },
    ];
  }
  return [
    { rotulo: "Faltei a tudo", aulas },
    ...aulas.map((a) => ({ rotulo: `${a.start} ${a.curto}`, aulas: [a] })),
  ];
}

// A semana da grade, de segunda a sexta (ou sábado). No fim de semana já é a seguinte; com aula no sábado,
// o sábado ainda é desta.
export function diasDaSemana(hoje: string, semanas: number, comSabado: boolean): string[] {
  const data = paraData(hoje);
  const semana = diaDaSemana(data);
  const segunda = addDays(data, 1 - semana + (semana > (comSabado ? 6 : 5) ? 7 : 0) + semanas * 7);
  return Array.from({ length: comSabado ? 6 : 5 }, (_, i) => paraDia(addDays(segunda, i)));
}
