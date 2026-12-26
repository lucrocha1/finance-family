import { Link } from "react-router-dom";

import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { pausaAposOToque, useEnvioUnico } from "../hooks/useEnvioUnico";
import { diaAbreviado, diaEMes, enderecoDaTarefa, numeroComVirgula, type EntregaDaTela } from "../lib/tela";

const NA_TELA = 6;

type Props = {
  entregas: EntregaDaTela[];
  hoje: string;
  /** O projeto do semestre em Tarefas; sem ele, "Ver em Tarefas" leva à lista toda. */
  projetoId: string | null;
  onConcluir(tarefaId: string): Promise<boolean>;
  onReabrir(tarefaId: string): void;
};

export const ProximasEntregas = ({ entregas, hoje, projetoId, onConcluir, onReabrir }: Props) => {
  // Um só para a lista: a marcada sai dela, e a de baixo sobe para debaixo do dedo.
  const marcando = useEnvioUnico();
  const concluir = (id: string, titulo: string) =>
    void marcando.enviar(async () => {
      const pausa = pausaAposOToque();
      const gravou = await onConcluir(id);
      if (gravou) toast.success(`"${titulo}" concluída.`, { action: { label: "Desfazer", onClick: () => onReabrir(id) } });
      await pausa; // o aviso já saiu: só as caixas esperam
      return gravou;
    });

  return (
    <section aria-label="Próximas provas e entregas" className="glass min-w-0 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">Próximas provas e entregas</h3>
        <Link
          to={projetoId ? `/tarefas/projetos/${projetoId}` : "/tarefas"}
          className="inline-flex min-h-11 shrink-0 items-center text-sm text-muted-foreground hover:text-foreground"
        >
          Ver em Tarefas
        </Link>
      </div>
      {entregas.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Nada com prazo por enquanto.</p>
      ) : (
        <ul>
          {entregas.slice(0, NA_TELA).map(({ tarefa, materia, avaliacao, selo }) => (
            <li key={tarefa.id} className="flex items-center gap-2 border-t border-white/6 py-1">
              <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  checked={false}
                  disabled={marcando.enviando}
                  onChange={() => concluir(tarefa.id, tarefa.title)}
                  aria-label={`Marcar "${tarefa.title}" como feita`}
                  className="h-[18px] w-[18px] accent-primary"
                />
              </label>
              <span
                className={cn(
                  "w-[4.5rem] shrink-0 text-xs tabular-nums",
                  tarefa.due_date < hoje ? "text-destructive" : tarefa.due_date === hoje ? "text-warning" : "text-muted-foreground",
                )}
              >
                {tarefa.due_date === hoje ? "hoje" : `${diaAbreviado(tarefa.due_date)} ${diaEMes(tarefa.due_date)}`}
              </span>
              <div className="relative flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                <Link to={enderecoDaTarefa(tarefa)} className="text-sm font-medium text-foreground after:absolute after:inset-0 [overflow-wrap:anywhere]">
                  {tarefa.title}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {avaliacao ? `${materia.short_name} · vale ${numeroComVirgula(avaliacao.weight)}%` : materia.short_name}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white/8 px-2.5 py-0.5 text-xs text-foreground">{selo}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
