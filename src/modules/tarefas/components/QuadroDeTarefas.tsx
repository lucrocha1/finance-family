import { KanbanBoard, type KanbanTone } from "@/components/base/KanbanBoard";
import { fechadasRecentes } from "../lib/filtros";
import { compararTarefas } from "../lib/ordem";
import { STATUS_LABEL, type Task, type TaskStatus } from "../lib/tipos";
import type { ChecklistResumo } from "./TarefaDetalhes";
import { TarefaCartao } from "./TarefaCartao";

const COLUNAS = ["a_fazer", "fazendo", "feito"] as const satisfies readonly TaskStatus[];
const TOM_DA_COLUNA: Record<(typeof COLUNAS)[number], KanbanTone> = { a_fazer: "warning", fazendo: "data", feito: "success" };

export const QuadroDeTarefas = ({
  tarefas,
  hoje,
  contextoDe,
  checklistDe,
  onMover,
  onAbrir,
}: {
  tarefas: Task[];
  hoje: string;
  contextoDe: (t: Task) => string | null;
  checklistDe: (t: Task) => ChecklistResumo;
  onMover: (t: Task, status: TaskStatus) => void;
  onAbrir: (t: Task) => void;
}) => {
  const feitas = fechadasRecentes(tarefas, hoje).filter((t) => t.status === "feito");
  const colunas = COLUNAS.map((status) => ({
    id: status,
    title: STATUS_LABEL[status],
    tone: TOM_DA_COLUNA[status],
    items: status === "feito" ? feitas : tarefas.filter((t) => t.status === status).sort(compararTarefas),
  }));

  return (
    <KanbanBoard
      aria-label="Quadro de tarefas"
      columns={colunas}
      getKey={(t) => t.id}
      onMove={(key, coluna) => {
        const t = tarefas.find((x) => x.id === key);
        if (t) onMover(t, coluna as TaskStatus);
      }}
      renderCard={(t) => (
        <TarefaCartao tarefa={t} contexto={contextoDe(t)} checklist={checklistDe(t)} hoje={hoje} onAbrir={() => onAbrir(t)} />
      )}
    />
  );
};
