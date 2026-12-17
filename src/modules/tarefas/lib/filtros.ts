import { differenceInCalendarDays, parseISO } from "date-fns";
import { GRUPOS_DATA, grupoDaTarefa, isoDoDia, type GrupoData } from "./datas";
import { compararFechadas, compararTarefas } from "./ordem";
import type { Project, Task } from "./tipos";

export type FiltroTarefas = { areaId: string | null; projeto: "todos" | "sem" | string; busca: string };

export const FILTRO_PADRAO: FiltroTarefas = { areaId: null, projeto: "todos", busca: "" };

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Com projeto, vale a área do projeto; sem projeto, a da própria tarefa. */
export function areaDaTarefa(
  t: Pick<Task, "area_id" | "project_id">,
  projetos: Map<string, Project>,
): string | null {
  if (t.project_id) return projetos.get(t.project_id)?.area_id ?? null;
  return t.area_id;
}

export function projetoEscondeTarefas(p: Pick<Project, "status">): boolean {
  return p.status === "pausado" || p.status === "concluido";
}

export function filtrarTarefas(
  tarefas: Task[],
  projetos: Map<string, Project>,
  filtro: FiltroTarefas,
): Task[] {
  const termo = semAcento(filtro.busca.trim());
  return tarefas.filter((t) => {
    const proj = t.project_id ? projetos.get(t.project_id) : undefined;
    if (proj && projetoEscondeTarefas(proj)) return false;
    if (filtro.areaId && areaDaTarefa(t, projetos) !== filtro.areaId) return false;
    if (filtro.projeto === "sem" && t.project_id) return false;
    if (filtro.projeto !== "todos" && filtro.projeto !== "sem" && t.project_id !== filtro.projeto) return false;
    if (termo && !semAcento(t.title).includes(termo)) return false;
    return true;
  });
}

export function agruparAbertas(
  tarefas: Task[],
  hoje: string,
): { id: GrupoData; titulo: string; tarefas: Task[] }[] {
  const abertas = tarefas.filter((t) => t.status === "a_fazer" || t.status === "fazendo");
  return GRUPOS_DATA.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    tarefas: abertas.filter((t) => grupoDaTarefa(t, hoje) === g.id).sort(compararTarefas),
  })).filter((g) => g.tarefas.length > 0);
}

export function fechadasRecentes(tarefas: Task[], hoje: string, dias = 14): Task[] {
  return tarefas
    .filter((t) => {
      if ((t.status !== "feito" && t.status !== "cancelado") || !t.completed_at) return false;
      const dia = isoDoDia(new Date(t.completed_at));
      return differenceInCalendarDays(parseISO(hoje), parseISO(dia)) <= dias;
    })
    .sort(compararFechadas);
}
