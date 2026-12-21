import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { totalDivida, type Divida } from "@/modules/financas/lib/dividas";

import { brl, PRIORIDADES, prioridadeEmDestaque, textoJuros } from "./formato";

const Linha = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="flex justify-between gap-3 text-[13px]">
    <span className="text-muted-foreground">{rotulo}</span>
    {children}
  </div>
);

// As condições da dívida: juros, como são as parcelas, IOF, prioridade e a observação.
export const CondicoesCard = ({ divida }: { divida: Divida }) => {
  const parcelada = divida.has_installments && (divida.total_installments ?? 0) > 0;
  const iof = divida.iof_amount ?? 0;
  const jurosTotal = Math.max(0, totalDivida(divida) - divida.original_amount - iof);
  const juros = divida.has_interest
    ? divida.interest_rate
      ? textoJuros(divida.interest_rate, divida.interest_type)
      : `${brl(jurosTotal)} no total`
    : "sem juros";
  const price = divida.has_interest && (divida.interest_type === "monthly" || divida.interest_type === "yearly");

  return (
    <section aria-label="Condições" className="glass flex flex-col gap-2.5 rounded-xl px-5 py-4">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Condições</h2>
      <Linha rotulo="Juros">
        <span className="tabular-nums">{juros}</span>
      </Linha>
      {parcelada && (
        <Linha rotulo="Parcelas">
          <span>{price ? "iguais (Tabela Price)" : "iguais"}</span>
        </Linha>
      )}
      {iof > 0.004 && (
        <Linha rotulo="IOF">
          <span className="tabular-nums">{brl(iof)}</span>
        </Linha>
      )}
      <Linha rotulo="Prioridade">
        <span className={cn(prioridadeEmDestaque(divida) && "text-warning")}>{PRIORIDADES[divida.priority]}</span>
      </Linha>
      {divida.description && <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{divida.description}</p>}
    </section>
  );
};
