import { TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useEnvioUnico } from "../hooks/useEnvioUnico";
import { diaEMes, type AvaliacaoSemTarefa } from "../lib/tela";

type Props = { itens: AvaliacaoSemTarefa[]; onLigar(): Promise<boolean> };

// A prova que sumiu de Tarefas sairia das próximas sem ninguém avisar.
export const AvaliacoesSemTarefa = ({ itens, onLigar }: Props) => {
  const { enviando, enviar } = useEnvioUnico();
  if (itens.length === 0) return null;
  return (
    <section aria-label="Avaliações sem tarefa" className="glass-inner flex flex-wrap items-start gap-3 rounded-lg p-4">
      <TriangleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-warning" />
      <div className="min-w-52 flex-1">
        <p className="text-sm text-foreground">
          Estas avaliações não aparecem nas próximas porque a tarefa foi apagada ou cancelada em Tarefas, mas continuam contando na
          média. Se alguma não vale mais, é só excluir na matéria.
        </p>
        <ul>
          {itens.map(({ avaliacao, materia, situacao }) => (
            <li key={avaliacao.id}>
              <Link
                to={`/fea/materias/${materia.id}`}
                className="flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground [overflow-wrap:anywhere]"
              >
                {`${avaliacao.name} · ${materia.short_name} · ${diaEMes(avaliacao.due_date)} · ${situacao}`}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {itens.some((i) => i.situacao === "sem tarefa") && (
        <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => void enviar(onLigar)}>
          Criar de novo em Tarefas
        </Button>
      )}
    </section>
  );
};
