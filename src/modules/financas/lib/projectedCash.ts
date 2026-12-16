import { getInvoiceCycleForMonth } from "@/modules/financas/lib/cardCycle";

// computeProjectedCash — fonte da verdade pro saldo projetado em
// Dashboard e Transactions. É a soma de listProjectedCashEvents (abaixo),
// a mesma lista que desenha o saldo previsto dia a dia na Visão geral.
//
// Invariante: janela cumulativa de hoje até o fim do mês visualizado.
// A função soma TODAS as pendências não-cartão nessa janela e desconta
// as faturas de cartão cujo vencimento cai dentro dela. Isso faz com
// que navegar pra meses futuros acumule todos os meses intermediários
// (ex: maio +500 + junho +300 sobre saldo de 5000 vira 5800 ao olhar
// junho, e 6000 ao olhar julho com +200).
//
// Dependência crítica: a função depende dos filhos de recorrências
// estarem materializados no DB (a query de pendências só vê o que
// está inserido). Esse contrato é mantido pelo hook
// useEnsureRecurrencesUpTo nas páginas que consomem.
//
// Pra meses passados (monthEnd < hoje), não há projeção — retorna
// só o saldo atual sem retroceder.

const toIso = (d: Date) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export type PendingTx = {
  type: string | null;
  amount: number | null;
  // Aporte/resgate são transfer de UMA perna com investment_id; a direção dá o
  // sinal no caixa (out = aporte/saída, in = resgate/entrada). Transferência
  // entre contas tem investment_id null e continua neutra.
  investment_id?: string | null;
  transfer_direction?: string | null;
  // Data (ISO) e nome: dizem em que dia entra no gráfico do caixa e com que nome.
  date?: string;
  description?: string | null;
  // status e card_id podem existir no row — o chamador já filtra antes de passar.
};

export type CardForCycle = {
  id: string;
  name?: string | null;
  closing_day?: number | null;
  due_day?: number | null;
};

export type CardTxForCycle = {
  card_id: string | null;
  amount: number | null;
  date: string;
  status: string | null;
};

// Dívidas/empréstimos ativos com vencimento dentro da janela de projeção.
// Esperamos pré-filtragem leve no chamador (status != 'paid_off',
// due_date IS NOT NULL), mas a função revalida pra ser robusta.
export type DebtForProjection = {
  name?: string | null;
  status: string | null;
  direction: string | null; // 'i_owe' (cash out) | 'they_owe' (cash in)
  due_date: string | null;
  total_with_interest: number | null;
  original_amount: number | null;
  amount_paid: number | null;
  has_installments: boolean | null;
  installment_amount: number | null;
};

export type ProjectedCashInput = {
  totalBankBalance: number;
  cumulativePendingTxs: PendingTx[]; // já filtrados: status != paid, card_id IS NULL, date entre hoje e monthEnd
  cards: CardForCycle[];
  cardTransactions: CardTxForCycle[]; // gastos de cartão num range que cobre [hoje-60d, monthEnd+30d]
  monthEnd: Date;
  today?: Date;
  debts?: DebtForProjection[]; // ativos com due_date entre hoje e monthEnd
};

export type ProjectedCashResult = {
  projected: number;
  delta: number;
  cardInvoiceTotal: number;
  pendingIncome: number;
  pendingExpense: number;
  debtOutflow: number; // total a pagar (i_owe) na janela
  debtInflow: number; // total a receber (they_owe) na janela
  investmentOutflow: number; // aportes pendentes na janela (saída para investir)
  investmentInflow: number; // resgates pendentes na janela (entrada de resgate)
};

// Um movimento previsto do caixa: data (ISO), valor com sinal (+ entra, − sai) e nome.
// A Visão geral usa a lista para desenhar o saldo previsto dia a dia; o caixa projetado
// é a soma dela, então o fim da linha e o número do topo são sempre o mesmo.
export type CashEventKind = "income" | "expense" | "invoice" | "debt" | "investment";
export type CashEvent = { date: string; amount: number; label: string; kind: CashEventKind };

const startOfDay = (d: Date) => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

