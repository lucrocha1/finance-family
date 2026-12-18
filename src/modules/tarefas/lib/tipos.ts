export type TaskStatus = "a_fazer" | "fazendo" | "feito" | "cancelado";
export type Priority = "baixa" | "media" | "alta";
export type ProjectStatus = "planejado" | "em_andamento" | "pausado" | "concluido";
export type RepeatUnit = "dia" | "semana" | "mes" | "ano";

export type Area = { id: string; name: string; position: number };

export type ProjectLink = { label: string; url: string };

export type Project = {
  id: string;
  name: string;
  description: string | null;
  area_id: string | null;
  status: ProjectStatus;
  due_date: string | null;
  completed_at: string | null;
  links: ProjectLink[];
  created_at: string;
};

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  do_date: string | null;
  due_date: string | null;
  area_id: string | null;
  project_id: string | null;
  deliverable_id: string | null;
  repeat_every: number | null;
  repeat_unit: RepeatUnit | null;
  repeated_from_id: string | null;
  completed_at: string | null;
  created_at: string;
};

export type Deliverable = {
  id: string;
  project_id: string;
  name: string;
  due_date: string | null;
  position: number;
  created_at: string;
};

export type ChecklistItem = {
  id: string;
  task_id: string;
  content: string;
  done: boolean;
  position: number;
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  a_fazer: "A fazer",
  fazendo: "Fazendo",
  feito: "Feito",
  cancelado: "Cancelado",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planejado: "Planejado",
  em_andamento: "Em andamento",
  pausado: "Pausado",
  concluido: "Concluído",
};
