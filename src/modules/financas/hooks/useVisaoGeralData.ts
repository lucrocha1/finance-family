import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { useEnsureRecurrencesUpTo } from "@/modules/financas/hooks/useEnsureRecurrencesUpTo";
import type { PaidMovement } from "@/modules/financas/lib/cashSeries";
import type { CardCommitment } from "@/modules/financas/lib/cardSpent";
import type { Investimento, Movimento } from "@/modules/financas/lib/carteira";
import { paraInvestimento, paraMovimento } from "@/modules/financas/hooks/useInvestimentos";
import type { ResultTx } from "@/modules/financas/lib/monthResult";
import type { DebtForProjection, PendingTx } from "@/modules/financas/lib/projectedCash";

// Os dados da Visão geral. A RLS (user_id = auth.uid()) já isola as linhas do usuário.

export type VisaoGeralCard = {
  id: string;
  name: string;
  brand: string | null;
  color: string | null;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
};
export type CardTx = { card_id: string | null; amount: number; date: string; status: string | null };
export type ActiveDebt = DebtForProjection & { due_date: string };
export type ScheduledRow = { id: string; due_date: string; amount: number | null; type: string | null; is_paid: boolean | null };

export type VisaoGeralData = {
  loading: boolean;
  /** A primeira carga terminou. Antes disso não há número para mostrar (a tela fica no esqueleto). */
  loaded: boolean;
  transactions: ResultTx[];
  previousTransactions: ResultTx[];
  accounts: { id: string; balance: number }[];
  cards: VisaoGeralCard[];
  cardCommitments: CardCommitment[];
  cardTransactions: CardTx[];
  cumulativePendingTxs: (PendingTx & { date: string })[];
  activeDebts: ActiveDebt[];
  scheduledMonth: ScheduledRow[];
  /** Investimentos e movimentos consolidados: o rendimento sai de resumoCarteira, como na tela Investimentos. */
  investments: Investimento[];
  investmentMovements: Movimento[];
  /** false quando a leitura dos movimentos falhou (o painel usa a conta sem eles). */
  investmentMovementsOk: boolean;
  paidMovements: PaidMovement[];
  debtPaymentTxIds: Set<string>;
};

const EMPTY: Omit<VisaoGeralData, "loading" | "loaded"> = {
  transactions: [],
  previousTransactions: [],
  accounts: [],
  cards: [],
  cardCommitments: [],
  cardTransactions: [],
  cumulativePendingTxs: [],
  activeDebts: [],
  scheduledMonth: [],
  investments: [],
  investmentMovements: [],
  investmentMovementsOk: true,
  paidMovements: [],
  debtPaymentTxIds: new Set(),
};

const toISODate = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

type PaidRow = { id: string; amount: number; type: string; date: string; description: string | null; investment_id: string | null; transfer_direction: string | null };

// Movimento pago fora do cartão: receita e despesa (inclui o pagamento de fatura, que tira
// dinheiro da conta) e aporte/resgate. Transferência entre contas é neutra e fica de fora.
const toPaidMovement = (row: PaidRow): PaidMovement | null => {
  const amount = Number(row.amount || 0);
  const description = row.description?.trim();
  if (row.type === "income") return { date: row.date, amount, label: description || "Receita" };
  if (row.type === "expense") return { date: row.date, amount: -amount, label: description || "Despesa" };
  if (row.type === "transfer" && row.investment_id) {
    const resgate = row.transfer_direction === "in";
    return { date: row.date, amount: resgate ? amount : -amount, label: description || (resgate ? "Resgate" : "Aporte") };
  }
  return null;
};

