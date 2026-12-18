import { dataDeReferencia } from "./datas";
import { compararTarefas } from "./ordem";
import type { Deliverable, Project, ProjectStatus, Task } from "./tipos";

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

// A ordem dos entregáveis em toda a tela: position, depois created_at, depois o nome.
export const compararEntregaveis = (a: Deliverable, b: Deliverable) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name);

export type GrupoEntregavel = {
  id: string;
  entregavel: Deliverable | null;
  abertas: Task[];
  progresso: { feitas: number; total: number; pct: number };
};

const estaAberta = (t: Task) => t.status === "a_fazer" || t.status === "fazendo";

// Um grupo por entregável que ainda tem tarefa aberta (na ordem dele) e, por último, as abertas sem entregável.
export function agruparPorEntregavel(tarefas: Task[], entregaveis: Deliverable[]): GrupoEntregavel[] {
  const ordenados = [...entregaveis].sort(compararEntregaveis);
  const grupos: GrupoEntregavel[] = [];
  for (const e of ordenados) {
    const dele = tarefas.filter((t) => t.deliverable_id === e.id);
    const abertas = dele.filter(estaAberta).sort(compararTarefas);
    if (abertas.length > 0) grupos.push({ id: e.id, entregavel: e, abertas, progresso: progresso(dele) });
  }
  const ids = new Set(entregaveis.map((e) => e.id));
  const soltas = tarefas.filter((t) => estaAberta(t) && (!t.deliverable_id || !ids.has(t.deliverable_id)));
  if (soltas.length > 0) {
    const todas = tarefas.filter((t) => !t.deliverable_id || !ids.has(t.deliverable_id));
    grupos.push({ id: "sem", entregavel: null, abertas: soltas.sort(compararTarefas), progresso: progresso(todas) });
  }
  return grupos;
}
