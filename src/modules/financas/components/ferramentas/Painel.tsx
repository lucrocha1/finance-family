import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { campo, dica, rotulo as classeRotulo } from "@/modules/financas/components/transacoes/formulario";

// O painel de uma ferramenta: as entradas à esquerda (380px) e a resposta à direita; no celular, empilha.

type PainelProps = { rotulo: string; titulo: string; entradas: ReactNode; resposta: ReactNode };

export const Painel = ({ rotulo, titulo, entradas, resposta }: PainelProps) => (
  <section aria-label={rotulo} className="glass grid rounded-xl lg:grid-cols-[380px_minmax(0,1fr)]">
    <div className="flex flex-col gap-4 border-b border-white/7 px-6 py-5.5 lg:border-b-0 lg:border-r">
      <h2 className="text-[15px] font-medium text-foreground">{titulo}</h2>
      {entradas}
    </div>
    <section aria-label="Resposta" className="flex min-w-0 flex-col gap-4.5 px-6 py-5.5 lg:px-7" aria-live="polite">
      {resposta}
    </section>
  </section>
);

/** O topo da resposta: o rótulo pequeno, a decisão grande e uma linha embaixo. */
export const Decisao = ({ rotulo, texto, apagada, children }: { rotulo: string; texto: string; apagada?: boolean; children?: ReactNode }) => (
  <div>
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-1.5 text-[28px] font-light tracking-[-0.01em]", apagada ? "text-muted-foreground" : "text-foreground")}>{texto}</p>
    {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
  </div>
);

/** O que falta para haver resposta. */
export const Falta = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

/** Um quadro de destaque dentro da resposta. */
export const Quadro = ({ children }: { children: ReactNode }) => (
  <div className="rounded-lg border border-white/6 bg-white/3 px-3.5 py-3 text-[13.5px] text-foreground">{children}</div>
);

export const Nota = ({ children }: { children: ReactNode }) => <p className="text-xs leading-snug text-muted-foreground">{children}</p>;

/** Um campo de número (inteiro ou com vírgula) com rótulo e ajuda. */
export const CampoNumero = ({
  id,
  rotulo,
  valor,
  onChange,
  decimal,
  sufixo,
  ajuda,
}: {
  id: string;
  rotulo: string;
  valor: string;
  onChange: (valor: string) => void;
  decimal?: boolean;
  sufixo?: string;
  ajuda?: ReactNode;
}) => (
  <div className="space-y-1.75">
    <label htmlFor={id} className={classeRotulo}>
      {rotulo}
    </label>
    <span className="flex items-center gap-2">
      <Input
        id={id}
        inputMode={decimal ? "decimal" : "numeric"}
        value={valor}
        onChange={(e) => onChange(decimal ? e.target.value.replace(/[^\d,.]/g, "").slice(0, 8) : e.target.value.replace(/\D/g, "").slice(0, 3))}
        className={cn(campo, "tabular-nums")}
      />
      {sufixo && <span className="shrink-0 text-[13px] text-muted-foreground">{sufixo}</span>}
    </span>
    {ajuda && <p className={dica}>{ajuda}</p>}
  </div>
);
