import { cn } from "@/lib/utils";
import { desde, textoDoPrazo } from "../lib/datas";
import { fraseDaRepeticao } from "../lib/repeticao";
import type { Task } from "../lib/tipos";

export type ChecklistResumo = { feitos: number; total: number } | null;

const TOM_CLASSE = { atrasado: "text-destructive", hoje: "text-warning", normal: "text-muted-foreground" } as const;

// O "!" da prioridade Alta, antes do título: o leitor de tela ouve "Prioridade alta".
export const MarcaDeAlta = () => (
  <>
    <span aria-hidden="true" className="font-semibold text-warning">
      !
    </span>
    <span className="sr-only">Prioridade alta</span>
  </>
);

// Linha de detalhes: contexto · desde · prazo · repetição · checklist. Usada na linha e no cartão.
export const TarefaDetalhes = ({
  tarefa,
  contexto,
  checklist,
  hoje,
  className,
}: {
  tarefa: Task;
  contexto: string | null;
  checklist: ChecklistResumo;
  hoje: string;
  className?: string;
}) => {
  const aberta = tarefa.status === "a_fazer" || tarefa.status === "fazendo";
  const partes: { chave: string; texto: string; classe?: string }[] = [];
  if (contexto) partes.push({ chave: "contexto", texto: contexto });
  const dDesde = aberta ? desde(tarefa, hoje) : null;
  if (dDesde) partes.push({ chave: "desde", texto: dDesde });
  if (aberta && tarefa.due_date) {
    const p = textoDoPrazo(tarefa.due_date, hoje);
    partes.push({ chave: "prazo", texto: p.texto, classe: TOM_CLASSE[p.tom] });
  }
  if (tarefa.repeat_every && tarefa.repeat_unit) {
    partes.push({ chave: "repete", texto: `↻ ${fraseDaRepeticao(tarefa.repeat_every, tarefa.repeat_unit)}` });
  }
  if (checklist && checklist.total > 0) {
    partes.push({ chave: "checklist", texto: `${checklist.feitos}/${checklist.total}`, classe: "tabular-nums" });
  }
  if (partes.length === 0) return null;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground", className)}>
      {partes.map((p, i) => (
        <span key={p.chave} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true">·</span>}
          <span className={p.classe}>{p.texto}</span>
        </span>
      ))}
    </p>
  );
};
