import type { ReactNode } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import { COR_DO_PRAZO, textoDoPrazo } from "../lib/datas";
import { agruparAbertas, fechadasRecentes } from "../lib/filtros";
import { agruparPorEntregavel } from "../lib/projetos";
import type { Deliverable, Task } from "../lib/tipos";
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
  entregaveis = [],
  onNovaNoEntregavel,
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
  /** Com pelo menos um, a lista se agrupa por entregável em vez de por data. */
  entregaveis?: Deliverable[];
  /** O [+] do título de um grupo (`null` = o grupo "Sem entregável"). */
  onNovaNoEntregavel?: (id: string | null) => void;
}) => {
  const porEntregavel = entregaveis.length > 0;
  const grupos = porEntregavel ? [] : agruparAbertas(tarefas, hoje);
  const gruposDeEntregavel = porEntregavel ? agruparPorEntregavel(tarefas, entregaveis) : [];
  // Nos grupos de entregável o nome do grupo já está no título: a linha não o repete (nas feitas, sim).
  const emGrupo = new Set(gruposDeEntregavel.flatMap((g) => g.abertas.map((t) => t.id)));
  const feitas = fechadasRecentes(tarefas, hoje, quaisFeitas === "todas" ? Infinity : undefined);
  // Sem feitas recentes a seção some, mas as antigas continuam a um clique.
  const verTodas = onVerTodasFeitas ? <BotaoVerTodasFeitas onClick={onVerTodasFeitas} /> : null;
  if (grupos.length === 0 && gruposDeEntregavel.length === 0 && feitas.length === 0) {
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
  for (const g of gruposDeEntregavel) {
    const nome = g.entregavel?.name ?? "Sem entregável";
    const prazo = g.entregavel?.due_date ? textoDoPrazo(g.entregavel.due_date, hoje) : null;
    secoes.push({
      id: g.id,
      title: nome,
      items: g.abertas,
      count: `${g.progresso.feitas}/${g.progresso.total}`,
      hint: prazo && <span className={COR_DO_PRAZO[prazo.tom]}>{prazo.texto}</span>,
      action: onNovaNoEntregavel && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={g.entregavel ? `Nova tarefa em ${nome}` : "Nova tarefa sem entregável"}
          onClick={() => onNovaNoEntregavel(g.entregavel?.id ?? null)}
        >
          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
        </Button>
      ),
    });
  }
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
            contexto={emGrupo.has(t.id) ? null : contextoDe(t)}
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
