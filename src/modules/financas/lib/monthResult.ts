import type { SliceInput } from "@/lib/categorySlices";
import { isInvoicePayment } from "@/modules/financas/lib/invoicePayment";

// Resultado do mês (a DRE pessoal da Visão geral), as categorias e as notas do mês.
// Desenho: docs/superpowers/specs/2026-12-16-flow-financas-visao-geral-design.md (Regras dos números).
//
// - Receitas e despesas pela data; compra no cartão pela data da compra.
// - Pagamento de fatura fica fora (só move dinheiro da conta para o cartão).
// - Dívidas e empréstimos ficam fora (decisão do Lucas: só no caixa). As parcelas pendentes
//   nem são transações; as pagas são, e chegam aqui pelo id (debt_payments.transaction_id).
// - Repasse fica fora: o gasto feito por outra pessoa e a devolução dela não são do Lucas
//   (docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md).

type CategoryRef = { id: string; name: string };

export type ResultTx = {
  id: string;
  type: string;
  amount: number;
  status: string | null;
  card_id: string | null;
  date: string;
  description?: string | null;
  is_invoice_payment?: boolean | null;
  category_id?: string | null;
  categories?: CategoryRef | CategoryRef[] | null;
  is_installment?: boolean | null;
  is_recurring?: boolean | null;
  repasse_id?: string | null;
};

export type MonthResult = { income: number; expense: number; result: number };

type ResultOptions = { todayIso: string; debtPaymentTxIds: Set<string> };

const counts = (tx: ResultTx, debtPaymentTxIds: Set<string>) =>
  (tx.type === "income" || tx.type === "expense") && !isInvoicePayment(tx) && !debtPaymentTxIds.has(tx.id) && !tx.repasse_id;

const resultOf = (txs: ResultTx[]): MonthResult => {
  const income = txs.filter((tx) => tx.type === "income").reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const expense = txs.filter((tx) => tx.type === "expense").reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  return { income, expense, result: income - expense };
};

/** "Até hoje" (pago ou compra no cartão, com data até hoje) e "Previsto no mês" (tudo do mês). */
export const computeMonthResult = (txs: ResultTx[], opts: ResultOptions): { realized: MonthResult; planned: MonthResult } => {
  const inResult = txs.filter((tx) => counts(tx, opts.debtPaymentTxIds));
  const realized = inResult.filter((tx) => (tx.status === "paid" || Boolean(tx.card_id)) && tx.date <= opts.todayIso);
  return { realized: resultOf(realized), planned: resultOf(inResult) };
};

/** Variação do resultado contra o mês anterior (a mesma conta da Visão geral de antes). */
export const resultVariation = (current: number, previous: number): { improved: boolean; percent: number } => {
  const improved = current >= previous;
  const percent = previous === 0 ? (current === 0 ? 0 : 100) : Math.abs(((current - previous) / previous) * 100);
  return { improved, percent };
};

/**
 * Valores por categoria para a rosca. Despesas: "done" = pago, "pending" = tudo que não está pago.
 * Receitas: "done" = pago, "pending" = pendente (como antes).
 */
export const groupByCategory = (
  txs: ResultTx[],
  opts: { type: "expense" | "income"; situation: "done" | "pending"; debtPaymentTxIds: Set<string> },
): SliceInput[] => {
  const inSituation = (tx: ResultTx) => {
    if (opts.situation === "done") return tx.status === "paid";
    return opts.type === "expense" ? tx.status !== "paid" : tx.status === "pending";
  };
  const grouped = new Map<string, SliceInput>();
  txs
    .filter((tx) => tx.type === opts.type && counts(tx, opts.debtPaymentTxIds) && inSituation(tx))
    .forEach((tx) => {
      const category = Array.isArray(tx.categories) ? tx.categories[0] : tx.categories;
      const key = tx.category_id || category?.id || "sem_categoria";
      const name = category?.name || "Sem categoria";
      const current = grouped.get(key);
      if (current) current.value += Number(tx.amount || 0);
      else grouped.set(key, { key, name, value: Number(tx.amount || 0) });
    });
  return [...grouped.values()];
};

export type MonthExtras = {
  installmentCount: number;
  installmentToPay: number;
  recurringCount: number;
  agendaIncome: number;
  agendaExpense: number;
};

type ScheduledRow = { type: string | null; amount: number | null; is_paid: boolean | null };

/** Parceladas e recorrentes do mês, e os compromissos manuais da Agenda ainda não pagos. */
export const summarizeMonthExtras = (txs: ResultTx[], scheduled: ScheduledRow[]): MonthExtras => {
  const installments = txs.filter((tx) => Boolean(tx.is_installment));
  const unpaidAgenda = scheduled.filter((item) => !item.is_paid);
  const agendaTotal = (type: string) =>
    unpaidAgenda.filter((item) => item.type === type).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return {
    installmentCount: installments.length,
    installmentToPay: installments
      .filter((tx) => tx.type === "expense" && tx.status !== "paid")
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
    recurringCount: txs.filter((tx) => Boolean(tx.is_recurring)).length,
    // A tabela só aceita payable/receivable (CHECK do banco): a receber soma em receita, a pagar em despesa.
    agendaIncome: agendaTotal("receivable"),
    agendaExpense: agendaTotal("payable"),
  };
};
