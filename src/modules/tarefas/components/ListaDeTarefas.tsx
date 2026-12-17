import type { ReactNode } from "react";

import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import { agruparAbertas, fechadasRecentes } from "../lib/filtros";
import type { Task } from "../lib/tipos";
import type { ChecklistResumo } from "./TarefaDetalhes";
import { TarefaLinha } from "./TarefaLinha";

export const ListaDeTarefas = ({
  tarefas,
  hoje,
  contextoDe,
  checklistDe,
  onAlternar,
  onAbrir,
  onVerTodasFeitas,
  vazio,
}: {
  tarefas: Task[];
  hoje: string;
  contextoDe: (t: Task) => string | null;
  checklistDe: (t: Task) => ChecklistResumo;
  onAlternar: (t: Task) => void;
  onAbrir: (t: Task) => void;
  onVerTodasFeitas?: () => void;
  vazio: ReactNode;
}) => {
  const grupos = agruparAbertas(tarefas, hoje);
  const feitas = fechadasRecentes(tarefas, hoje);
  if (grupos.length === 0 && feitas.length === 0) return <>{vazio}</>;

  const secoes: GroupedSection<Task>[] = grupos.map((g) => ({
    id: g.id,
    title: g.titulo,
    items: g.tarefas,
    tone: g.id === "atrasadas" ? "destructive" : "default",
  }));
  secoes.push({
    id: "feitas",
    title: "Feitas recentes",
    items: feitas,
    collapsible: true,
    defaultCollapsed: true,
    footer: onVerTodasFeitas ? (
      <button
        type="button"
        onClick={onVerTodasFeitas}
        className="rounded-sm px-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ver todas as feitas
      </button>
    ) : undefined,
  });

  return (
    <GroupedList
      sections={secoes}
      getKey={(t) => t.id}
      renderItem={(t) => (
        <TarefaLinha
          tarefa={t}
          contexto={contextoDe(t)}
          checklist={checklistDe(t)}
          hoje={hoje}
          onAlternar={() => onAlternar(t)}
          onAbrir={() => onAbrir(t)}
        />
      )}
    />
  );
};
