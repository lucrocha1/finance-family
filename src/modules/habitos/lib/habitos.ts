import { addDays, parseISO, startOfDay, startOfWeek } from "date-fns";
import { ehDoDia, isoDoDia } from "./dias";
import { PARTE_LABEL } from "./tipos";
import type { Habit, HabitDay, ParteDoDia, SituacaoDoDia } from "./tipos";

const ORDEM_PARTE: Record<ParteDoDia, number> = { manha: 0, tarde: 1, noite: 2 };

export function situacaoDoDia(habitId: string, dias: HabitDay[], dia: string): SituacaoDoDia {
  const marca = dias.find((d) => d.habit_id === habitId && d.day === dia);
  return marca ? marca.status : "a_fazer";
}

export function ordenarHabitos(hs: Habit[]): Habit[] {
  return [...hs].sort(
    (a, b) =>
      ORDEM_PARTE[a.part_of_day] - ORDEM_PARTE[b.part_of_day] ||
      a.position - b.position ||
      a.name.localeCompare(b.name, "pt-BR"),
  );
}

export type GrupoDeHoje = {
  id: ParteDoDia | "fora";
  titulo: string;
  habitos: Habit[];
  feitos: number;
};

export function agruparDeHoje(hs: Habit[], dias: HabitDay[], hoje: string): GrupoDeHoje[] {
  const ativos = ordenarHabitos(hs.filter((h) => !h.archived_at));
  const grupos: GrupoDeHoje[] = (["manha", "tarde", "noite"] as const).map((parte) => {
    const habitos = ativos.filter((h) => ehDoDia(h, hoje) && h.part_of_day === parte);
    return {
      id: parte,
      titulo: PARTE_LABEL[parte],
      habitos,
      feitos: habitos.filter((h) => situacaoDoDia(h.id, dias, hoje) === "feito").length,
    };
  });
  const fora = ativos.filter((h) => !ehDoDia(h, hoje));
  return [
    ...grupos.filter((g) => g.habitos.length > 0),
    ...(fora.length > 0 ? [{ id: "fora" as const, titulo: "Fora de hoje", habitos: fora, feitos: 0 }] : []),
  ];
}

export function resumoDeHoje(hs: Habit[], dias: HabitDay[], hoje: string): { feitos: number; total: number } {
  const deHoje = hs.filter((h) => !h.archived_at && ehDoDia(h, hoje));
  return {
    feitos: deHoje.filter((h) => situacaoDoDia(h.id, dias, hoje) === "feito").length,
    total: deHoje.length,
  };
}

export type EstadoDaCelula = "feito" | "faltou" | "fora" | "antes" | "futuro";

export function gradeDoHistorico(
  h: Habit,
  dias: HabitDay[],
  hoje: string,
): { semanas: { dia: string; estado: EstadoDaCelula }[][]; feitos: number; devidos: number } {
  const criado = isoDoDia(startOfDay(parseISO(h.created_at)));
  const inicio = addDays(startOfWeek(parseISO(hoje), { weekStartsOn: 1 }), -21);
  let feitos = 0;
  let faltas = 0;
  const semanas = Array.from({ length: 4 }, (_, s) =>
    Array.from({ length: 7 }, (_, i) => {
      const dia = isoDoDia(addDays(inicio, s * 7 + i));
      let estado: EstadoDaCelula;
      if (dia > hoje) estado = "futuro";
      else if (dia < criado) estado = "antes";
      else if (!ehDoDia(h, dia)) estado = "fora";
      else if (situacaoDoDia(h.id, dias, dia) === "feito") estado = "feito";
      else estado = "faltou";
      if (estado === "feito") feitos += 1;
      if (estado === "faltou") faltas += 1;
      return { dia, estado };
    }),
  );
  return { semanas, feitos, devidos: feitos + faltas };
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Um hábito ativo, ainda sem métrica, que já é "Meditar" no nome (Meditar, Meditação, meditacao...). */
export function habitoParaLigarAMeditacao(hs: Habit[]): Habit | null {
  return ordenarHabitos(hs).find((h) => !h.archived_at && h.metric === null && semAcento(h.name).startsWith("medit")) ?? null;
}
