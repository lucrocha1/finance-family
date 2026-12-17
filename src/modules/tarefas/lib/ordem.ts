import { dataDeReferencia } from "./datas";
import type { Priority, Task } from "./tipos";

const PESO_PRIORIDADE: Record<Priority, number> = { alta: 0, media: 1, baixa: 2 };

export function compararTarefas(a: Task, b: Task): number {
  const fa = a.status === "fazendo" ? 0 : 1;
  const fb = b.status === "fazendo" ? 0 : 1;
  if (fa !== fb) return fa - fb;
  if (a.priority !== b.priority) return PESO_PRIORIDADE[a.priority] - PESO_PRIORIDADE[b.priority];
  const da = dataDeReferencia(a);
  const db = dataDeReferencia(b);
  if (da !== db) {
    if (!da) return 1;
    if (!db) return -1;
    return da < db ? -1 : 1;
  }
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
}

export function compararFechadas(a: Task, b: Task): number {
  const ca = a.completed_at ?? "";
  const cb = b.completed_at ?? "";
  return ca < cb ? 1 : ca > cb ? -1 : 0;
}
