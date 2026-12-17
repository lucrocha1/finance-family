import type { ReactNode } from "react";

import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import { agruparAbertas, fechadasRecentes } from "../lib/filtros";
import type { Task } from "../lib/tipos";
import type { ChecklistResumo } from "./TarefaDetalhes";
import { TarefaLinha } from "./TarefaLinha";

export const BotaoVerTodasFeitas = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-sm px-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    Ver todas as feitas
  </button>
);

export const ListaDeTarefas = ({
  tarefas,
  hoje,
  contextoDe,
  checklistDe,
  onAlternar,
  onAbrir,
  onVerTodasFeitas,
  feitas: quaisFeitas = "recentes",
  vazio,
}: {
  tarefas: Task[];
  hoje: string;
  contextoDe: (t: Task) => string | null;
  checklistDe: (t: Task) => ChecklistResumo;
  onAlternar: (t: Task) => void;
  onAbrir: (t: Task) => void;
  onVerTodasFeitas?: () => void;
  /** "recentes": as dos últimos 14 dias; "todas": todas as fechadas que a tela tem (depois de "Ver todas as feitas"). */
  feitas?: "recentes" | "todas";
  vazio: ReactNode;
}) => {
  const grupos = agruparAbertas(tarefas, hoje);
  const feitas = fechadasRecentes(tarefas, hoje, quaisFeitas === "todas" ? Infinity : undefined);
  // Sem feitas recentes a seção some, mas as antigas continuam a um clique.
  const verTodas = onVerTodasFeitas ? <BotaoVerTodasFeitas onClick={onVerTodasFeitas} /> : null;
  if (grupos.length === 0 && feitas.length === 0) {
    return (
      <>
        {vazio}
        {verTodas && <div className="text-center">{verTodas}</div>}
      </>
    );
  }

  const secoes: GroupedSection<Task>[] = grupos.map((g) => ({
    id: g.id,
    title: g.titulo,
    items: g.tarefas,
    tone: g.id === "atrasadas" ? "destructive" : "default",
  }));
  secoes.push({
    id: "feitas",
    title: quaisFeitas === "todas" ? "Feitas" : "Feitas recentes",
    items: feitas,
    collapsible: true,
    defaultCollapsed: true,
    footer: verTodas ?? undefined,
  });

  return (
    <>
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
      {feitas.length === 0 && verTodas && <div className="mt-5">{verTodas}</div>}
    </>
  );
};
