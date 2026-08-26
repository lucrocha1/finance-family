import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useFamily } from "@/contexts/FamilyContext";
import { useUpcomingDueDates } from "@/hooks/useUpcomingDueDates";
import { useEnsureRecurrencesUpTo } from "@/hooks/useEnsureRecurrencesUpTo";
import { supabase } from "@/integrations/supabase/client";
import { getInvoiceCycleForMonth, getOpenInvoiceWindow } from "@/lib/cardCycle";
import { computeSpentByCard } from "@/lib/cardSpent";
import { useChartColors } from "@/lib/chartColors";
import { computeProjectedCash, type DebtForProjection } from "@/lib/projectedCash";
import { cn } from "@/lib/utils";
import { isInvoicePayment } from "@/lib/invoicePayment";

type TransactionRow = {
  id: string;
  family_id: string;
  user_id: string | null;
  card_id: string | null;
  category_id: string | null;
  amount: number;
  type: "income" | "expense" | string;
  status: "paid" | "pending" | string | null;
  date: string;
  description?: string | null;
  investment_id?: string | null;
  transfer_direction?: string | null;
  is_installment: boolean | null;
  is_recurring: boolean | null;
  categories?:
    | {
        id: string;
        name: string;
        icon: string | null;
        color: string | null;
      }
    | {
        id: string;
        name: string;
        icon: string | null;
        color: string | null;
      }[]
    | null;
};

type AccountRow = { id: string; family_id: string; balance: number };
type CardRow = {
  id: string;
  family_id: string;
  name: string;
  brand: string | null;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
};
type ScheduledPaymentRow = {
  id: string;
  family_id: string;
  due_date: string;
  amount: number | null;
  type: string | null;
  is_paid: boolean | null;
};

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const toISODate = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const startOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth(), 1);
const endOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth() + 1, 0);
const formatMonthYear = (date: Date) => date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const formatCompactBRL = (value: number) => {
  if (Math.abs(value) >= 1_000_000) return `R$ ${(value / 1_000_000).toFixed(1).replace(".", ",")} mi`;
  if (Math.abs(value) >= 1000) return `R$ ${(value / 1000).toFixed(1).replace(".", ",")} mil`;
  return ptCurrency.format(value);
};

const formatShortDate = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const daysBetween = (a: Date, b: Date) => Math.ceil((b.getTime() - a.getTime()) / 86400000);

type DonutTooltipPayload = {
  payload?: { name?: string; value?: number; percentage?: number; color?: string };
};

const DonutTooltip = ({ active, payload }: { active?: boolean; payload?: DonutTooltipPayload[] }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-md">
      <div className="mb-1 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
        <span className="text-xs font-semibold text-foreground">{item.name}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-bold tabular-nums text-foreground">{ptCurrency.format(Number(item.value || 0))}</span>
        <span className="text-xs text-muted-foreground">{(item.percentage ?? 0).toFixed(1)}%</span>
      </div>
    </div>
  );
};

