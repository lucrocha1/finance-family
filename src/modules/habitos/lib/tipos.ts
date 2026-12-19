export type ParteDoDia = "manha" | "tarde" | "noite";
export type Metrica = "trabalho" | "estudo" | "meditacao";
export type SituacaoDoDia = "a_fazer" | "fazendo" | "feito";

export type Habit = {
  id: string;
  name: string;
  /** 1 = segunda … 7 = domingo. */
  weekdays: number[];
  part_of_day: ParteDoDia;
  position: number;
  metric: "meditacao" | null;
  link_path: string | null;
  archived_at: string | null;
  created_at: string;
};

/** Só existe linha para "fazendo" e "feito"; "a fazer" é a falta dela. */
export type HabitDay = {
  id: string;
  habit_id: string;
  day: string;
  status: "fazendo" | "feito";
};

export type MetricEntry = {
  id: string;
  metric: Metrica;
  /** Dia (YYYY-MM-DD) em que a sessão começou. */
  day: string;
  started_at: string | null;
  ended_at: string | null;
  planned_minutes: number | null;
  /** Minutos lançados à mão, sem início nem fim. */
  value: number | null;
  created_at: string;
};

export const PARTE_LABEL: Record<ParteDoDia, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
};

export const METRICA_LABEL: Record<Metrica, string> = {
  trabalho: "Trabalho",
  estudo: "Estudo",
  meditacao: "Meditação",
};

export const SITUACAO_LABEL: Record<SituacaoDoDia, string> = {
  a_fazer: "A fazer",
  fazendo: "Fazendo",
  feito: "Feito",
};
