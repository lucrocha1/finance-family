import { MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { AlvoDaEntrega } from "../../hooks/useSemestre";
import { pausaAposOToque, useEnvioUnico } from "../../hooks/useEnvioUnico";
import { diaEMes, enderecoDaTarefa } from "../../lib/tela";
import type { Avaliacao, Entrega } from "../../lib/tipos";

type Props = {
  /** As da matéria, já na ordem. */
  entregas: Entrega[];
  avaliacoes: Avaliacao[];
  hoje: string;
  projetoId: string | null;
  projetoConcluido: boolean;
  trancada: boolean;
  onConcluir(tarefaId: string, feita: boolean): Promise<boolean>;
  onAbrir(alvo: AlvoDaEntrega & { valeNota?: boolean }): void;
};

export const EntregasDaMateria = ({ entregas, avaliacoes, hoje, projetoId, projetoConcluido, trancada, onConcluir, onAbrir }: Props) => {
  // Um só para a lista: a marcada muda de lugar, e outra sobe para debaixo do dedo.
  const marcando = useEnvioUnico();
  return (
    <section aria-label="Provas e entregas" className="glass min-w-0 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">Provas e entregas</h3>
        <Link
          to={projetoId ? `/tarefas/projetos/${projetoId}` : "/tarefas"}
          className="inline-flex min-h-11 shrink-0 items-center text-sm text-muted-foreground hover:text-foreground"
        >
          Ver em Tarefas
        </Link>
      </div>
      {entregas.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Nenhuma prova ou entrega.</p>
      ) : (
        <ul>
          {entregas.map((t) => {
            const feita = t.status === "feito";
            const avaliacao = avaliacoes.find((a) => a.task_id === t.id);
            const alvo = avaliacao ? { avaliacaoId: avaliacao.id, tarefaId: t.id } : { tarefaId: t.id };
            return (
              <li key={t.id} className="flex items-center gap-2 border-t border-white/6 py-1">
                <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    checked={feita}
                    // Reabrir criaria tarefa aberta num projeto concluído.
                    disabled={marcando.enviando || (feita && projetoConcluido)}
                    onChange={() =>
                      void marcando.enviar(async () => {
                        const [gravou] = await Promise.all([onConcluir(t.id, !feita), pausaAposOToque()]);
                        return gravou;
                      })
                    }
                    aria-label={`Marcar "${t.title}" como feita`}
                    className="h-[18px] w-[18px] accent-primary"
                  />
                </label>
                <Link
                  to={enderecoDaTarefa(t)}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-1 items-center text-sm [overflow-wrap:anywhere]",
                    feita ? "text-muted-foreground line-through" : "text-foreground",
                  )}
                >
                  {t.title}
                </Link>
                {t.due_date && (
                  <span
                    className={cn(
                      "shrink-0 text-xs tabular-nums",
                      !feita && t.due_date < hoje ? "text-destructive" : !feita && t.due_date === hoje ? "text-warning" : "text-muted-foreground",
                    )}
                  >
                    {!feita && t.due_date === hoje ? "hoje" : diaEMes(t.due_date)}
                  </span>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Opções de "${t.title}"`}>
                      <MoreHorizontal aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="[&>*]:min-h-11">
                    {!avaliacao && !trancada && <DropdownMenuItem onSelect={() => onAbrir({ ...alvo, valeNota: true })}>Vale nota</DropdownMenuItem>}
                    <DropdownMenuItem onSelect={() => onAbrir(alvo)}>Editar</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
