import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, MoreHorizontal, Plus, RefreshCw, Send } from "lucide-react";

import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useToday } from "@/hooks/useToday";
import { CaixaPanel } from "@/modules/financas/components/visao-geral/CaixaPanel";
import { CartoesPanel, type CardOverview } from "@/modules/financas/components/visao-geral/CartoesPanel";
import { CategoriasPanel } from "@/modules/financas/components/visao-geral/CategoriasPanel";
import { capitalize } from "@/modules/financas/components/visao-geral/format";
import { InvestimentosPanel } from "@/modules/financas/components/visao-geral/InvestimentosPanel";
import { ProximosDiasPanel } from "@/modules/financas/components/visao-geral/ProximosDiasPanel";
import { ResultadoPanel } from "@/modules/financas/components/visao-geral/ResultadoPanel";
import { useUpcomingDueDates } from "@/modules/financas/hooks/useUpcomingDueDates";
import { useVisaoGeralData } from "@/modules/financas/hooks/useVisaoGeralData";
import { cicloDaData, diasEntre } from "@/modules/financas/lib/faturas";
import { computeSpentByCard } from "@/modules/financas/lib/cardSpent";
import { resumoCarteira, resumoSemMovimentos } from "@/modules/financas/lib/carteira";
import { buildCashSeries, monthNetChange } from "@/modules/financas/lib/cashSeries";
import { computeMonthResult, summarizeMonthExtras } from "@/modules/financas/lib/monthResult";
import { computeProjectedCash, listProjectedCashEvents, type ProjectedCashInput } from "@/modules/financas/lib/projectedCash";

// Visão geral de Finanças. Desenho: docs/superpowers/specs/2026-12-16-flow-financas-visao-geral-design.md.
// De cima para baixo: Caixa (DFC); Resultado do mês (DRE) e Próximos 7 dias; Por categoria e Cartões; Investimentos.

