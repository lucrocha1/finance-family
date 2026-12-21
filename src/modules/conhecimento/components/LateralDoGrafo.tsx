import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TIPO_LABEL } from "../lib/nomes";
import type { No } from "../lib/rede";

type Props = {
  /** A página sob o mouse (prévia) ou a selecionada. */
  no: No | null;
  /** `true` quando é só a prévia de quem está sob o mouse. */
  previa: boolean;
  trecho: string | null;
  ligaPara: No[];
  citadoEm: No[];
  onSelecionar(id: string): void;
  onAbrir(no: No): void;
};

function Lista({ titulo, itens, onSelecionar }: { titulo: string; itens: No[]; onSelecionar(id: string): void }) {
  if (itens.length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <h3 className="py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {titulo} · {itens.length}
      </h3>
      {itens.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => onSelecionar(n.id)}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-white/6"
        >
          <span aria-hidden="true" className={cn("size-2 shrink-0", n.kind === "conteudo" ? "rounded-[2px] bg-foreground/70" : "rounded-full bg-muted-foreground")} />
          <span className="min-w-0 flex-1 truncate">{n.title}</span>
          <span className="text-[11px] text-muted-foreground">{TIPO_LABEL[n.kind]}</span>
        </button>
      ))}
    </div>
  );
}

// O lado do grafo: a página em destaque, o trecho dela e para onde ela leva.
export function LateralDoGrafo({ no, previa, trecho, ligaPara, citadoEm, onSelecionar, onAbrir }: Props) {
  return (
    <aside aria-label="Página em destaque" aria-live="polite" className="glass-card flex min-w-0 flex-col gap-3 overflow-y-auto p-4">
      {no === null ? (
        <p className="text-sm text-muted-foreground">Passe o mouse ou escolha uma página para ver as ligações dela.</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="font-medium uppercase tracking-wide">{TIPO_LABEL[no.kind]}</span>
            <span>{previa ? "prévia" : "selecionada"}</span>
          </div>
          <h2 className="text-lg font-semibold leading-snug text-foreground">{no.title}</h2>
          {trecho && <p className="glass-inner rounded-lg p-3 text-xs leading-relaxed text-foreground/80">{trecho}</p>}
          <p className="text-xs text-muted-foreground">
            {no.ligacoes} {no.ligacoes === 1 ? "ligação" : "ligações"}
          </p>
          <Button size="sm" className="self-start rounded-full" onClick={() => onAbrir(no)}>
            Abrir
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Button>
          <Lista titulo="Liga para" itens={ligaPara} onSelecionar={onSelecionar} />
          <Lista titulo="Citado em" itens={citadoEm} onSelecionar={onSelecionar} />
        </>
      )}
    </aside>
  );
}
