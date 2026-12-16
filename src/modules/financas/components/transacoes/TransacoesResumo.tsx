import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { brl } from "@/modules/financas/components/visao-geral/format";

type TransacoesResumoProps = {
  income: number;
  expense: number;
  /** Resultado do mês pela regra da Visão geral (lib/monthResult), sobre a lista filtrada. */
  result: number;
  /** O quarto número: previsto para o fim do mês, ou o saldo de hoje num mês passado (lib/transacoes). */
  saldo: { label: string; value: number; showToday: boolean };
  bankBalance: number;
  /** Algum filtro ativo: o resultado deixa de bater com o da Visão geral. */
  filtered: boolean;
};

const Numero = ({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: ReactNode }) => (
  <div className="min-w-0 flex-1 basis-[190px] border-white/7 px-5 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{label}</p>
    <p className={cn("mt-2 text-xl tabular-nums", tone)}>{value}</p>
    {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
  </div>
);

// Faixa com os quatro números do mês visto: receitas, despesas, resultado e o saldo do fim do mês.
export const TransacoesResumo = ({ income, expense, result, saldo, bankBalance, filtered }: TransacoesResumoProps) => (
  <section aria-label="Resumo do mês" className="glass-card flex flex-wrap gap-y-4 rounded-xl py-4">
    <Numero label="Receitas" value={brl(income)} tone="text-success" />
    <Numero label="Despesas" value={brl(expense)} tone="text-destructive" />
    <Numero
      label="Resultado do mês"
      value={`${result > 0 ? "+" : ""}${brl(result)}`}
      tone={result >= 0 ? "text-success" : "text-destructive"}
      sub={filtered ? "Com filtros" : undefined}
    />
    <Numero
      label={saldo.label}
      value={brl(saldo.value)}
      tone={saldo.value < 0 ? "text-destructive" : undefined}
      sub={
        saldo.showToday ? (
          <>
            hoje <span className="tabular-nums">{brl(bankBalance)}</span>
          </>
        ) : undefined
      }
    />
  </section>
);
