// Regras da tela de Transações (lista, resumo e formulário).
// Desenho: docs/superpowers/specs/2026-12-16-flow-financas-transacoes-design.md.

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dayMonth = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

type Related = { id?: string; name?: string };

/** Uma linha de `transactions` como a tela lê (com a categoria, a conta e o cartão juntos). */
export type TransactionRow = {
  id: string;
  user_id: string | null;
  category_id: string | null;
  account_id?: string | null;
  card_id: string | null;
  description: string | null;
  amount: number;
  type: "income" | "expense" | "transfer" | string;
  status: "paid" | "pending" | string | null;
  date: string;
  notes?: string | null;
  tags?: string[] | null;
  is_invoice_payment?: boolean | null;
  is_installment?: boolean | null;
  installment_current?: number | null;
  installment_total?: number | null;
  installment_group_id?: string | null;
  is_recurring?: boolean | null;
  recurrence_type?: string | null;
  recurrence_parent_id?: string | null;
  transfer_group_id?: string | null;
  investment_id?: string | null;
  transfer_direction?: string | null;
  /** Liga o gasto de um repasse às devoluções (lib/repasses.ts). */
  repasse_id?: string | null;
  repasse_pessoa?: string | null;
  categories?: (Related & { color?: string | null; type?: string | null; icon?: string | null }) | Related[] | null;
  accounts?: (Related & { institution?: string | null }) | Related[] | null;
  cards?: (Related & { brand?: string | null }) | Related[] | null;
};

export const asSingle = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));

/**
 * Pago, pendente ou atrasado. Compra no cartão nunca atrasa pela data da compra: quem vence é a fatura,
 * então fica pendente até a fatura ser paga.
 */
export const computedStatus = (tx: Pick<TransactionRow, "status" | "card_id" | "date">, todayIso: string): "paid" | "pending" | "overdue" => {
  if (tx.status === "paid") return "paid";
  if (tx.card_id) return "pending";
  return tx.date < todayIso ? "overdue" : "pending";
};

export type InstallmentPart = { amountCents: number; date: string };

/**
 * Divide uma compra em parcelas mensais: os centavos que sobram vão para as primeiras, e cada parcela cai
 * no mesmo dia dos meses seguintes (no último dia do mês, quando ele é menor). Trabalha com a data ISO
 * direto para não escorregar de dia pelo fuso.
 */
export const splitInstallments = (totalCents: number, count: number, firstDateIso: string): InstallmentPart[] => {
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  const [baseYear, baseMonth, baseDay] = firstDateIso.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const monthIndex = baseMonth - 1 + index;
    const year = baseYear + Math.floor(monthIndex / 12);
    const month = ((monthIndex % 12) + 12) % 12;
    const day = Math.min(baseDay, new Date(year, month + 1, 0).getDate());
    return {
      amountCents: baseCents + (index < remainder ? 1 : 0),
      date: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    };
  });
};

const monthYear = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;

/** "10× de R$ 120,00 · a primeira em dez/2026, a última em set/2027". */
export const installmentHint = (totalCents: number, count: number, firstDateIso: string) => {
  const parts = splitInstallments(totalCents, count, firstDateIso);
  const exact = totalCents % count === 0;
  const each = `${exact ? "" : "cerca de "}${brl(Math.floor(totalCents / count))}`;
  return `${count}× de ${each} · a primeira em ${monthYear(parts[0].date)}, a última em ${monthYear(parts[parts.length - 1].date)}`;
};

/** O que a recorrência vai fazer, pela frequência e pela data da primeira. */
export const recurrenceHint = (type: "weekly" | "monthly" | "yearly", dateIso: string) => {
  const when =
    type === "weekly"
      ? "toda semana"
      : type === "monthly"
        ? `todo dia ${Number(dateIso.slice(8, 10))}`
        : `todo ano em ${dateIso.slice(8, 10)}/${dateIso.slice(5, 7)}`;
  return `Cria as próximas sozinho, ${when}, até você encerrar.`;
};

/** A parcela grava "Nome (3/10)"; a tabela mostra o nome e o "(3/10)" apagado, uma vez só. */
export const splitInstallmentSuffix = (description: string): { name: string; suffix: string | null } => {
  const match = description.match(/^(.*?)\s*(\(\d+\/\d+\))\s*$/);
  if (!match || !match[1]) return { name: description, suffix: null };
  return { name: match[1], suffix: match[2] };
};

/** Quarto número do resumo: o previsto para o fim do mês visto; num mês que já passou, o saldo de hoje. */
export const saldoDoFim = (input: { monthEnd: Date; today: Date; projected: number; bankBalance: number }) => {
  const todayStart = new Date(input.today);
  todayStart.setHours(0, 0, 0, 0);
  if (input.monthEnd < todayStart) return { label: "Saldo atual", value: input.bankBalance, showToday: false };
  return { label: `Saldo previsto em ${dayMonth(input.monthEnd)}`, value: input.projected, showToday: true };
};

// Formulário de transação: o "Quando" e o "Pagar com" saem do que já é gravado, sem estado novo.
export type FormTipo = "income" | "expense" | "transfer";
export type Quando = "once" | "repeat" | "installments";

/** Parcelado só na despesa; transferência não repete. */
export const quandoDe = (type: FormTipo, isRecurring: boolean, isInstallment: boolean): Quando =>
  type === "expense" && isInstallment ? "installments" : type !== "transfer" && isRecurring ? "repeat" : "once";

/** Cartão só na despesa com um cartão escolhido ("none" = sem cartão). */
export const pagarComDe = (type: FormTipo, cardId: string): "account" | "card" =>
  type === "expense" && cardId !== "none" ? "card" : "account";

/**
 * A situação que vai para o banco. Compra no cartão nasce pendente (o limite só libera quando a fatura
 * é paga). Data futura também: o dinheiro ainda não saiu e o saldo (soma tudo o que está pago, sem
 * olhar a data) cairia hoje.
 */
export const statusGravado = (input: {
  type: FormTipo;
  cardId: string | null;
  date: string;
  status: "paid" | "pending";
  todayIso: string;
}): "paid" | "pending" => {
  const compraNoCartao = input.type === "expense" && Boolean(input.cardId) && input.cardId !== "none";
  return compraNoCartao || input.date > input.todayIso ? "pending" : input.status;
};

/**
 * O que "marcar como paga/recebida" grava. Data futura passa para hoje ("paguei agora, adiantado"): senão
 * o saldo cairia hoje com uma linha datada no futuro. Devolução de repasse entra no dia em que voltou,
 * mesmo atrasada: o "Recebido em <mês>" da aba Repasses conta pela data.
 */
export const patchAoMarcarPago = (
  tx: { date: string; type: string; repasse_id?: string | null },
  todayIso: string,
): { status: "paid"; date?: string } => {
  const devolucao = Boolean(tx.repasse_id) && tx.type === "income";
  return tx.date > todayIso || (devolucao && tx.date !== todayIso) ? { status: "paid", date: todayIso } : { status: "paid" };
};
