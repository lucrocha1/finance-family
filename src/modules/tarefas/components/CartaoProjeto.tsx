import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { dataDeReferencia, formatarData, textoDoPrazoProjeto } from "../lib/datas";
import { progresso, proximaTarefa } from "../lib/projetos";
import { PROJECT_STATUS_LABEL, type Area, type Project, type Task } from "../lib/tipos";

const COR_DO_TOM = {
  atrasado: "text-destructive",
  hoje: "text-warning",
  normal: "text-muted-foreground",
} as const;

// Cartão do quadro de Projetos: nome, área · situação, progresso, próxima tarefa e prazo.
export const CartaoProjeto = ({
  projeto,
  area,
  tarefas,
  hoje,
}: {
  projeto: Project;
  area: Area | null;
  tarefas: Task[];
  hoje: string;
}) => {
  const { feitas, total, pct } = progresso(tarefas);
  const proxima = proximaTarefa(tarefas);
  const dataProxima = proxima ? dataDeReferencia(proxima) : null;
  // Concluído não corre mais contra o prazo: fica só a data, apagada (como na página do projeto).
  const prazo = projeto.due_date && projeto.status !== "concluido" ? textoDoPrazoProjeto(projeto.due_date, hoje) : null;

  return (
    <Link
      to={`/tarefas/projetos/${projeto.id}`}
      className={cn(
        "glass-card block rounded-xl p-4 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        projeto.status === "pausado" && "opacity-60",
      )}
    >
      <h3 className="text-sm font-medium text-foreground">{projeto.name}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {area?.name ?? "Sem área"} · {PROJECT_STATUS_LABEL[projeto.status]}
      </p>
      <div
        role="progressbar"
        aria-label="Progresso do projeto"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full bg-data" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
        {feitas} de {total} tarefas
      </p>
      {proxima && (
        <p className="mt-2 truncate text-xs text-foreground">
          {`Próxima: ${proxima.title}`}
          {dataProxima && ` · ${dataProxima <= hoje ? "hoje" : formatarData(dataProxima, hoje)}`}
        </p>
      )}
      {projeto.due_date ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {`prazo ${formatarData(projeto.due_date, hoje)}`}
          {prazo && (
            <>
              {" · "}
              <span className={COR_DO_TOM[prazo.tom]}>{prazo.texto}</span>
            </>
          )}
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">sem prazo</p>
      )}
    </Link>
  );
};
