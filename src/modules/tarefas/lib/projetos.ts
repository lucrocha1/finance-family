import { dataDeReferencia } from "./datas";
import { compararTarefas } from "./ordem";
import type { Project, ProjectStatus, Task } from "./tipos";

export function progresso(tarefas: Pick<Task, "status">[]): { feitas: number; total: number; pct: number } {
  const validas = tarefas.filter((t) => t.status !== "cancelado");
  const feitas = validas.filter((t) => t.status === "feito").length;
  const total = validas.length;
  return { feitas, total, pct: total === 0 ? 0 : Math.round((feitas / total) * 100) };
}

export function proximaTarefa(tarefas: Task[]): Task | null {
  const abertas = tarefas.filter((t) => t.status === "a_fazer" || t.status === "fazendo");
  if (abertas.length === 0) return null;
  return (
    [...abertas].sort((a, b) => {
      const da = dataDeReferencia(a);
      const db = dataDeReferencia(b);
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return da < db ? -1 : 1;
      }
      return compararTarefas(a, b);
    })[0] ?? null
  );
}

const PESO_STATUS: Partial<Record<ProjectStatus, number>> = { em_andamento: 0, planejado: 1, pausado: 2 };

export function ordenarProjetos(projetos: Project[], aba: "ativos" | "concluidos"): Project[] {
  if (aba === "concluidos") {
    return projetos
      .filter((p) => p.status === "concluido")
      .sort((a, b) => {
        const ca = a.completed_at ?? "";
        const cb = b.completed_at ?? "";
        return ca < cb ? 1 : ca > cb ? -1 : 0;
      });
  }
  return projetos
    .filter((p) => p.status !== "concluido")
    .sort((a, b) => {
      const sa = PESO_STATUS[a.status] ?? 9;
      const sb = PESO_STATUS[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      if (a.due_date === b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date < b.due_date ? -1 : 1;
    });
}