const toISODate = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const startOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth(), 1);
const endOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth() + 1, 0);
const isoToDate = (iso: string) => new Date(`${iso}T00:00:00`);

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { items: weekItems } = useUpcomingDueDates(user?.id);

  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));
  const monthStart = useMemo(() => startOfMonth(selectedMonth), [selectedMonth]);
  const monthEnd = useMemo(() => endOfMonth(selectedMonth), [selectedMonth]);
  // Vira sozinho à meia-noite e ao voltar para o app (o app instalado fica aberto de um dia para o outro).
  const today = useToday();
  const todayIso = toISODate(today);
  const isCurrentMonth = selectedMonth.getFullYear() === today.getFullYear() && selectedMonth.getMonth() === today.getMonth();
  const monthKind = monthEnd < today ? "past" : isCurrentMonth ? "current" : "future";

  const data = useVisaoGeralData(user?.id, monthStart, monthEnd, today);

  const totalBankBalance = useMemo(() => data.accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0), [data.accounts]);

  // A mesma entrada dá o número do topo (computeProjectedCash) e a linha tracejada (os eventos).
  const projectionInput = useMemo<ProjectedCashInput>(() => {
    const startIso = toISODate(monthStart < today ? monthStart : today);
    const endIso = toISODate(monthEnd);
    return {
      totalBankBalance,
      cumulativePendingTxs: data.cumulativePendingTxs,
      cards: data.cards,
      cardTransactions: data.cardTransactions,
      monthEnd,
      today,
      debts: data.activeDebts.filter((d) => d.due_date >= startIso && d.due_date <= endIso),
    };
  }, [data.activeDebts, data.cardTransactions, data.cards, data.cumulativePendingTxs, monthEnd, monthStart, today, totalBankBalance]);

  const projection = useMemo(() => computeProjectedCash(projectionInput), [projectionInput]);
  const series = useMemo(
    () =>
      buildCashSeries({
        monthStart,
        monthEnd,
        today,
        totalBankBalance,
        paidMovements: data.paidMovements,
        projectedEvents: listProjectedCashEvents(projectionInput),
      }),
    [data.paidMovements, monthEnd, monthStart, projectionInput, today, totalBankBalance],
  );
  // Quanto o caixa andou no mês (o antigo "±R$ X no mês" do Fluxo de Caixa).
  const monthNet = useMemo(
    () => monthNetChange({ monthStart, monthEnd, today, totalBankBalance, paidMovements: data.paidMovements, projectedEvents: [] }),
    [data.paidMovements, monthEnd, monthStart, today, totalBankBalance],
  );

  const monthResult = useMemo(
    () => computeMonthResult(data.transactions, { todayIso, debtPaymentTxIds: data.debtPaymentTxIds }),
    [data.debtPaymentTxIds, data.transactions, todayIso],
  );
  const previousResult = useMemo(
    () => computeMonthResult(data.previousTransactions, { todayIso, debtPaymentTxIds: data.debtPaymentTxIds }).realized,
    [data.debtPaymentTxIds, data.previousTransactions, todayIso],
  );
  const extras = useMemo(() => summarizeMonthExtras(data.transactions, data.scheduledMonth), [data.scheduledMonth, data.transactions]);
  const previousMonthLabel = capitalize(new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1).toLocaleDateString("pt-BR", { month: "long" }));

  // Cartões: limite usado (computeSpentByCard, o mesmo da tela Cartões), a fatura aberta e as fechadas não pagas.
  const spentByCard = useMemo(() => computeSpentByCard(data.cards, data.cardCommitments, today), [data.cardCommitments, data.cards, today]);
  const cardOverviews = useMemo<CardOverview[]>(
    () =>
      data.cards.map((card) => {
        const spent = spentByCard.get(card.id);
        const closingDay = Number(card.closing_day);
        const dueDay = Number(card.due_day);
        let openInvoice: CardOverview["openInvoice"] = null;
        if (closingDay > 0 && dueDay > 0) {
          const ciclo = cicloDaData(closingDay, dueDay, todayIso);
          // Só o que ainda não foi pago: parte quitada sai do total a pagar.
          const open = data.cardTransactions.filter((tx) => tx.card_id === card.id && tx.date >= ciclo.inicio && tx.date <= ciclo.fim && tx.status !== "paid");
          const total = open.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
          openInvoice = {
            total,
            count: open.length,
            closesOn: isoToDate(ciclo.fechamento),
            dueDate: isoToDate(ciclo.vencimento),
            daysToClose: diasEntre(todayIso, ciclo.fechamento),
            daysToDue: diasEntre(todayIso, ciclo.vencimento),
          };
        }
        // Fechadas não pagas: o valor soma todas; o vencimento e a situação são os da mais antiga.
        const unpaid = spent?.unpaidInvoices ?? [];
        const faturaFechada: CardOverview["faturaFechada"] = unpaid.length
          ? {
              pendente: unpaid.reduce((sum, f) => sum + f.pendente, 0),
              vencimento: isoToDate(unpaid[0].vencimento),
              situacao: unpaid[0].situacao,
              diasAteVencer: diasEntre(todayIso, unpaid[0].vencimento),
            }
          : null;
        return {
          id: card.id,
          name: card.name,
          brand: card.brand,
          color: card.color,
          spent: spent?.spent ?? 0,
          futureCycles: spent?.futureCycles ?? 0,
          futureCount: spent?.futureCount ?? 0,
          limit: spent?.limit ?? Number(card.credit_limit || 0),
          available: spent?.available ?? 0,
          ratio: spent?.ratio ?? 0,
          faturaFechada,
          openInvoice,
        };
      }),
    [data.cardTransactions, data.cards, spentByCard, todayIso],
  );

  // A mesma regra da tela Investimentos: investido líquido, rendimento com o ganho já resgatado, % sobre o aportado.
  const investmentTotals = useMemo(() => {
    const r = data.investmentMovementsOk ? resumoCarteira(data.investments, data.investmentMovements) : resumoSemMovimentos(data.investments);
    return { invested: r.investido, current: r.valor, gain: r.rendimento, gainPct: r.pct, count: r.quantidade };
  }, [data.investments, data.investmentMovements, data.investmentMovementsOk]);

  const monthLabel = capitalize(selectedMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
  const shiftMonth = (delta: number) => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-border bg-card px-1 py-1">
            <Button variant="ghost" size="icon-pill" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <p className="min-w-[170px] text-center text-sm font-semibold text-foreground">{monthLabel}</p>
            <Button variant="ghost" size="icon-pill" onClick={() => shiftMonth(1)} aria-label="Próximo mês">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" size="pill" onClick={() => setSelectedMonth(startOfMonth(new Date()))} disabled={isCurrentMonth}>
            Mês atual
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="pill" onClick={() => navigate("/transactions")} className="gap-2">
            <Plus className="h-4 w-4" />
            Adicionar
          </Button>
          <Button size="pill" variant="outline" onClick={() => navigate("/transactions")} className="gap-2">
            <Send className="h-4 w-4" />
            Transferir
          </Button>
          <Button size="pill" variant="outline" onClick={() => navigate("/schedule")} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Agendar
          </Button>
          <Button size="icon-pill" variant="ghost" onClick={() => navigate("/settings")} aria-label="Mais ações">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Até a primeira carga terminar não há número: o esqueleto evita mostrar R$ 0,00 por alguns segundos. */}
      {!data.loaded ? (
        <PageSkeleton rows={3} withHeader={false} />
      ) : (
        <>
          <CaixaPanel
            monthStart={monthStart}
            monthEnd={monthEnd}
            today={today}
            totalBankBalance={totalBankBalance}
            accountCount={data.accounts.length}
            projection={projection}
            series={series}
            monthNet={monthNet}
            loading={data.loading}
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ResultadoPanel
                realized={monthResult.realized}
                planned={monthResult.planned}
                previous={previousResult}
                monthKind={monthKind}
                previousMonthLabel={previousMonthLabel}
                extras={extras}
              />
            </div>
            <div className="lg:col-span-4">
              <ProximosDiasPanel items={weekItems} />
            </div>
            <div className="lg:col-span-5">
              <CategoriasPanel transactions={data.transactions} debtPaymentTxIds={data.debtPaymentTxIds} loading={data.loading} />
            </div>
            <div className="lg:col-span-7">
              <CartoesPanel cards={cardOverviews} />
            </div>
            <div className="lg:col-span-12">
              <InvestimentosPanel totals={investmentTotals} patrimonio={totalBankBalance + investmentTotals.current} />
            </div>
          </div>
        </>
      )}

      {data.loaded && data.loading && <p className="text-center text-sm text-muted-foreground">Atualizando a Visão geral...</p>}
    </div>
  );
};

export default DashboardPage;
