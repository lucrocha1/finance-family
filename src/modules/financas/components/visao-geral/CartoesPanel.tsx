import { Link } from "react-router-dom";
import { CreditCard } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { cn } from "@/lib/utils";
import { usageBarClass } from "@/lib/usageBar";
import { cardGradient } from "@/modules/financas/lib/cardColors";
import { brl, dayMonth, plural } from "./format";
import { Panel } from "./Panel";

export type OpenInvoice = { total: number; count: number; invoiceEnd: Date; dueDate: Date; daysToClose: number; daysToDue: number };

export type CardOverview = {
  id: string;
  name: string;
  brand: string | null;
  color: string | null;
  spent: number;
  futureCycles: number;
  futureCount: number;
  overdue: number;
  overdueCount: number;
  limit: number;
  available: number;
  ratio: number;
  openInvoice: OpenInvoice | null;
};

type CartoesPanelProps = {
  cards: CardOverview[];
  totalOverdue: { amount: number; count: number };
};

const inDays = (days: number) => (days === 0 ? "hoje" : `em ${days}d`);

// Cartões: um bloco por cartão, juntando a fatura aberta, as próximas e o limite usado.
// As regras são as da tela Cartões (computeSpentByCard e a janela da fatura aberta).
export const CartoesPanel = ({ cards, totalOverdue }: CartoesPanelProps) => (
  <Panel
    title="Cartões"
    aside={
      <Link to="/cards" className="text-xs font-medium text-muted-foreground hover:text-foreground">
        Ver todos →
      </Link>
    }
  >
    {cards.length === 0 ? (
      <EmptyState
        compact
        icon={CreditCard}
        title="Nenhum cartão cadastrado."
        action={
          <Link to="/cards" className="text-sm font-medium text-foreground hover:opacity-80">
            Ir para cartões →
          </Link>
        }
      />
    ) : (
      <div className="space-y-3">
        {cards.map((card) => {
          const invoice = card.openInvoice;
          return (
            <div key={card.id} className="glass-inner space-y-3 rounded-lg p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="h-7 w-11 shrink-0 rounded-sm" style={{ background: cardGradient(card.color, card.brand) }} aria-hidden="true" />
                  <p className="truncate text-sm font-semibold text-foreground">
                    {card.name}
                    {card.brand ? <span className="font-normal text-muted-foreground"> · {card.brand}</span> : null}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-muted-foreground">Fatura aberta</p>
                  <p className="text-base font-semibold tabular-nums text-foreground">{brl(invoice?.total ?? 0)}</p>
                  {invoice && invoice.count > 0 && <p className="text-[11px] text-muted-foreground">{plural(invoice.count, "compra", "compras")}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                {invoice && (
                  <>
                    <div>
                      <p className="text-muted-foreground">Fecha</p>
                      <p className="font-medium text-foreground">
                        {dayMonth(invoice.invoiceEnd)} <span className="font-normal text-muted-foreground">({inDays(invoice.daysToClose)})</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Vence</p>
                      <p className={cn("font-medium", invoice.daysToDue <= 7 ? "text-warning" : "text-foreground")}>
                        {dayMonth(invoice.dueDate)} <span className="font-normal text-muted-foreground">({inDays(invoice.daysToDue)})</span>
                      </p>
                    </div>
                  </>
                )}
                {card.futureCycles > 0 && (
                  <Link to={`/cards/${card.id}`} className="hover:opacity-80">
                    <p className="text-muted-foreground">Próximas faturas</p>
                    <p className="font-medium tabular-nums text-foreground">
                      {brl(card.futureCycles)} <span className="font-normal text-muted-foreground">({card.futureCount})</span>
                    </p>
                  </Link>
                )}
              </div>

              <div>
                <div className="h-1.5 w-full rounded-full bg-white/6">
                  <div className={cn("h-1.5 rounded-full transition-all", usageBarClass(card.ratio))} style={{ width: `${Math.min(card.ratio, 100)}%` }} />
                </div>
                <div className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
                  <span>
                    Usado <span className="tabular-nums text-foreground">{brl(card.spent)}</span> de {brl(card.limit)}
                  </span>
                  <span>
                    Disponível <span className="tabular-nums text-foreground">{brl(card.available)}</span> ({Math.max(100 - card.ratio, 0).toFixed(0)}%)
                  </span>
                </div>
              </div>

              {card.overdue > 0 && (
                <Link
                  to={`/cards/${card.id}`}
                  className="block rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-[11px] text-warning hover:bg-warning/15"
                >
                  ⚠ {plural(card.overdueCount, "compra", "compras")} de ciclos passados não pagas ({brl(card.overdue)}). Marcar como pagas →
                </Link>
              )}
            </div>
          );
        })}

        <p className="text-[11px] text-faint">Compras feitas após o fechamento entram na fatura seguinte.</p>

        {totalOverdue.amount > 0 && (
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">
            <p className="font-semibold text-warning">Reconciliação pendente</p>
            <p>
              Existem {totalOverdue.count} compras em ciclos passados que continuam pendentes ({brl(totalOverdue.amount)}). Elas não estão
              inflando o limite atual, mas vale revisar — abra a fatura do ciclo correspondente e clique em "Pagar Fatura" pra marcar como
              pagas.
            </p>
          </div>
        )}
      </div>
    )}
  </Panel>
);
