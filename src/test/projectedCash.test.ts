import { computeProjectedCash, listProjectedCashEvents, type ProjectedCashInput } from "@/modules/financas/lib/projectedCash";

// Caixa projetado: saldo de hoje + o que ainda entra e sai até o fim do mês visto.
// Hoje fixo em 16/12/2026; o mês visto é dezembro, salvo quando o teste diz outro.
const today = () => new Date(2026, 11, 16);
const dezembro = () => new Date(2026, 11, 31);

const base = (over: Partial<ProjectedCashInput> = {}): ProjectedCashInput => ({
  totalBankBalance: 10000,
  cumulativePendingTxs: [],
  cards: [],
  cardTransactions: [],
  monthEnd: dezembro(),
  today: today(),
  debts: [],
  ...over,
});

const pendencias: ProjectedCashInput["cumulativePendingTxs"] = [
  { type: "income", amount: 1000, date: "2026-12-22", description: "Reembolso" },
  // Vencida no mês e ainda não paga: continua devida, entra na projeção.
  { type: "expense", amount: 300, date: "2026-12-05", description: "Luz" },
  { type: "transfer", amount: 200, investment_id: "i1", transfer_direction: "out", date: "2026-12-18" },
  // Transferência entre contas: neutra no caixa.
  { type: "transfer", amount: 999, investment_id: null, transfer_direction: "out", date: "2026-12-18" },
];

const nubank = { id: "c1", name: "Nubank", closing_day: 14, due_day: 21 };
const comprasNubank: ProjectedCashInput["cardTransactions"] = [
  { card_id: "c1", amount: 1000, date: "2026-11-20", status: "pending" },
  { card_id: "c1", amount: 840, date: "2026-12-13", status: "pending" },
  { card_id: "c1", amount: 50, date: "2026-12-01", status: "paid" },
];

const financiamento = {
  name: "Financiamento",
  status: "active",
  direction: "i_owe",
  due_date: "2026-12-20",
  total_with_interest: 1500,
  original_amount: 1500,
  amount_paid: 0,
  has_installments: true,
  installment_amount: 500,
};

describe("computeProjectedCash (comportamento de hoje)", () => {
  it("mês passado: só o saldo atual", () => {
    const r = computeProjectedCash(base({ cumulativePendingTxs: pendencias, monthEnd: new Date(2026, 10, 30) }));
    expect(r.projected).toBe(10000);
    expect(r.delta).toBe(0);
  });

  it("sem saídas, os totais são zero sem sinal (senão a tela mostra \"-R$ 0,00\")", () => {
    const r = computeProjectedCash(base());
    for (const v of [r.cardInvoiceTotal, r.pendingExpense, r.debtOutflow, r.investmentOutflow]) expect(Object.is(v, 0)).toBe(true);
  });

  it("pendências fora do cartão, aporte e transferência neutra", () => {
    const r = computeProjectedCash(base({ cumulativePendingTxs: pendencias }));
    expect(r.projected).toBe(10500);
    expect(r.pendingIncome).toBe(1000);
    expect(r.pendingExpense).toBe(300);
    expect(r.investmentOutflow).toBe(200);
    expect(r.delta).toBe(500);
  });

  it("fatura que vence no mês: compras não pagas do ciclo 14/11–13/12", () => {
    const r = computeProjectedCash(base({ cards: [nubank], cardTransactions: comprasNubank }));
    expect(r.cardInvoiceTotal).toBe(1840);
    expect(r.projected).toBe(8160);
  });

  it("dívida parcelada: uma parcela em dezembro, três até fevereiro", () => {
    expect(computeProjectedCash(base({ debts: [financiamento] })).debtOutflow).toBe(500);
    expect(computeProjectedCash(base({ debts: [financiamento], monthEnd: new Date(2027, 1, 28) })).debtOutflow).toBe(1500);
  });

  it("dívida a receber entra no caixa", () => {
    const r = computeProjectedCash(base({ debts: [{ ...financiamento, direction: "they_owe" }] }));
    expect(r.debtInflow).toBe(500);
    expect(r.projected).toBe(10500);
  });
});

describe("listProjectedCashEvents (o que vai entrar e sair, com data e nome)", () => {
  const tudo = (over: Partial<ProjectedCashInput> = {}) =>
    base({ cumulativePendingTxs: pendencias, cards: [nubank], cardTransactions: comprasNubank, debts: [financiamento], ...over });

  it("saldo + eventos = caixa projetado", () => {
    for (const monthEnd of [dezembro(), new Date(2027, 0, 31), new Date(2027, 1, 28)]) {
      const soma = listProjectedCashEvents(tudo({ monthEnd })).reduce((s, e) => s + e.amount, 0);
      expect(10000 + soma).toBe(computeProjectedCash(tudo({ monthEnd })).projected);
    }
  });

  it("a fatura vira um evento no vencimento, com o nome do cartão", () => {
    expect(listProjectedCashEvents(tudo())).toContainEqual({ date: "2026-12-21", amount: -1840, kind: "invoice", label: "Fatura Nubank" });
  });

  it("dívida parcelada: um evento por parcela, com o nome da dívida", () => {
    const dividas = listProjectedCashEvents(tudo({ monthEnd: new Date(2027, 1, 28) })).filter((e) => e.kind === "debt");
    expect(dividas).toEqual([
      { date: "2026-12-20", amount: -500, kind: "debt", label: "Financiamento" },
      { date: "2027-01-20", amount: -500, kind: "debt", label: "Financiamento" },
      { date: "2027-02-20", amount: -500, kind: "debt", label: "Financiamento" },
    ]);
  });

  it("pendência vencida mantém a data; aporte sem descrição ganha nome", () => {
    const eventos = listProjectedCashEvents(tudo());
    expect(eventos).toContainEqual({ date: "2026-12-05", amount: -300, kind: "expense", label: "Luz" });
    expect(eventos).toContainEqual({ date: "2026-12-18", amount: -200, kind: "investment", label: "Aporte" });
    expect(eventos).toContainEqual({ date: "2026-12-22", amount: 1000, kind: "income", label: "Reembolso" });
  });

  it("dívida a receber é positiva", () => {
    const [d] = listProjectedCashEvents(base({ debts: [{ ...financiamento, direction: "they_owe" }] }));
    expect(d).toEqual({ date: "2026-12-20", amount: 500, kind: "debt", label: "Financiamento" });
  });

  it("mês passado não tem eventos", () => {
    expect(listProjectedCashEvents(tudo({ monthEnd: new Date(2026, 10, 30) }))).toEqual([]);
  });

  it("nenhum evento de valor zero", () => {
    const eventos = listProjectedCashEvents(
      tudo({ cumulativePendingTxs: [...pendencias, { type: "income", amount: 0, date: "2026-12-23" }], cards: [nubank, { id: "c2", name: "XP", closing_day: 5, due_day: 26 }] }),
    );
    expect(eventos.every((e) => e.amount !== 0)).toBe(true);
  });

  it("não muda a data de hoje recebida", () => {
    const hoje = new Date(2026, 11, 16, 15, 30);
    listProjectedCashEvents(base({ today: hoje }));
    computeProjectedCash(base({ today: hoje }));
    expect(hoje.getHours()).toBe(15);
  });
});