const DashboardPage = () => {
  const { family } = useFamily();
  const navigate = useNavigate();
  const chartColors = useChartColors();
  const { items: weekItems } = useUpcomingDueDates(family?.id);
  const tooltipStyle = useMemo(
    () => ({
      background: chartColors.tooltipBg,
      border: `1px solid ${chartColors.tooltipBorder}`,
      borderRadius: "0.75rem",
      color: chartColors.tooltipText,
      boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
    }),
    [chartColors],
  );

  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [previousTransactions, setPreviousTransactions] = useState<TransactionRow[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  type CardCommitmentRow = Pick<TransactionRow, "card_id" | "amount" | "type" | "status" | "date" | "is_recurring" | "is_installment"> & {
    recurrence_parent_id: string | null;
  };
  const [cardCommitments, setCardCommitments] = useState<CardCommitmentRow[]>([]);
  type CardTxRow = Pick<TransactionRow, "card_id" | "amount" | "date" | "status" | "category_id" | "categories" | "is_installment" | "is_recurring"> & {
    recurrence_parent_id: string | null;
  };
  const [cardTransactions, setCardTransactions] = useState<CardTxRow[]>([]);
  const [cumulativePendingTxs, setCumulativePendingTxs] = useState<Pick<TransactionRow, "id" | "card_id" | "amount" | "type" | "status" | "date" | "investment_id" | "transfer_direction">[]>([]);
  // Movimento de caixa PAGO (não-cartão, receita−despesa) de monthStart em diante,
  // inclusive meses seguintes. Usado só pra abrir o gráfico de Fluxo no saldo REAL
  // do início do mês visualizado (meses passados/futuros).
  const [paidNetSinceMonthStart, setPaidNetSinceMonthStart] = useState(0);
  // Dívidas ativas com due_date em [min(monthStart, hoje), monthEnd]. Usadas
  // tanto pra projeção cumulativa (Caixa Projetado) quanto pro Fluxo do
  // Período / gráfico de Fluxo de Caixa (mês visualizado).
  const [activeDebts, setActiveDebts] = useState<(DebtForProjection & { due_date: string })[]>([]);
  const [scheduledMonth, setScheduledMonth] = useState<ScheduledPaymentRow[]>([]);
  const [investments, setInvestments] = useState<{ type: string; amount_invested: number; current_value: number }[]>([]);

  const [categoriesTab, setCategoriesTab] = useState<"paid" | "pending">("paid");
  const [incomeTab, setIncomeTab] = useState<"paid" | "pending">("paid");
  const [flowTab, setFlowTab] = useState<"realized" | "projected">("realized");

  const monthStart = useMemo(() => startOfMonth(selectedMonth), [selectedMonth]);
  const monthEnd = useMemo(() => endOfMonth(selectedMonth), [selectedMonth]);
  const prevMonthStart = useMemo(() => startOfMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1)), [selectedMonth]);
  const prevMonthEnd = useMemo(() => endOfMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1)), [selectedMonth]);

  // Garante que recorrências estejam materializadas até o mês visualizado.
  // Quando o usuário navega pra meses distantes, o hook estende o horizonte
  // de geração — version muda quando novas linhas são inseridas, triggando
  // reload do loadDashboard.
  const { version: recurrenceVersion } = useEnsureRecurrencesUpTo(monthEnd);

  useEffect(() => {
    if (!family?.id) {
      setLoading(false);
      setTransactions([]);
      setPreviousTransactions([]);
      setAccounts([]);
      setCards([]);
      setCardCommitments([]);
      setCardTransactions([]);
      setCumulativePendingTxs([]);
      setActiveDebts([]);
      setScheduledMonth([]);
      setInvestments([]);
      return;
    }

    const loadDashboard = async () => {
      setLoading(true);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayIso = toISODate(today);
      // Janela cumulativa: do início do mês visualizado (ou de hoje, o que vier
      // ANTES) até o fim do mês visualizado. Começa em min(monthStart, hoje) — e
      // NÃO em hoje — pra INCLUIR obrigações vencidas e ainda não pagas do mês
      // (conta/fatura/parcela em atraso): elas continuam devidas e vão sair do
      // caixa, então precisam entrar no Caixa Projetado. Assim o número bate com
      // a curva "Projetado" do gráfico (que já conta o mês inteiro). Mês passado
      // → range vazio (start > end) → sem projeção.
      const cumulativeEndIso = toISODate(monthEnd);
      const cumulativeStartIso = toISODate(monthStart < today ? monthStart : today);
      // Sem filtro de .eq("family_id"): a RLS (user_id = auth.uid()) já isola por
      // usuário; filtrar family_id escondia linhas cujo family_id ficou defasado
      // (troca/entrada de família), fazendo o Dashboard divergir de
      // Reports/Transactions/Cards/Schedule que já removeram esse filtro.
      const [txCurrent, txPrev, accountsRes, cardsRes, schedMonthRes, cardCommitRes, cardTxRes, cumulativePendingRes, activeDebtsRes, investmentsRes, paidSinceRes] = await Promise.all([
        supabase
          .from("transactions")
          .select("id, family_id, user_id, card_id, category_id, amount, type, status, date, description, is_invoice_payment, investment_id, transfer_direction, is_installment, is_recurring, categories ( id, name, icon, color )")
          .gte("date", toISODate(monthStart))
          .lte("date", toISODate(monthEnd)),
        supabase
          .from("transactions")
          .select("id, family_id, user_id, card_id, category_id, amount, type, status, date, description, is_installment, is_recurring")
          .gte("date", toISODate(prevMonthStart))
          .lte("date", toISODate(prevMonthEnd)),
        supabase.from("accounts").select("id, family_id, balance"),
        supabase.from("cards").select("id, family_id, name, brand, credit_limit, closing_day, due_day"),
        supabase
          .from("scheduled_payments")
          .select("id, family_id, due_date, amount, type, is_paid")
          .gte("due_date", toISODate(monthStart))
          .lte("due_date", toISODate(monthEnd)),
        // Compromissos do cartão = todas as despesas com cartão ainda não pagas.
        // Inclui date, status, is_recurring e recurrence_parent_id pra
        // computeSpentByCard distinguir parcelas (somam todas as futuras)
        // de recorrentes (só a próxima ocorrência conta).
        supabase
          .from("transactions")
          .select("card_id, amount, type, status, date, is_recurring, recurrence_parent_id, is_installment")
          .eq("type", "expense")
          .neq("status", "paid")
          .not("card_id", "is", null),
        // Todas as despesas no cartão num range que cobre o mês visualizado.
        // Range dinâmico: min(today-60d, monthStart-60d) a max(today+90d,
        // monthEnd+30d) — garante que faturas de meses muito futuros
        // capturem assinaturas/recorrentes de cartão já geradas.
        supabase
          .from("transactions")
          .select("card_id, amount, date, status, category_id, is_installment, is_recurring, recurrence_parent_id, categories(id, name, color, icon)")
          .eq("type", "expense")
          .not("card_id", "is", null)
          .gte("date", toISODate(new Date(Math.min(
            Date.now() - 60 * 86400000,
            monthStart.getTime() - 60 * 86400000,
          ))))
          .lte("date", toISODate(new Date(Math.max(
            Date.now() + 90 * 86400000,
            monthEnd.getTime() + 30 * 86400000,
          )))),
        // Pendências cumulativas (não-cartão) na janela [min(monthStart,hoje), monthEnd].
        // Inclui as vencidas-não-pagas do mês. Usado pra Caixa Projetado (acumula
        // meses futuros e conta o que ainda vai sair).
        supabase
          .from("transactions")
          .select("id, card_id, amount, type, status, date, investment_id, transfer_direction")
          .neq("status", "paid")
          .is("card_id", null)
          .gte("date", cumulativeStartIso)
          .lte("date", cumulativeEndIso),
        // Dívidas/empréstimos ativos com vencimento na janela
        // [min(monthStart, hoje), monthEnd]. Cobre tanto o mês visualizado
        // (pra Fluxo do Período / gráfico) quanto a janela cumulativa
        // (pra Caixa Projetado / Variação Prevista). Filtragem fina é local.
        supabase
          .from("debts")
          .select("status, direction, due_date, total_with_interest, original_amount, amount_paid, has_installments, installment_amount")
          .eq("status", "active")
          .not("due_date", "is", null)
          .gte("due_date", cumulativeStartIso)
          .lte("due_date", cumulativeEndIso),
        // Investimentos do usuário (RLS isola) — resumo no Dashboard.
        supabase.from("investments").select("type, amount_invested, current_value"),
        // Movimento pago (não-cartão) de monthStart em diante (sem teto superior),
        // pra abrir a curva de Fluxo no saldo real do início do mês visualizado.
        // Receita/despesa + transferências de INVESTIMENTO (aporte/resgate) — que
        // mexem no caixa; transferência entre contas (investment_id null) fica de fora.
        supabase
          .from("transactions")
          .select("amount, type, transfer_direction, investment_id")
          .eq("status", "paid")
          .is("card_id", null)
          .or("type.in.(income,expense),and(type.eq.transfer,investment_id.not.is.null)")
          .gte("date", toISODate(monthStart)),
      ]);

      setTransactions((txCurrent.data as TransactionRow[] | null) ?? []);
      setPreviousTransactions((txPrev.data as TransactionRow[] | null) ?? []);
      setAccounts((accountsRes.data as AccountRow[] | null) ?? []);
      setCards((cardsRes.data as CardRow[] | null) ?? []);
      setCardCommitments((cardCommitRes.data as CardCommitmentRow[] | null) ?? []);
      setCardTransactions((cardTxRes.data as CardTxRow[] | null) ?? []);
      setCumulativePendingTxs((cumulativePendingRes.data as Pick<TransactionRow, "id" | "card_id" | "amount" | "type" | "status" | "date" | "investment_id" | "transfer_direction">[] | null) ?? []);
      setActiveDebts((activeDebtsRes.data as (DebtForProjection & { due_date: string })[] | null) ?? []);
      setScheduledMonth((schedMonthRes.data as ScheduledPaymentRow[] | null) ?? []);
      setInvestments((investmentsRes.data as { type: string; amount_invested: number; current_value: number }[] | null) ?? []);
      setPaidNetSinceMonthStart(
        ((paidSinceRes.data as { amount: number; type: string; transfer_direction: string | null }[] | null) ?? []).reduce(
          (sum, t) => {
            // Entrada: receita ou resgate (transfer 'in'); saída: despesa ou aporte (transfer 'out').
            const inflow = t.type === "income" || (t.type === "transfer" && t.transfer_direction === "in");
            return sum + (inflow ? Number(t.amount || 0) : -Number(t.amount || 0));
          },
          0,
        ),
      );
      setLoading(false);
    };

    void loadDashboard();
  }, [family?.id, monthEnd, monthStart, prevMonthEnd, prevMonthStart, recurrenceVersion]);

  // Impacto de uma dívida no fluxo (montante que sai/entra do caixa).
  // Para parceladas, usa a próxima parcela; à vista, usa o restante.
  const debtCashAmount = (debt: DebtForProjection) => {
    const total = Number(debt.total_with_interest ?? debt.original_amount ?? 0);
    const remaining = Math.max(0, total - Number(debt.amount_paid ?? 0));
    if (remaining <= 0) return 0;
    const installment = Number(debt.installment_amount ?? 0);
    return debt.has_installments && installment > 0 ? Math.min(installment, remaining) : remaining;
  };

  // Dívidas com vencimento no mês visualizado — alimentam Fluxo do Período
  // e gráfico de Fluxo de Caixa.
  const monthDebts = useMemo(() => {
    const startIso = toISODate(monthStart);
    const endIso = toISODate(monthEnd);
    return activeDebts.filter((d) => d.due_date >= startIso && d.due_date <= endIso);
  }, [activeDebts, monthEnd, monthStart]);

  // Dívidas na janela cumulativa [min(monthStart,hoje), monthEnd] — alimentam
  // Caixa Projetado. Começa no início do mês (não em hoje) pra incluir parcelas
  // vencidas e ainda não pagas do mês, que continuam devidas (bate com o gráfico).
  const cumulativeDebts = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startIso = toISODate(monthStart < today ? monthStart : today);
    const endIso = toISODate(monthEnd);
    return activeDebts.filter((d) => d.due_date >= startIso && d.due_date <= endIso);
  }, [activeDebts, monthEnd, monthStart]);

  const totals = useMemo(() => {
    // O pagamento de fatura é transferência entre conta e cartão (neutro ao
    // patrimônio): a compra no cartão já reduziu o patrimônio na DATA DA COMPRA,
    // pagar a fatura só move dinheiro. Fica fora do gasto — assim "Despesas"
    // bate com Transações/Relatórios/donut (todos usam isInvoicePayment).
    const notPayment = (tx: TransactionRow) => !isInvoicePayment(tx);
    // REALIZADO = o que já aconteceu, mesma regra do "realizado" dos Relatórios:
    // pago OU compra no cartão (conta pela data da compra, independe da fatura).
    const isRealized = (tx: TransactionRow) => tx.status === "paid" || Boolean(tx.card_id);
    const realizedIncome = transactions.filter((tx) => tx.type === "income" && notPayment(tx) && isRealized(tx)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const realizedExpense = transactions.filter((tx) => tx.type === "expense" && notPayment(tx) && isRealized(tx)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    // PROJEÇÃO do mês = tudo do mês por data (pago + a receber/pagar pendente)
    // mais as dívidas do mês (i_owe despesa, they_owe receita). Compra no cartão
    // conta pela data; o pagamento de fatura continua fora.
    const allIncome = transactions.filter((tx) => tx.type === "income" && notPayment(tx)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const allExpense = transactions.filter((tx) => tx.type === "expense" && notPayment(tx)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    let debtExpense = 0;
    let debtIncome = 0;
    monthDebts.forEach((d) => {
      const amount = debtCashAmount(d);
      if (amount <= 0) return;
      if (d.direction === "they_owe") debtIncome += amount;
      else debtExpense += amount;
    });
    const projectedIncome = allIncome + debtIncome;
    const projectedExpense = allExpense + debtExpense;
    // Realizado do mês anterior (mesma metodologia) pra uma variação % justa.
    const prevRealizedIncome = previousTransactions.filter((tx) => tx.type === "income" && notPayment(tx) && (tx.status === "paid" || Boolean(tx.card_id))).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const prevRealizedExpense = previousTransactions.filter((tx) => tx.type === "expense" && notPayment(tx) && (tx.status === "paid" || Boolean(tx.card_id))).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    return {
      realizedIncome,
      realizedExpense,
      realizedBalance: realizedIncome - realizedExpense,
      projectedIncome,
      projectedExpense,
      projectedBalance: projectedIncome - projectedExpense,
      previousRealizedBalance: prevRealizedIncome - prevRealizedExpense,
    };
  }, [monthDebts, previousTransactions, transactions]);

  // Resumo de investimentos: total investido, valor atual e rentabilidade.
  const investmentTotals = useMemo(() => {
    const invested = investments.reduce((sum, i) => sum + Number(i.amount_invested || 0), 0);
    const current = investments.reduce((sum, i) => sum + Number(i.current_value || 0), 0);
    const gain = current - invested;
    const gainPct = invested > 0 ? (gain / invested) * 100 : 0;
    return { invested, current, gain, gainPct, count: investments.length };
  }, [investments]);

  const balanceVariation = useMemo(() => {
    // Realizado atual vs realizado anterior (mesma metodologia dos dois lados),
    // pra o % descrever exatamente o número grande do card (F58/F62).
    const current = totals.realizedBalance;
    const previous = totals.previousRealizedBalance;
    const improved = current >= previous;
    const percentage = previous === 0 ? (current === 0 ? 0 : 100) : Math.abs(((current - previous) / previous) * 100);
    return { improved, value: percentage };
  }, [totals.realizedBalance, totals.previousRealizedBalance]);

  const totalBankBalance = useMemo(() => accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0), [accounts]);

  // Patrimônio = caixa (soma das contas) + valor atual dos investimentos. O
  // investido fica FORA do Saldo Atual/Caixa Projetado, mas soma aqui.
  const patrimonio = useMemo(() => totalBankBalance + investmentTotals.current, [totalBankBalance, investmentTotals]);

  // Faturas de cartão que vencem no mês visível, tratadas como UMA despesa
  // pendente única na data de vencimento. Se a fatura já foi paga (via
  // "Pagar Fatura"), todas as txs do ciclo viraram status=paid → unpaid=0
  // → não geramos evento sintético (o "Pagamento Fatura" não-cartão já
  // está em transactions e é contado normalmente).
  const cardInvoiceProjections = useMemo(() => {
    const events: Array<{ dueDate: Date; amount: number; cardId: string }> = [];
    cards.forEach((card) => {
      const closingDay = Number(card.closing_day || 0);
      const dueDay = Number(card.due_day || 0);
      if (!closingDay || !dueDay) return;
      const cycle = getInvoiceCycleForMonth(closingDay, dueDay, monthStart.getFullYear(), monthStart.getMonth());
      const cycleStartIso = toISODate(cycle.cycleStart);
      const cycleEndIso = toISODate(cycle.cycleEnd);
      const unpaid = cardTransactions
        .filter((tx) => tx.card_id === card.id && tx.date >= cycleStartIso && tx.date <= cycleEndIso && tx.status !== "paid")
        .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
      if (unpaid > 0) {
        events.push({ dueDate: cycle.dueDate, amount: unpaid, cardId: card.id });
      }
    });
    return events;
  }, [cards, cardTransactions, monthStart]);

  // Projeção cumulativa: do saldo atual, somamos todas as pendências (não-cartão)
  // entre hoje e o fim do mês visualizado, e descontamos todas as faturas de cartão
  // cujo vencimento cai nessa mesma janela. Assim, ao navegar pra meses futuros, o
  // saldo projetado acumula os meses intermediários (ex: maio +500 + junho +300 = 800
  // de variação sobre o saldo atual). Pra meses passados, a janela fica vazia e a
  // projeção iguala o saldo atual.
  const projectedResult = useMemo(
    () =>
      computeProjectedCash({
        totalBankBalance,
        cumulativePendingTxs,
        cards,
        cardTransactions,
        monthEnd,
        debts: cumulativeDebts,
      }),
    [cumulativePendingTxs, cumulativeDebts, cards, cardTransactions, monthEnd, totalBankBalance],
  );
  const projectedCash = projectedResult.projected;
  const projectedDelta = projectedResult.delta;

  const quickSummary = useMemo(() => {
    const pendingInMonth = scheduledMonth.filter((item) => !item.is_paid);
    const predictedIncome = pendingInMonth.filter((item) => item.type === "income").reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const predictedExpense = pendingInMonth.filter((item) => item.type === "expense").reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return {
      predictedIncome,
      predictedExpense,
      installmentCount: transactions.filter((tx) => Boolean(tx.is_installment)).length,
      installmentPending: pendingInMonth.reduce((sum, item) => sum + Number(item.amount || 0), 0),
      recurringCount: transactions.filter((tx) => Boolean(tx.is_recurring)).length,
    };
  }, [scheduledMonth, transactions]);

  // Limite utilizado por cartão usando computeSpentByCard:
  // - spent = ciclo aberto + ciclos futuros (parcelas/recorrentes)
  // - overdue = ciclos passados não pagos (não inflam limite, mas ficam
  //   visíveis pra reconciliar)
  const cardSpentMap = useMemo(
    () => computeSpentByCard(cards, cardCommitments),
    [cards, cardCommitments],
  );
  const expensesByCard = useMemo(
    () =>
      cards.map((card) => {
        const r = cardSpentMap.get(card.id);
        return {
          ...card,
          spent: r?.spent ?? 0,
          currentCycle: r?.currentCycle ?? 0,
          currentCycleCount: r?.currentCycleCount ?? 0,
          futureCycles: r?.futureCycles ?? 0,
          futureCount: r?.futureCount ?? 0,
          overdue: r?.overdue ?? 0,
          overdueCount: r?.overdueCount ?? 0,
          limit: r?.limit ?? Number(card.credit_limit || 0),
          available: r?.available ?? 0,
          ratio: r?.ratio ?? 0,
        };
      }),
    [cards, cardSpentMap],
  );
  const totalOverdue = useMemo(
    () =>
      Array.from(cardSpentMap.values()).reduce(
        (acc, r) => ({ amount: acc.amount + r.overdue, count: acc.count + r.overdueCount }),
        { amount: 0, count: 0 },
      ),
    [cardSpentMap],
  );

  // Faturas abertas (próxima a vencer) por cartão.
  const openInvoices = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return cards
      .filter((card) => Number(card.closing_day) > 0 && Number(card.due_day) > 0)
      .map((card) => {
        const window = getOpenInvoiceWindow(Number(card.closing_day), Number(card.due_day), today);
        const startIso = toISODate(window.invoiceStart);
        const endIso = toISODate(window.invoiceEnd);
        // Só compras ainda não pagas: se parte da fatura já foi quitada, o total
        // "a pagar" reflete o restante (alinha com o widget da Semana, que
        // também ignora o que já foi pago).
        const total = cardTransactions
          .filter((tx) => tx.card_id === card.id && tx.date >= startIso && tx.date <= endIso && tx.status !== "paid")
          .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
        const daysToClose = daysBetween(today, window.invoiceEnd);
        const daysToDue = daysBetween(today, window.dueDate);
        return {
          id: card.id,
          name: card.name,
          brand: card.brand,
          total,
          invoiceStart: window.invoiceStart,
          invoiceEnd: window.invoiceEnd,
          dueDate: window.dueDate,
          daysToClose,
          daysToDue,
        };
      })
      .filter((row) => row.total > 0)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  }, [cardTransactions, cards]);

  const donutData = useMemo(() => {
    const grouped = new Map<string, { name: string; value: number; color: string }>();
    const addTx = (tx: { amount: number; category_id?: string | null; categories?: TransactionRow["categories"] }) => {
      const rawCategory = Array.isArray(tx.categories) ? tx.categories[0] : tx.categories;
      const key = tx.category_id || rawCategory?.id || "sem_categoria";
      const name = rawCategory?.name || "Sem categoria";
      const color = rawCategory?.color || "#6b7280";
      const value = Number(tx.amount || 0);
      const current = grouped.get(key);
      if (current) current.value += value;
      else grouped.set(key, { name, value, color });
    };

    // Todas as despesas do mês visualizado, agrupadas por categoria e contadas
    // pela DATA DA COMPRA — mesma convenção de Relatórios/Orçamento (decisão
    // "por proposito"): tanto não-cartão quanto compras no cartão entram pelo
    // mês em que a compra ocorreu, não pelo vencimento da fatura (isso fica só
    // pra projeção de caixa). O split Pago/A Pagar continua por status: paid =
    // lançamento/fatura quitada; pending (ou null) = em aberto.
    transactions
      .filter((tx) => tx.type === "expense")
      // Exclui o lançamento não-cartão "Pagamento Fatura": as compras do cartão
      // já entram por suas categorias, então contar o pagamento dobraria o valor
      // e entope "Sem categoria". Mesmo helper canônico de todas as telas.
      .filter((tx) => !isInvoicePayment(tx))
      .filter((tx) => (categoriesTab === "paid" ? tx.status === "paid" : tx.status !== "paid"))
      .forEach(addTx);

    const total = [...grouped.values()].reduce((sum, item) => sum + item.value, 0);
    const sorted = [...grouped.values()].sort((a, b) => b.value - a.value);
    const TOP = 6;
    const top = sorted.slice(0, TOP);
    const rest = sorted.slice(TOP);
    const rows = top.map((item) => ({ ...item, percentage: total > 0 ? (item.value / total) * 100 : 0 }));
    if (rest.length > 0) {
      const restValue = rest.reduce((sum, item) => sum + item.value, 0);
      rows.push({ name: `Outros (${rest.length})`, value: restValue, color: "#6b7280", percentage: total > 0 ? (restValue / total) * 100 : 0 });
    }
    return { rows, total };
  }, [categoriesTab, transactions]);

  const incomeDonutData = useMemo(() => {
    const grouped = new Map<string, { name: string; value: number; color: string }>();
    transactions
      .filter((tx) => tx.type === "income")
      .filter((tx) => (incomeTab === "paid" ? tx.status === "paid" : tx.status === "pending"))
      .forEach((tx) => {
        const rawCategory = Array.isArray(tx.categories) ? tx.categories[0] : tx.categories;
        const key = tx.category_id || rawCategory?.id || "sem_categoria";
        const name = rawCategory?.name || "Sem categoria";
        const color = rawCategory?.color || "#22c55e";
        const value = Number(tx.amount || 0);
        const current = grouped.get(key);
        if (current) current.value += value;
        else grouped.set(key, { name, value, color });
      });

    const total = [...grouped.values()].reduce((sum, item) => sum + item.value, 0);
    const sorted = [...grouped.values()].sort((a, b) => b.value - a.value);
    const TOP = 6;
    const top = sorted.slice(0, TOP);
    const rest = sorted.slice(TOP);
    const rows = top.map((item) => ({ ...item, percentage: total > 0 ? (item.value / total) * 100 : 0 }));
    if (rest.length > 0) {
      const restValue = rest.reduce((sum, item) => sum + item.value, 0);
      rows.push({ name: `Outros (${rest.length})`, value: restValue, color: "#6b7280", percentage: total > 0 ? (restValue / total) * 100 : 0 });
    }
    return { rows, total };
  }, [incomeTab, transactions]);

  // Saldo REAL no início do mês visualizado — abertura da curva de Fluxo de Caixa.
  // A curva de SALDO conta pagamentos de fatura (movem o caixa de verdade).
  // - Mês atual/passado: saldo atual − TODO o movimento pago (não-cartão) de
  //   monthStart em diante (inclui meses seguintes). Assim a curva de um mês
  //   passado fecha no saldo daquele mês, não no saldo de hoje; e no mês atual
  //   equivale ao movimento do próprio mês (a aba Realizado termina no Saldo atual).
  // - Mês futuro: saldo projetado acumulado de hoje até o início do mês (soma os
  //   meses intermediários). Assim a curva continua de onde o mês anterior
  //   fecharia e termina exatamente no Caixa Projetado — sem "reiniciar" no saldo
  //   de hoje ignorando as pendências no caminho.
  const flowOpening = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (monthStart > today) {
      const monthStartIso = toISODate(monthStart);
      const dayBeforeMonth = new Date(monthStart.getTime() - 86400000);
      return computeProjectedCash({
        totalBankBalance,
        cumulativePendingTxs: cumulativePendingTxs.filter((tx) => tx.date < monthStartIso),
        cards,
        cardTransactions,
        monthEnd: dayBeforeMonth,
        today,
        debts: cumulativeDebts,
      }).projected;
    }
    return totalBankBalance - paidNetSinceMonthStart;
  }, [monthStart, totalBankBalance, paidNetSinceMonthStart, cumulativePendingTxs, cards, cardTransactions, cumulativeDebts]);

  const flowData = useMemo(() => {
    const daysInMonth = monthEnd.getDate();
    const rows = Array.from({ length: daysInMonth }, (_, index) => ({ day: index + 1, change: 0, saldo: 0 }));

    // Card-funded transactions don't affect cash flow individually —
    // the invoice payment does, as a single event on its due date.
    transactions
      .filter((tx) => !tx.card_id)
      // Exclui transferências: são neutras ao caixa total, mas geram 2 rows
      // (out/in) que caíam ambas no ramo -amount, subtraindo 2x do fluxo (F59).
      .filter((tx) => tx.type === "income" || tx.type === "expense" || (tx.type === "transfer" && Boolean(tx.investment_id)))
      .filter((tx) => (flowTab === "realized" ? tx.status === "paid" : tx.status === "paid" || tx.status === "pending" || tx.status === null))
      .forEach((tx) => {
        const day = new Date(`${tx.date}T00:00:00`).getDate();
        const index = day - 1;
        if (index < 0 || index >= rows.length) return;
        // Aporte de investimento (transfer 'out') sai; resgate (transfer 'in') entra.
        const signed = tx.type === "transfer"
          ? (tx.transfer_direction === "in" ? Number(tx.amount || 0) : -Number(tx.amount || 0))
          : tx.type === "income" ? Number(tx.amount || 0) : -Number(tx.amount || 0);
        rows[index].change += signed;
      });

    // Inject projected card-invoice payments on their due date (only on
    // the projected tab — realized shows real payments only).
    if (flowTab === "projected") {
      cardInvoiceProjections.forEach((ev) => {
        if (ev.dueDate.getMonth() !== monthEnd.getMonth() || ev.dueDate.getFullYear() !== monthEnd.getFullYear()) return;
        const index = ev.dueDate.getDate() - 1;
        if (index < 0 || index >= rows.length) return;
        rows[index].change -= ev.amount;
      });
      // Dívidas/empréstimos vencendo no mês: i_owe sai do caixa, they_owe entra.
      monthDebts.forEach((debt) => {
        const amount = debtCashAmount(debt);
        if (amount <= 0) return;
        const day = new Date(`${debt.due_date}T00:00:00`).getDate();
        const index = day - 1;
        if (index < 0 || index >= rows.length) return;
        rows[index].change += debt.direction === "they_owe" ? amount : -amount;
      });
    }

    // Começa no saldo do início do mês (não no zero): a linha vira o SALDO ao
    // longo do mês, terminando no saldo atual (realizado) / projetado.
    let running = flowOpening;
    return rows.map((row) => {
      running += row.change;
      return { ...row, saldo: running };
    });
  }, [cardInvoiceProjections, flowOpening, flowTab, monthDebts, monthEnd, transactions]);

  const flowLastValue = flowData[flowData.length - 1]?.saldo ?? 0;
  // Movimento líquido do mês (variação), pra mostrar como contexto no card.
  const flowMovement = flowLastValue - flowOpening;

  return (
    <div className="space-y-6">
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-2">
        <div className="flex items-center justify-between rounded-xl border border-border bg-card px-2 py-2">
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))} aria-label="◀ Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="min-w-[190px] text-center text-base font-bold text-foreground">{capitalize(formatMonthYear(selectedMonth))}</p>
          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))} aria-label="Próximo mês ▶">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-lg border-border bg-card text-xs font-medium"
          onClick={() => setSelectedMonth(startOfMonth(new Date()))}
          disabled={selectedMonth.getFullYear() === new Date().getFullYear() && selectedMonth.getMonth() === new Date().getMonth()}
        >
          Mês atual
        </Button>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-brandDark p-6 text-white shadow-card sm:p-8">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 text-white/[0.05]"
          viewBox="0 0 400 200"
          preserveAspectRatio="xMaxYMid slice"
        >
          <defs>
            <pattern id="heroPattern" x="0" y="0" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M0 24 L24 0 L48 24 L24 48 Z" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="400" height="200" fill="url(#heroPattern)" />
        </svg>

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[1px] text-brandDark-muted">Saldo bancário</p>
            <div className="flex items-baseline gap-3">
              <p className="text-4xl font-bold tabular-nums sm:text-5xl">{ptCurrency.format(totalBankBalance)}</p>
              <span className="text-sm font-medium text-brandDark-muted">
                {accounts.length} conta{accounts.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="pill" onClick={() => navigate("/transactions")} className="gap-2">
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
            <Button size="pill" variant="outline-dark" onClick={() => navigate("/transactions")} className="gap-2">
              <Send className="h-4 w-4" />
              Transferir
            </Button>
            <Button size="pill" variant="outline-dark" onClick={() => navigate("/schedule")} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              Agendar
            </Button>
            <Button size="icon-pill" variant="ghost-dark" onClick={() => navigate("/settings")} aria-label="Mais ações">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <Card className="glass-card rounded-xl border-border bg-card">
        <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground">Saldo atual</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{ptCurrency.format(totalBankBalance)}</p>
            <p className="text-xs text-muted-foreground">Soma das contas</p>
          </div>
          <div className="sm:border-l sm:border-border sm:pl-4">
            <p className="text-xs font-semibold uppercase tracking-[0.5px] text-primary">Caixa Projetado</p>
            <p className={cn("mt-1 text-2xl font-bold tabular-nums", projectedCash >= 0 ? "text-foreground" : "text-destructive")}>
              {ptCurrency.format(projectedCash)}
            </p>
            <p className="text-xs text-muted-foreground">Saldo + pendências até fim do mês</p>
          </div>
          <div className="sm:border-l sm:border-border sm:pl-4">
            <p className="text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground">Variação prevista</p>
            <p className={cn("mt-1 text-2xl font-bold tabular-nums", projectedDelta >= 0 ? "text-success" : "text-destructive")}>
              {projectedDelta >= 0 ? "+" : ""}{ptCurrency.format(projectedDelta)}
            </p>
            <p className="text-xs text-muted-foreground">Entradas − saídas previstas</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="rounded-xl border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Categorias</CardTitle>
              <div className="flex rounded-lg bg-secondary p-1">
                <button type="button" onClick={() => setCategoriesTab("paid")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", categoriesTab === "paid" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>Pago</button>
                <button type="button" onClick={() => setCategoriesTab("pending")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", categoriesTab === "pending" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>A Pagar</button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <div className="relative aspect-square h-[200px] w-full max-w-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  {donutData.rows.length ? (
                    <Pie data={donutData.rows} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
                      {donutData.rows.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                  ) : (
                    <Pie data={[{ value: 1 }]} dataKey="value" innerRadius="55%" outerRadius="85%" stroke="none" fill="hsl(var(--border))" />
                  )}
                  <Tooltip content={<DonutTooltip />} cursor={false} offset={16} wrapperStyle={{ outline: "none" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-sm font-semibold text-foreground">{formatCompactBRL(donutData.total)}</p>
                <p className="text-xs uppercase tracking-[0.5px] text-muted-foreground">TOTAL</p>
                {!loading && !donutData.rows.length && <p className="mt-2 text-xs text-muted-foreground">Sem despesas no período</p>}
              </div>
            </div>

            <div className="w-full min-w-0 space-y-2">
              {donutData.rows.length ? (
                donutData.rows.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/20 px-3 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="truncate text-sm text-foreground">{item.name}</span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                      <span className="text-sm font-semibold text-foreground">{ptCurrency.format(item.value)}</span>
                      <span className="text-xs text-muted-foreground">{item.percentage.toFixed(1)}%</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem dados no período</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Receitas por Categoria</CardTitle>
              <div className="flex rounded-lg bg-secondary p-1">
                <button type="button" onClick={() => setIncomeTab("paid")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", incomeTab === "paid" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>Recebido</button>
                <button type="button" onClick={() => setIncomeTab("pending")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", incomeTab === "pending" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>A Receber</button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <div className="relative aspect-square h-[200px] w-full max-w-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  {incomeDonutData.rows.length ? (
                    <Pie data={incomeDonutData.rows} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
                      {incomeDonutData.rows.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                  ) : (
                    <Pie data={[{ value: 1 }]} dataKey="value" innerRadius="55%" outerRadius="85%" stroke="none" fill="hsl(var(--border))" />
                  )}
                  <Tooltip content={<DonutTooltip />} cursor={false} offset={16} wrapperStyle={{ outline: "none" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-sm font-semibold text-foreground">{formatCompactBRL(incomeDonutData.total)}</p>
                <p className="text-xs uppercase tracking-[0.5px] text-muted-foreground">TOTAL</p>
                {!loading && !incomeDonutData.rows.length && <p className="mt-2 text-xs text-muted-foreground">Sem receitas no período</p>}
              </div>
            </div>

            <div className="w-full min-w-0 space-y-2">
              {incomeDonutData.rows.length ? (
                incomeDonutData.rows.map((item, idx) => (
                  <div key={`${item.name}-${idx}`} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/20 px-3 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="truncate text-sm text-foreground">{item.name}</span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                      <span className="text-sm font-semibold text-foreground">{ptCurrency.format(item.value)}</span>
                      <span className="text-xs text-muted-foreground">{item.percentage.toFixed(1)}%</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem dados no período</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground">Fluxo de Caixa</p>
                <p className={cn("mt-2 text-3xl font-bold tabular-nums", flowLastValue >= 0 ? "text-success" : "text-destructive")}>{ptCurrency.format(flowLastValue)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {flowTab === "realized" ? "Saldo hoje" : "Saldo projetado"} ·{" "}
                  <span className={cn("font-medium", flowMovement >= 0 ? "text-success" : "text-destructive")}>
                    {flowMovement >= 0 ? "+" : ""}{ptCurrency.format(flowMovement)}
                  </span>{" "}
                  no mês
                </p>
              </div>
              <div className="flex rounded-lg bg-secondary p-1">
                <button type="button" onClick={() => setFlowTab("realized")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", flowTab === "realized" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>Realizado</button>
                <button type="button" onClick={() => setFlowTab("projected")} className={cn("rounded-md px-3 py-1 text-xs font-semibold", flowTab === "projected" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>Projetado</button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={flowData}>
                  <defs>
                    <linearGradient id="flowGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.55} />
                      <stop offset="60%" stopColor="hsl(var(--primary))" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={chartColors.grid} strokeOpacity={0.65} vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: chartColors.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: chartColors.axis, fontSize: 11 }} tickFormatter={(value) => formatCompactBRL(value)} tickLine={false} axisLine={false} width={72} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => ptCurrency.format(Number(value || 0))} labelFormatter={(label) => `Dia ${label}`} />
                  <Area type="monotone" dataKey="saldo" stroke="hsl(var(--primary))" strokeWidth={2} strokeOpacity={flowTab === "projected" ? 0.4 : 1} fill="url(#flowGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {!loading && !flowData.some((row) => row.change !== 0) && <p className="mt-2 text-center text-sm text-muted-foreground">Sem movimentações no período</p>}
          </CardContent>
        </Card>

        <Card className="glass-card rounded-xl border-border bg-card">
          <CardHeader className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground">Fluxo do período</p>
            <CardDescription className="text-sm text-muted-foreground">Gasto realizado no mês + projeção com o que ainda falta</CardDescription>
            <div className="flex items-baseline gap-3">
              <CardTitle className={cn("text-3xl font-bold tabular-nums", totals.realizedBalance >= 0 ? "text-success" : "text-destructive")}>
                {ptCurrency.format(totals.realizedBalance)}
              </CardTitle>
              <span className={cn("text-sm font-semibold", balanceVariation.improved ? "text-success" : "text-destructive")}>
                {balanceVariation.improved ? "↗" : "↘"} {balanceVariation.value.toFixed(1)}%
              </span>
            </div>
            <p className="text-xs text-muted-foreground">Realizado · vs. {ptCurrency.format(totals.previousRealizedBalance)} no mês anterior</p>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>Receitas (realizado)</span>
              <span className="font-semibold tabular-nums text-success">{ptCurrency.format(totals.realizedIncome)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Despesas (realizado)</span>
              <span className="font-semibold tabular-nums text-destructive">{ptCurrency.format(totals.realizedExpense)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-border pt-2">
              <span className="font-medium text-foreground">Projeção do mês</span>
              <span className={cn("font-bold tabular-nums", totals.projectedBalance >= 0 ? "text-success" : "text-destructive")}>{ptCurrency.format(totals.projectedBalance)}</span>
            </div>
            <p className="text-xs text-muted-foreground">Inclui a receber/pagar pendente, fatura do cartão e dívidas do mês</p>
          </CardContent>
        </Card>

        <Card className="glass-card rounded-xl border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Resumo rápido</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-success"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-success/20"><ArrowUpRight className="h-3.5 w-3.5" /></span><span className="text-sm font-semibold">Receitas</span></div>
              <p className="text-lg font-bold tabular-nums">{ptCurrency.format(totals.realizedIncome)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Previsto: {ptCurrency.format(quickSummary.predictedIncome)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-destructive"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-destructive/20"><ArrowDownRight className="h-3.5 w-3.5" /></span><span className="text-sm font-semibold">Despesas</span></div>
              <p className="text-lg font-bold tabular-nums">{ptCurrency.format(totals.realizedExpense)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Previsto: {ptCurrency.format(quickSummary.predictedExpense)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-info"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-info/20"><Layers className="h-3.5 w-3.5" /></span><span className="text-sm font-semibold">Parceladas</span></div>
              <p className="text-lg font-bold tabular-nums">{quickSummary.installmentCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">A pagar: {ptCurrency.format(quickSummary.installmentPending)}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-primary"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20"><RefreshCw className="h-3.5 w-3.5" /></span><span className="text-sm font-semibold">Recorrentes</span></div>
              <p className="text-lg font-bold tabular-nums">{quickSummary.recurringCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">No período</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader className="space-y-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Investimentos</CardTitle>
              <Link to="/investments" className="text-sm font-medium text-primary hover:opacity-80">Ver todos →</Link>
            </div>
          </CardHeader>
          <CardContent>
            {investmentTotals.count === 0 ? (
              <div className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center">
                <TrendingUp className="h-8 w-8 text-muted-foreground opacity-50" />
                <p className="text-sm text-muted-foreground">Nenhum investimento cadastrado</p>
                <Link to="/investments" className="text-sm font-medium text-primary hover:opacity-80">+ Cadastrar</Link>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.5px] text-muted-foreground">Valor atual</p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold tabular-nums text-foreground">{ptCurrency.format(investmentTotals.current)}</p>
                    <span className={cn("flex items-center gap-0.5 text-sm font-semibold", investmentTotals.gain >= 0 ? "text-success" : "text-destructive")}>
                      {investmentTotals.gain >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                      {investmentTotals.gainPct >= 0 ? "+" : ""}{investmentTotals.gainPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Investido</span>
                  <span className="font-semibold tabular-nums text-foreground">{ptCurrency.format(investmentTotals.invested)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Rentabilidade</span>
                  <span className={cn("font-semibold tabular-nums", investmentTotals.gain >= 0 ? "text-success" : "text-destructive")}>
                    {investmentTotals.gain >= 0 ? "+" : ""}{ptCurrency.format(investmentTotals.gain)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{investmentTotals.count} ativo{investmentTotals.count === 1 ? "" : "s"}</p>
                <div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-sm">
                  <span className="font-semibold text-foreground">Patrimônio</span>
                  <span className="font-bold tabular-nums text-foreground">{ptCurrency.format(patrimonio)}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader className="space-y-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Gastos por Cartão</CardTitle>
              <Link to="/cards" className="text-sm font-medium text-primary hover:opacity-80">Ver todos →</Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {expensesByCard.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-secondary/20 p-4 text-sm text-muted-foreground"><p>Nenhum cartão cadastrado.</p><Link to="/cards" className="mt-2 inline-block font-medium text-primary hover:opacity-80">Ir para cartões →</Link></div>
            ) : (
              <>
                {expensesByCard.map((card) => {
                  const usageColor = card.ratio >= 80 ? "bg-destructive" : card.ratio >= 50 ? "bg-warning" : "bg-success";
                  return (
                    <div key={card.id} className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3">
                      <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm font-semibold"><CreditCard className="h-4 w-4 text-muted-foreground" />{card.name} {card.brand ? `- ${card.brand}` : ""}</p><p className="text-sm font-semibold tabular-nums">{ptCurrency.format(card.spent)}</p></div>
                      <p className="text-xs text-muted-foreground">de {ptCurrency.format(card.limit)}</p>
                      <div className="h-2 w-full rounded-full bg-secondary"><div className={cn("h-2 rounded-full transition-all", usageColor)} style={{ width: `${card.ratio}%` }} /></div>
                      <p className="text-xs text-muted-foreground">Disponível: {ptCurrency.format(card.available)} ({Math.max(100 - card.ratio, 0).toFixed(0)}%)</p>
                      {(card.currentCycle > 0 || card.futureCycles > 0) && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          {card.currentCycle > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-secondary/60 px-2 py-0.5">
                              Aberta: <span className="font-semibold text-foreground tabular-nums">{ptCurrency.format(card.currentCycle)}</span>
                              <span className="opacity-70">({card.currentCycleCount})</span>
                            </span>
                          )}
                          {card.futureCycles > 0 && (
                            <Link to={`/cards/${card.id}`} className="inline-flex items-center gap-1 rounded-md bg-info/15 px-2 py-0.5 text-info hover:bg-info/20">
                              Próximas: <span className="font-semibold tabular-nums">{ptCurrency.format(card.futureCycles)}</span>
                              <span className="opacity-70">({card.futureCount})</span>
                            </Link>
                          )}
                        </div>
                      )}
                      {card.overdue > 0 && (
                        <Link to={`/cards/${card.id}`} className="block rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-[11px] text-warning hover:bg-warning/15">
                          ⚠ {card.overdueCount} {card.overdueCount === 1 ? "compra" : "compras"} de ciclos passados não pagas ({ptCurrency.format(card.overdue)}). Marcar como pagas →
                        </Link>
                      )}
                    </div>
                  );
                })}
                {totalOverdue.amount > 0 && (
                  <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">
                    <p className="font-semibold text-warning">Reconciliação pendente</p>
                    <p>Existem {totalOverdue.count} compras em ciclos passados que continuam pendentes ({ptCurrency.format(totalOverdue.amount)}). Elas não estão inflando o limite atual, mas vale revisar — abra a fatura do ciclo correspondente e clique em "Pagar Fatura" pra marcar como pagas.</p>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Próximas Faturas</CardTitle>
              <Link to="/cards" className="text-sm font-medium text-primary hover:opacity-80">Ver cartões →</Link>
            </div>
            <CardDescription className="text-xs text-muted-foreground">Compras feitas após o fechamento entram na fatura seguinte</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {openInvoices.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-secondary/20 p-4 text-sm text-muted-foreground">
                Nenhuma fatura aberta com lançamentos.
              </div>
            ) : (
              openInvoices.map((inv) => {
                const urgent = inv.daysToDue <= 7;
                return (
                  <div key={inv.id} className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <CreditCard className="h-4 w-4 text-muted-foreground" />
                        {inv.name} {inv.brand ? `· ${inv.brand}` : ""}
                      </p>
                      <p className="text-base font-bold tabular-nums">{ptCurrency.format(inv.total)}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <div>
                        <p className="uppercase tracking-wide">Fecha</p>
                        <p className="font-semibold text-foreground">
                          {formatShortDate(inv.invoiceEnd)} <span className="font-normal text-muted-foreground">({inv.daysToClose === 0 ? "hoje" : `em ${inv.daysToClose}d`})</span>
                        </p>
                      </div>
                      <div>
                        <p className="uppercase tracking-wide">Vence</p>
                        <p className={cn("font-semibold", urgent ? "text-warning" : "text-foreground")}>
                          {formatShortDate(inv.dueDate)} <span className="font-normal text-muted-foreground">({inv.daysToDue === 0 ? "hoje" : `em ${inv.daysToDue}d`})</span>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border-border bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">Compromissos da Semana</CardTitle>
              <Link to="/schedule" className="text-sm font-medium text-primary hover:opacity-80">Ver Agenda →</Link>
            </div>
            <CardDescription className="text-xs text-muted-foreground">Vencimentos, faturas e dívidas dos próximos 7 dias</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {weekItems.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarCheck2 className="h-4 w-4 text-success" />Nada vencendo nos próximos dias</div>
            ) : (
              weekItems.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.routeTarget ?? "/schedule")}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-secondary/20 px-3 py-2 text-left hover:bg-secondary/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{item.description}</p>
                    <p className="text-xs text-muted-foreground">{new Date(`${item.date}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</p>
                  </div>
                  <span className={cn("shrink-0 text-sm font-semibold tabular-nums", item.type === "income" ? "text-success" : "text-destructive")}>
                    {item.type === "income" ? "+" : "-"}{ptCurrency.format(item.amount)}
                  </span>
                </button>
              ))
            )}
          </CardContent>
        </Card>

      </div>

      {loading && <p className="text-center text-sm text-muted-foreground">Atualizando dados do dashboard...</p>}
    </div>
  );
};

export default DashboardPage;