export const useVisaoGeralData = (userId: string | undefined, monthStart: Date, monthEnd: Date, today: Date): VisaoGeralData => {
  const [data, setData] = useState<VisaoGeralData>({ loading: true, loaded: false, ...EMPTY });

  // Recorrências materializadas até o mês visto; quando novas linhas entram, a versão muda e recarrega.
  const { version: recurrenceVersion } = useEnsureRecurrencesUpTo(monthEnd);

  // O dia de hoje entra na leitura (janela do caixa projetado): quando o dia vira, lê de novo.
  const todayTime = today.getTime();

  useEffect(() => {
    if (!userId) {
      setData({ loading: false, loaded: true, ...EMPTY });
      return;
    }
    let cancelled = false;

    const load = async () => {
      setData((prev) => ({ ...prev, loading: true }));
      const day = new Date(todayTime);
      const prevMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1);
      const prevMonthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth(), 0);
      // Janela cumulativa do caixa projetado: de min(início do mês, hoje) ao fim do mês visto.
      // Começa no início do mês para incluir o que venceu e não foi pago (ainda vai sair do caixa).
      const cumulativeStartIso = toISODate(monthStart < day ? monthStart : day);
      const cumulativeEndIso = toISODate(monthEnd);
      const TX_COLUMNS =
        "id, card_id, category_id, amount, type, status, date, description, is_invoice_payment, investment_id, transfer_direction, is_installment, is_recurring, repasse_id, categories ( id, name )";

      const [txCurrent, txPrev, accountsRes, cardsRes, schedMonthRes, cardCommitRes, cardTxRes, pendingRes, debtsRes, investmentsRes, paidRes, debtPaymentsRes, invMovRes] =
        await Promise.all([
          supabase.from("transactions").select(TX_COLUMNS).gte("date", toISODate(monthStart)).lte("date", toISODate(monthEnd)),
          supabase.from("transactions").select(TX_COLUMNS).gte("date", toISODate(prevMonthStart)).lte("date", toISODate(prevMonthEnd)),
          supabase.from("accounts").select("id, balance"),
          supabase.from("cards").select("id, name, brand, color, credit_limit, closing_day, due_day"),
          supabase.from("scheduled_payments").select("id, due_date, amount, type, is_paid").gte("due_date", toISODate(monthStart)).lte("due_date", toISODate(monthEnd)),
          // Compromissos do cartão = despesas no cartão ainda não pagas (limite usado). Em páginas, como nas telas
          // de Cartões: o PostgREST corta em 1000 linhas e o limite daqui ficaria diferente do de lá.
          fetchAllRows<CardCommitment>((from, to) =>
            supabase
              .from("transactions")
              .select("card_id, amount, type, status, date, is_recurring, recurrence_parent_id, is_installment")
              .eq("type", "expense")
              .neq("status", "paid")
              .not("card_id", "is", null)
              .order("date", { ascending: true })
              .order("id", { ascending: true })
              .range(from, to) as unknown as PromiseLike<{ data: CardCommitment[] | null; error: unknown }>,
          ),
          // Despesas no cartão num intervalo que cobre o mês visto (faturas e fatura aberta).
          supabase
            .from("transactions")
            .select("card_id, amount, date, status")
            .eq("type", "expense")
            .not("card_id", "is", null)
            .gte("date", toISODate(new Date(Math.min(todayTime - 60 * 86400000, monthStart.getTime() - 60 * 86400000))))
            .lte("date", toISODate(new Date(Math.max(todayTime + 90 * 86400000, monthEnd.getTime() + 30 * 86400000)))),
          // Pendências fora do cartão na janela cumulativa.
          supabase
            .from("transactions")
            .select("id, card_id, amount, type, status, date, description, investment_id, transfer_direction")
            .neq("status", "paid")
            .is("card_id", null)
            .gte("date", cumulativeStartIso)
            .lte("date", cumulativeEndIso),
          // Dívidas ativas com vencimento na janela cumulativa.
          supabase
            .from("debts")
            .select("name, status, direction, due_date, total_with_interest, original_amount, amount_paid, has_installments, installment_amount")
            .eq("status", "active")
            .not("due_date", "is", null)
            .gte("due_date", cumulativeStartIso)
            .lte("due_date", cumulativeEndIso),
          supabase.from("investments").select("*"),
          // Movimento pago fora do cartão do início do mês em diante (sem teto): a linha cheia do caixa.
          // Num mês antigo passa fácil de 1000 linhas (o limite do Supabase por consulta): lido em páginas.
          fetchAllRows((from, to) =>
            supabase
              .from("transactions")
              .select("id, amount, type, date, description, investment_id, transfer_direction")
              .eq("status", "paid")
              .is("card_id", null)
              .in("type", ["income", "expense", "transfer"])
              .gte("date", toISODate(monthStart))
              .order("date", { ascending: true })
              .order("id", { ascending: true })
              .range(from, to),
          ),
          // Transações criadas ao pagar uma dívida: ficam fora da DRE (dívida é só caixa).
          supabase.from("debt_payments").select("transaction_id").not("transaction_id", "is", null),
          // Movimentos consolidados dos investimentos (o investido líquido e o total aportado), em páginas.
          fetchAllRows<Record<string, unknown>>((from, to) =>
            supabase
              .from("investment_movements")
              .select("*")
              .eq("consolidated", true)
              .order("date", { ascending: true })
              .order("id", { ascending: true })
              .range(from, to) as unknown as PromiseLike<{ data: Record<string, unknown>[] | null; error: unknown }>,
          ),
        ]);

      if (cancelled) return;
      setData({
        loading: false,
        loaded: true,
        transactions: (txCurrent.data as ResultTx[] | null) ?? [],
        previousTransactions: (txPrev.data as ResultTx[] | null) ?? [],
        accounts: (accountsRes.data as { id: string; balance: number }[] | null) ?? [],
        cards: (cardsRes.data as VisaoGeralCard[] | null) ?? [],
        cardCommitments: (cardCommitRes.data as CardCommitment[] | null) ?? [],
        cardTransactions: (cardTxRes.data as CardTx[] | null) ?? [],
        cumulativePendingTxs: (pendingRes.data as (PendingTx & { date: string })[] | null) ?? [],
        activeDebts: (debtsRes.data as ActiveDebt[] | null) ?? [],
        scheduledMonth: (schedMonthRes.data as ScheduledRow[] | null) ?? [],
        investments: ((investmentsRes.data as Record<string, unknown>[] | null) ?? []).map(paraInvestimento),
        investmentMovements: invMovRes.error ? [] : invMovRes.data.map(paraMovimento),
        investmentMovementsOk: !invMovRes.error,
        paidMovements: ((paidRes.data as PaidRow[] | null) ?? []).map(toPaidMovement).filter((m): m is PaidMovement => m !== null),
        debtPaymentTxIds: new Set(((debtPaymentsRes.data as { transaction_id: string }[] | null) ?? []).map((row) => row.transaction_id)),
      });
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, monthStart, monthEnd, todayTime, recurrenceVersion]);

  return data;
};
