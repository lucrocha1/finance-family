import { cn } from "@/lib/utils";
import { usageBarClass } from "@/lib/usageBar";
import type { CardSpentResult } from "@/modules/financas/lib/cardSpent";

import { brl } from "./cartao";

type LimiteBarraProps = {
  resultado: CardSpentResult;
  /** Sem a divisão do usado (cabeçalho da tela do cartão). */
  compacto?: boolean;
  className?: string;
};

// Limite do cartão: barra de uso (ciano, amarelo em atenção, vermelho estourando), usado, disponível e
// de onde vem o usado (fechada · aberta · parcelas futuras), só com as partes que têm valor.
export const LimiteBarra = ({ resultado, compacto = false, className }: LimiteBarraProps) => {
  const { spent, limit, available, ratio, closedPending, openPending, futureCycles } = resultado;
  const partes = [
    closedPending > 0 ? `fechada ${brl(closedPending)}` : null,
    openPending > 0 ? `aberta ${brl(openPending)}` : null,
    futureCycles > 0 ? `parcelas futuras ${brl(futureCycles)}` : null,
  ].filter(Boolean);
  const estouro = limit > 0 && spent > limit ? spent - limit : 0;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/7">
        <div className={cn("h-full rounded-full", usageBarClass(ratio))} style={{ width: `${Math.min(ratio, 100)}%` }} />
      </div>
      <p className="text-[12.5px] text-muted-foreground">
        Usado <span className="tabular-nums text-foreground">{brl(spent)}</span> de {brl(limit)}
      </p>
      <p className="text-[12.5px] text-muted-foreground">
        Disponível <span className="tabular-nums text-foreground">{brl(available)}</span>
      </p>
      {estouro > 0 && <p className="text-xs font-semibold text-destructive">{`Limite estourado em ${brl(estouro)}`}</p>}
      {!compacto && partes.length > 0 && <p className="text-[11.5px] leading-snug text-faint">{partes.join(" · ")}</p>}
    </div>
  );
};
