import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { COR_DO_PRAZO, textoDoPrazo } from "../lib/datas";
import { compararEntregaveis, progresso } from "../lib/projetos";
import type { Deliverable, Task } from "../lib/tipos";
import { EntregavelDialog } from "./EntregavelDialog";

export type EntregaveisDoProjetoProps = {
  entregaveis: Deliverable[];
  tarefas: Task[];
  hoje: string;
  somenteLeitura: boolean;
  /** Os dois devolvem se gravou (o dialog só fecha se sim). */
  onCriar: (name: string, due_date?: string | null) => Promise<boolean>;
  onAtualizar: (id: string, patch: { name?: string; due_date?: string | null }) => Promise<boolean>;
  onMover: (id: string, direcao: "cima" | "baixo") => void;
  onApagar: (id: string) => Promise<boolean> | void;
};

// O bloco "Entregáveis" da lateral do projeto: nome, feitas/total, prazo, ordem; criar, editar e apagar.
export const EntregaveisDoProjeto = ({ entregaveis, tarefas, hoje, somenteLeitura, onCriar, onAtualizar, onMover, onApagar }: EntregaveisDoProjetoProps) => {
  // "novo" = criando; um id = editando esse; null = fechado.
  const [dialogo, setDialogo] = useState<string | null>(null);
  const editando = entregaveis.find((e) => e.id === dialogo);
  const ordenados = [...entregaveis].sort(compararEntregaveis);

  return (
    <section className="glass-card space-y-2 rounded-xl p-4">
      <h3 className="text-sm font-semibold">Entregáveis</h3>
      {ordenados.length === 0 && <p className="text-sm text-muted-foreground">Separe o projeto em partes.</p>}
      <ul className="space-y-1">
        {ordenados.map((e, i) => {
          const dele = tarefas.filter((t) => t.deliverable_id === e.id);
          const { feitas, total } = progresso(dele);
          const completo = total > 0 && feitas === total;
          const prazo = e.due_date && !completo ? textoDoPrazo(e.due_date, hoje) : null;
          return (
            <li key={e.id} className="glass-inner flex items-center gap-2 rounded-lg px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {somenteLeitura ? (
                    <span className="truncate text-sm">{e.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDialogo(e.id)}
                      className="truncate rounded-sm text-left text-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {e.name}
                    </button>
                  )}
                  {completo && <Check role="img" aria-label="Concluído" className="h-3.5 w-3.5 shrink-0 text-success" />}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="tabular-nums text-muted-foreground">
                    {feitas}/{total}
                  </span>
                  {prazo && <span className={cn("tabular-nums", COR_DO_PRAZO[prazo.tom])}>{prazo.texto}</span>}
                </div>
              </div>
              {!somenteLeitura && (
                <div className="flex shrink-0">
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Subir ${e.name}`} disabled={i === 0} onClick={() => onMover(e.id, "cima")}>
                    <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={`Descer ${e.name}`}
                    disabled={i === ordenados.length - 1}
                    onClick={() => onMover(e.id, "baixo")}
                  >
                    <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!somenteLeitura && (
        <>
          <Button type="button" variant="outline" size="pill" className="w-full" onClick={() => setDialogo("novo")}>
            <Plus aria-hidden="true" />
            Novo entregável
          </Button>
          <EntregavelDialog
            aberto={dialogo !== null && (dialogo === "novo" || !!editando)}
            entregavel={editando}
            hoje={hoje}
            tarefasDele={editando ? tarefas.filter((t) => t.deliverable_id === editando.id).length : 0}
            onSalvar={async ({ name, due_date }) => {
              let gravou = true;
              if (editando) {
                const patch: { name?: string; due_date?: string | null } = {};
                if (name !== editando.name) patch.name = name;
                if (due_date !== editando.due_date) patch.due_date = due_date;
                if (Object.keys(patch).length > 0) gravou = await onAtualizar(editando.id, patch);
              } else gravou = due_date ? await onCriar(name, due_date) : await onCriar(name);
              if (gravou) setDialogo(null);
              return gravou;
            }}
            onApagar={
              editando
                ? () => {
                    void onApagar(editando.id);
                    setDialogo(null);
                  }
                : undefined
            }
            onFechar={() => setDialogo(null)}
          />
        </>
      )}
    </section>
  );
};
