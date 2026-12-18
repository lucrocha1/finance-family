import { Textarea } from "@/components/ui/textarea";
import { progresso } from "../lib/projetos";
import type { Project, Task } from "../lib/tipos";
import { EntregaveisDoProjeto, type EntregaveisDoProjetoProps } from "./EntregaveisDoProjeto";
import { LinksDoProjeto } from "./LinksDoProjeto";

// O lado da página de um projeto: progresso, descrição (editável no lugar) e links.
export const LateralDoProjeto = ({
  projeto,
  tarefas,
  onChange,
  entregaveis,
}: {
  projeto: Project;
  tarefas: Task[];
  onChange: (patch: Partial<Project>) => void;
  /** O bloco de entregáveis (sem `tarefas`, que a lateral já tem). */
  entregaveis: Omit<EntregaveisDoProjetoProps, "tarefas">;
}) => {
  const { feitas, total, pct } = progresso(tarefas);
  return (
    <aside className="space-y-3">
      <section className="glass-card space-y-2 rounded-xl p-4">
        <h3 className="text-sm font-semibold">Progresso</h3>
        <p className="text-sm text-muted-foreground">
          <span className="metric-value text-2xl text-foreground">{feitas}</span> de <span className="tabular-nums">{total}</span> tarefas
        </p>
        <div
          role="progressbar"
          aria-label="Progresso do projeto"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-white/10"
        >
          <div className="h-full rounded-full bg-data" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <EntregaveisDoProjeto {...entregaveis} tarefas={tarefas} />

      <section className="glass-card space-y-2 rounded-xl p-4">
        <h3 className="text-sm font-semibold">Descrição</h3>
        <Textarea
          key={projeto.description ?? ""}
          defaultValue={projeto.description ?? ""}
          aria-label="Descrição do projeto"
          placeholder="Acrescente uma descrição"
          className="glass-inner min-h-24"
          onBlur={(e) => {
            const texto = e.target.value.trim();
            const nova = texto === "" ? null : texto;
            if (nova !== (projeto.description ?? null)) onChange({ description: nova });
          }}
        />
      </section>

      <section className="glass-card space-y-2 rounded-xl p-4">
        <h3 className="text-sm font-semibold">Links</h3>
        <LinksDoProjeto links={projeto.links ?? []} onChange={(links) => onChange({ links })} />
      </section>
    </aside>
  );
};