export const listProjectedCashEvents = (input: ProjectedCashInput): CashEvent[] => {
  const today = startOfDay(input.today ?? new Date());
  if (input.monthEnd < today) return [];

  const todayIso = toIso(today);
  const monthEndIso = toIso(input.monthEnd);
  // Início da janela = início do mês visualizado OU hoje, o que vier ANTES.
  // Assim obrigações vencidas e ainda não pagas DO MÊS (data < hoje) contam —
  // continuam devidas e vão sair do caixa. Pra meses futuros o início vira hoje
  // (acumulando os meses intermediários).
  const viewedMonthStart = new Date(input.monthEnd.getFullYear(), input.monthEnd.getMonth(), 1);
  const windowStart = viewedMonthStart < today ? viewedMonthStart : today;
  const windowStartIso = toIso(windowStart);

  const events: CashEvent[] = [];
  const push = (event: CashEvent) => {
    if (event.amount !== 0) events.push(event);
  };

  // Pendências fora do cartão (o chamador já filtrou a janela). Transferência de
  // investimento PENDENTE: aporte (out) sai, resgate (in) entra. Transferência entre
  // contas (sem investment_id) é neutra e fica de fora.
  for (const tx of input.cumulativePendingTxs) {
    const amount = Number(tx.amount || 0);
    const date = tx.date ?? todayIso;
    const description = tx.description?.trim();
    if (tx.type === "income") push({ date, amount, kind: "income", label: description || "Receita" });
    else if (tx.type === "expense") push({ date, amount: -amount, kind: "expense", label: description || "Despesa" });
    else if (tx.type === "transfer" && tx.investment_id) {
      const resgate = tx.transfer_direction === "in";
      if (resgate || tx.transfer_direction === "out") {
        push({ date, amount: resgate ? amount : -amount, kind: "investment", label: description || (resgate ? "Resgate" : "Aporte") });
      }
    }
  }

  // Faturas cujo vencimento cai na janela: compras não pagas do ciclo, de uma vez no vencimento.
  const startMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const endMonth = new Date(input.monthEnd.getFullYear(), input.monthEnd.getMonth(), 1);
  for (const card of input.cards) {
    const closingDay = Number(card.closing_day || 0);
    const dueDay = Number(card.due_day || 0);
    if (!closingDay || !dueDay) continue;
    const cursor = new Date(startMonth);
    while (cursor <= endMonth) {
      const cycle = getInvoiceCycleForMonth(closingDay, dueDay, cursor.getFullYear(), cursor.getMonth());
      if (cycle.dueDate >= windowStart && cycle.dueDate <= input.monthEnd) {
        const cycleStartIso = toIso(cycle.cycleStart);
        const cycleEndIso = toIso(cycle.cycleEnd);
        const unpaid = input.cardTransactions
          .filter((tx) => tx.card_id === card.id && tx.date >= cycleStartIso && tx.date <= cycleEndIso && tx.status !== "paid")
          .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
        push({ date: toIso(cycle.dueDate), amount: -unpaid, kind: "invoice", label: card.name ? `Fatura ${card.name}` : "Fatura do cartão" });
      }
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  // Dívidas/empréstimos ativos com vencimento na janela. Parceladas: o schema só guarda
  // o due_date da PRÓXIMA parcela; projetamos mês a mês até cobrir a janela (sem passar
  // do saldo devedor). À vista: o restante, uma vez, no vencimento.
  for (const debt of input.debts ?? []) {
    if (!debt.due_date) continue;
    if (debt.status && debt.status !== "active") continue;
    const total = Number(debt.total_with_interest ?? debt.original_amount ?? 0);
    const remaining = Math.max(0, total - Number(debt.amount_paid ?? 0));
    if (remaining <= 0) continue;
    const installment = Number(debt.installment_amount ?? 0);
    const hasInstallments = Boolean(debt.has_installments) && installment > 0;
    const sign = debt.direction === "they_owe" ? 1 : -1;
    const label = debt.name?.trim() || "Dívida";

    if (!hasInstallments) {
      if (debt.due_date < windowStartIso || debt.due_date > monthEndIso) continue;
      push({ date: debt.due_date, amount: sign * remaining, kind: "debt", label });
      continue;
    }

    const [y, m, d] = debt.due_date.split("-").map(Number);
    let cursorYear = y;
    let cursorMonth = m - 1; // 0-indexed
    let remainingBudget = remaining;
    while (remainingBudget > 0) {
      const lastDay = new Date(cursorYear, cursorMonth + 1, 0).getDate();
      const day = Math.min(d, lastDay);
      const dateStr = `${cursorYear}-${String(cursorMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (dateStr > monthEndIso) break;
      const slice = Math.min(installment, remainingBudget);
      // Parcela anterior à janela (de meses passados) consome o saldo devedor, mas não entra.
      if (dateStr >= windowStartIso) push({ date: dateStr, amount: sign * slice, kind: "debt", label });
      remainingBudget -= slice;
      cursorMonth += 1;
      if (cursorMonth > 11) {
        cursorMonth = 0;
        cursorYear += 1;
      }
    }
  }

  return events;
};

export const computeProjectedCash = (input: ProjectedCashInput): ProjectedCashResult => {
  const events = listProjectedCashEvents(input);
  const total = (pick: (e: CashEvent) => boolean) => events.filter(pick).reduce((sum, e) => sum + e.amount, 0);
  const delta = events.reduce((sum, e) => sum + e.amount, 0);
  return {
    projected: input.totalBankBalance + delta,
    delta,
    cardInvoiceTotal: 0 - total((e) => e.kind === "invoice"),
    pendingIncome: total((e) => e.kind === "income"),
    pendingExpense: 0 - total((e) => e.kind === "expense"),
    debtOutflow: 0 - total((e) => e.kind === "debt" && e.amount < 0),
    debtInflow: total((e) => e.kind === "debt" && e.amount > 0),
    investmentOutflow: 0 - total((e) => e.kind === "investment" && e.amount < 0),
    investmentInflow: total((e) => e.kind === "investment" && e.amount > 0),
  };
};
