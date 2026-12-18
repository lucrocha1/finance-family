import type { ReactNode } from "react";

import type { Vista } from "../hooks/useEscolhasDaTela";
import { fechadasRecentes } from "../lib/filtros";
import type { ChecklistItem, Deliverable, Task } from "../lib/tipos";
import { BotaoVerTodasFeitas, ListaDeTarefas } from "./ListaDeTarefas";
import { QuadroDeTarefas } from "./QuadroDeTarefas";
import type { ChecklistResumo } from "./TarefaDetalhes";

const aberta = (t: Task) => t.status === "a_fazer" || t.status === "fazendo";

// Lista ou Quadro das tarefas de uma tela (Tarefas ou um projeto); sem nada para mostrar, o vazio.
export const VistaDasTarefas = ({
  vista,
  tarefas,
  hoje,
  checklist,
  contextoDe,
  onAtualizar,
  onAbrir,
  feitas = "recentes",
  onVerTodasFeitas,
  vazio,
  className,
  entregaveis,
  onNovaNoEntregavel,
}: {
  vista: Vista;
  tarefas: Task[];
  hoje: string;
  checklist: Map<string, ChecklistItem[]>;
  contextoDe: (t: Task) => string | null;
  onAtualizar: (id: string, patch: Partial<Task>) => void;
  onAbrir: (t: Task) => void;
  feitas?: "recentes" | "todas";
  onVerTodasFeitas?: () => void;
  vazio: ReactNode;
  /** Moldura da lista (o quadro já tem as colunas). */
  className?: string;
  /** Na Lista, com pelo menos um, as abertas se agrupam por entregável. */
  entregaveis?: Deliverable[];
  onNovaNoEntregavel?: (id: string | null) => void;
}) => {
  const checklistDe = (t: Task): ChecklistResumo => {
    const itens = checklist.get(t.id);
    return itens && itens.length > 0 ? { feitos: itens.filter((i) => i.done).length, total: itens.length } : null;
  };
  const fechadas = fechadasRecentes(tarefas, hoje, feitas === "todas" ? Infinity : undefined);
  if (!tarefas.some(aberta) && fechadas.length === 0) {
    // Nada aberto nem feito há pouco: na Lista, as feitas mais antigas continuam a um clique.
    return (
      <>
        {vazio}
        {vista === "lista" && onVerTodasFeitas && (
          <div className="text-center">
            <BotaoVerTodasFeitas onClick={onVerTodasFeitas} />
          </div>
        )}
      </>
    );
  }

  if (vista === "quadro") {
    return (
      <QuadroDeTarefas
        tarefas={tarefas}
        hoje={hoje}
        contextoDe={contextoDe}
        checklistDe={checklistDe}
        onMover={(t, status) => onAtualizar(t.id, { status })}
        onAbrir={onAbrir}
      />
    );
  }
  return (
    <div className={className}>
      <ListaDeTarefas
        tarefas={tarefas}
        hoje={hoje}
        contextoDe={contextoDe}
        checklistDe={checklistDe}
        onAlternar={(t) => onAtualizar(t.id, { status: t.status === "feito" ? "a_fazer" : "feito" })}
        onAbrir={onAbrir}
        feitas={feitas}
        onVerTodasFeitas={onVerTodasFeitas}
        vazio={vazio}
        entregaveis={entregaveis}
        onNovaNoEntregavel={onNovaNoEntregavel}
      />
    </div>
  );
};
