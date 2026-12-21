import { Link } from "react-router-dom";
import { TrendingDown, TrendingUp } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { cn } from "@/lib/utils";
import { brl, plural, signedBrl } from "./format";
import { Panel } from "./Panel";

type InvestimentosPanelProps = {
  /** gainPct null: sem o total aportado (não mostra o %). */
  totals: { invested: number; current: number; gain: number; gainPct: number | null; count: number };
  /** Contas + valor atual dos investimentos. */
  patrimonio: number;
};

// Investimentos: faixa larga com valor atual, investido, rentabilidade e patrimônio.
export const InvestimentosPanel = ({ totals, patrimonio }: InvestimentosPanelProps) => (
  <Panel
    title="Investimentos"
    aside={
      <Link to="/investments" className="text-xs font-medium text-muted-foreground hover:text-foreground">
        Ver todos →
      </Link>
    }
  >
    {totals.count === 0 ? (
      <EmptyState
        compact
        icon={TrendingUp}
        title="Nenhum investimento cadastrado"
        action={
          <Link to="/investments" className="text-sm font-medium text-foreground hover:opacity-80">
            + Cadastrar
          </Link>
        }
      />
    ) : (
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Valor atual</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <p className="text-2xl font-light tabular-nums text-foreground">{brl(totals.current)}</p>
            {totals.gainPct !== null && (
              <span className={cn("flex items-center gap-0.5 text-xs font-semibold", totals.gain >= 0 ? "text-success" : "text-destructive")}>
                {totals.gain >= 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />}
                {totals.gainPct >= 0 ? "+" : ""}
                {totals.gainPct.toFixed(1).replace(".", ",")}%
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{plural(totals.count, "ativo", "ativos")}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Investido</p>
          <p className="mt-1 text-lg tabular-nums text-foreground">{brl(totals.invested)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Rentabilidade</p>
          <p className={cn("mt-1 text-lg tabular-nums", totals.gain >= 0 ? "text-success" : "text-destructive")}>{signedBrl(totals.gain)}</p>
        </div>
        <div className="lg:border-l lg:border-border lg:pl-5">
          <p className="text-xs text-muted-foreground">Patrimônio</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{brl(patrimonio)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Contas + investimentos</p>
        </div>
      </div>
    )}
  </Panel>
);
