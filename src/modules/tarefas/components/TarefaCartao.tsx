import { cn } from "@/lib/utils";
import type { Task } from "../lib/tipos";
import { TarefaDetalhes, type ChecklistResumo } from "./TarefaDetalhes";

export const TarefaCartao = ({
  tarefa,
  contexto,
  checklist,
  hoje,
  onAbrir,
}: {
  tarefa: Task;
  contexto: string | null;
  checklist: ChecklistResumo;
  hoje: string;
  onAbrir: () => void;
}) => {
  const fechada = tarefa.status === "feito" || tarefa.status === "cancelado";
  return (
    <div className="glass-inner rounded-lg p-3">
      <div className="flex items-baseline gap-1.5">
        {tarefa.priority === "alta" && !fechada && (
          <span aria-label="Prioridade alta" className="font-semibold text-warning">
            !
          </span>
        )}
        <button
          type="button"
          onClick={onAbrir}
          className={cn(
            "min-w-0 rounded-sm text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            fechada ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {tarefa.title}
        </button>
      </div>
      <TarefaDetalhes tarefa={tarefa} contexto={contexto} checklist={checklist} hoje={hoje} className="mt-1" />
    </div>
  );
};
