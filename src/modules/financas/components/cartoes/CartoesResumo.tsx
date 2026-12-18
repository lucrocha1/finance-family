import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { usageBarClass } from "@/lib/usageBar";

import { brl, plural, quandoEm } from "./cartao";

type CartoesResumoProps = {
  limiteTotal: number;
  usado: number;
  disponivel: number;
  cartoes: number;
  /** Soma das faturas fechadas não pagas. */
  aPagar: number;
  vencidas: number;
  /** Dias até o vencimento da próxima fatura a pagar (não vencida); null sem nenhuma. */
  proximoVencimentoEmDias: number | null;
};

const Numero = ({ rotulo, valor, children }: { rotulo: string; valor: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_190px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className="mt-2 text-[22px] font-light tabular-nums text-foreground">{valor}</p>
    <div className="mt-1">{children}</div>
  </div>
);

// Topo da lista de Cartões: limite total, usado (com a barra), disponível e as faturas fechadas a pagar.
export const CartoesResumo = ({ limiteTotal, usado, disponivel, cartoes, aPagar, vencidas, proximoVencimentoEmDias }: CartoesResumoProps) => {
  const pct = limiteTotal > 0 ? Math.min((usado / limiteTotal) * 100, 100) : 0;
  const livre = limiteTotal > 0 ? Math.round((disponivel / limiteTotal) * 100) : 0;
  const detalhe = [
    vencidas > 0 ? plural(vencidas, "vencida", "vencidas") : null,
    proximoVencimentoEmDias != null ? `próxima vence ${quandoEm(proximoVencimentoEmDias)}` : null,
  ].filter(Boolean);

  return (
    <section aria-label="Resumo dos cartões" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
      <Numero rotulo="Limite total" valor={brl(limiteTotal)}>
        <p className="text-[12.5px] text-muted-foreground">{plural(cartoes, "cartão", "cartões")}</p>
      </Numero>
      <Numero rotulo="Usado" valor={brl(usado)}>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/7">
          <div className={cn("h-full rounded-full", usageBarClass(pct))} style={{ width: `${pct}%` }} />
        </div>
      </Numero>
      <Numero rotulo="Disponível" valor={brl(disponivel)}>
        <p className="text-[12.5px] text-muted-foreground">{`${livre}% do limite`}</p>
      </Numero>
      <Numero rotulo="Faturas a pagar" valor={brl(aPagar)}>
        {aPagar > 0 ? (
          <p className={cn("text-[12.5px]", vencidas > 0 ? "text-destructive" : "text-muted-foreground")}>{detalhe.join(" · ")}</p>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">Nenhuma fatura fechada para pagar</p>
        )}
      </Numero>
    </section>
  );
};
