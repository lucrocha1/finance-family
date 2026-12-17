import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Task } from "../lib/tipos";
import { TarefaDetalhes, type ChecklistResumo } from "./TarefaDetalhes";

const Circulo = ({ status }: { status: Task["status"] }) => {
  if (status === "feito") return <Check aria-hidden="true" className="h-3 w-3" />;
  if (status === "fazendo") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 1.5a6.5 6.5 0 0 0 0 13z" fill="currentColor" />
      </svg>
    );
  }
  return <span aria-hidden="true" className="h-4 w-4 rounded-full border-[1.5px] border-current" />;
};

export const TarefaLinha = ({
  tarefa,
  contexto,
  checklist,
  hoje,
  onAlternar,
  onAbrir,
}: {
  tarefa: Task;
  contexto: string | null;
  checklist: ChecklistResumo;
  hoje: string;
  onAlternar: () => void;
  onAbrir: () => void;
}) => {
  const fechada = tarefa.status === "feito" || tarefa.status === "cancelado";
  return (
    <div className="flex items-start gap-1 rounded-lg px-1 transition-colors hover:bg-white/4">
      <button
        type="button"
        aria-label={tarefa.status === "feito" ? "Desmarcar" : "Marcar como feita"}
        onClick={onAlternar}
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full",
            tarefa.status === "feito" && "bg-white/10 text-foreground",
          )}
        >
          <Circulo status={tarefa.status} />
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2.5">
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
        <TarefaDetalhes tarefa={tarefa} contexto={contexto} checklist={checklist} hoje={hoje} className="mt-0.5" />
      </div>
    </div>
  );
};
