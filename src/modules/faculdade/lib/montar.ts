// O rascunho que "Montar o semestre" mostra antes de ele escolher. As fontes dos dados estão em
// grade.ts, turmas.ts e calendario.ts (lidas em 25/12/2026).
import { CALENDARIO } from "./calendario";
import { OBRIGATORIAS } from "./grade";
import { choques, problemaDosBlocos } from "./horario";
import { TURMAS } from "./turmas";
import type { Bloco, DiaSemAula, Materia, Semestre } from "./tipos";

export type MateriaNova = Pick<
  Materia,
  "code" | "name" | "short_name" | "kind" | "class_credits" | "work_credits" | "class_code" | "slots"
>;

export type Rascunho = {
  number: number;
  name: string;
  starts_on: string; // "" quando o app não tem o calendário
  ends_on: string;
  days_off: DiaSemAula[];
  materias: MateriaNova[];
};

// Sempre cópias: a tela edita o horário, e os dados prontos não podem mudar junto.
export function turmasDe(code: string | null, starts_on: string): Record<string, Bloco[]> {
  if (!code || !starts_on) return {};
  const periodo = `${starts_on.slice(0, 4)}/${starts_on.slice(5, 7) <= "06" ? 1 : 2}`;
  const turmas = TURMAS[periodo]?.[code] ?? {};
  return Object.fromEntries(Object.entries(turmas).map(([turma, blocos]) => [turma, blocos.map((b) => ({ ...b }))]));
}

export function rascunhoDoSemestre(existentes: Semestre[], hoje: string): Rascunho {
  const number = Math.max(0, ...existentes.map((s) => s.number)) + 1;
  const ultimoFim = existentes.reduce((fim, s) => (s.ends_on > fim ? s.ends_on : fim), "");
  const periodo = CALENDARIO.find((p) => p.ends_on > hoje && p.starts_on > ultimoFim);
  const starts_on = periodo?.starts_on ?? "";

  const materias = OBRIGATORIAS.filter((m) => m.semestre === number).map((m): MateriaNova => {
    const [turma, slots] = Object.entries(turmasDe(m.code, starts_on))[0] ?? [null, []];
    return {
      code: m.code,
      name: m.name,
      short_name: m.short_name,
      kind: "obrigatoria",
      class_credits: m.class_credits,
      work_credits: m.work_credits,
      class_code: turma,
      slots,
    };
  });

  return {
    number,
    name: periodo ? `${periodo.metade}º semestre de ${periodo.ano}` : `${number}º semestre`,
    starts_on,
    ends_on: periodo?.ends_on ?? "",
    days_off: (periodo?.days_off ?? []).map((d) => ({ ...d })),
    materias,
  };
}

export const PROBLEMA_DOS_DIAS = "Confira as datas dos dias sem aula.";

// O banco só aceita ano começado em 1 ou 2: "0027" é um ano ainda sendo digitado.
export const dataInteira = (dia: string) => /^[12]\d{3}-\d{2}-\d{2}$/.test(dia);

type Cabecalho = Pick<Rascunho, "name" | "starts_on" | "ends_on" | "days_off">;

/** As regras do nome e das datas: valem em Montar e em "Editar semestre". */
export function problemaDoSemestre(r: Cabecalho): string | null {
  if (!r.name.trim()) return "Dê um nome ao semestre.";
  if (!dataInteira(r.starts_on) || !dataInteira(r.ends_on)) return "Diga quando as aulas começam e terminam.";
  if (r.ends_on <= r.starts_on) return "As aulas precisam terminar depois de começar.";
  if (r.days_off.some((d) => !dataInteira(d.from) || !dataInteira(d.to) || d.to < d.from)) return PROBLEMA_DOS_DIAS;
  return null;
}

// O que impede "Começar o semestre", para dizer o que consertar. Não é tudo o que o banco recusa: o tamanho do
// nome, o limite de blocos e o bloco torto são da tela (lib/tela.ts). Matéria sem horário passa: dá para definir depois.
export function problemaDoRascunho(r: Rascunho): string | null {
  const doSemestre = problemaDoSemestre(r);
  if (doSemestre) return doSemestre;
  if (r.materias.length === 0) return "Deixe pelo menos uma matéria.";
  const repetida = r.materias.find((m) => problemaDosBlocos(m.slots));
  if (repetida) return `${repetida.short_name} tem duas aulas no mesmo horário.`;
  const [choque] = choques(r.materias);
  return choque ? `${choque[0]} e ${choque[1]} caem no mesmo horário.` : null;
}
