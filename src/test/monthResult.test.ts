import {
  computeMonthResult,
  groupByCategory,
  resultVariation,
  summarizeMonthExtras,
  type ResultTx,
} from "@/modules/financas/lib/monthResult";

// Resultado do mês (DRE pessoal): receitas e despesas pela data; compra no cartão pela data
// da compra; pagamento de fatura e dívidas ficam fora (dívida é só caixa). Hoje = 16/12/2026.
let seq = 0;
const tx = (over: Partial<ResultTx>): ResultTx => ({
  id: `t${(seq += 1)}`,
  type: "expense",
  amount: 0,
  status: "paid",
  card_id: null,
  date: "2026-12-10",
  ...over,
});
const opts = (ids: string[] = []) => ({ todayIso: "2026-12-16", debtPaymentTxIds: new Set(ids) });

const mes: ResultTx[] = [
  tx({ type: "income", amount: 5000, date: "2026-12-05" }),
  tx({ amount: 1000, date: "2026-12-10" }),
  tx({ amount: 200, card_id: "card", status: "pending", date: "2026-12-28" }),
  tx({ amount: 300, status: "pending", date: "2026-12-20" }),
  tx({ amount: 1840, is_invoice_payment: true, date: "2026-12-12" }),
  tx({ id: "divida", amount: 500, date: "2026-12-11", description: "Pagamento de dívida — Financiamento" }),
];

describe("computeMonthResult", () => {
  it("até hoje e previsto no mês, sem fatura e sem dívida", () => {
    expect(computeMonthResult(mes, opts(["divida"]))).toEqual({
      realized: { income: 5000, expense: 1000, result: 4000 },
      planned: { income: 5000, expense: 1500, result: 3500 },
    });
  });

  it("compra no cartão até hoje conta no realizado, mesmo com a fatura em aberto", () => {
    const r = computeMonthResult([...mes, tx({ amount: 80, card_id: "card", status: "pending", date: "2026-12-15" })], opts(["divida"]));
    expect(r.realized.expense).toBe(1080);
  });

  it("transferência não entra", () => {
    const r = computeMonthResult([tx({ type: "transfer", amount: 999 })], opts());
    expect(r.planned).toEqual({ income: 0, expense: 0, result: 0 });
  });
});

describe("resultVariation", () => {
  it("a fórmula de antes", () => {
    expect(resultVariation(110, 100)).toEqual({ improved: true, percent: 10 });
    expect(resultVariation(90, 100)).toEqual({ improved: false, percent: 10 });
    expect(resultVariation(0, 0)).toEqual({ improved: true, percent: 0 });
    expect(resultVariation(50, 0)).toEqual({ improved: true, percent: 100 });
  });
});

describe("groupByCategory", () => {
  const moradia = { id: "A", name: "Moradia" };
  const lazer = { id: "B", name: "Lazer" };
  const lista: ResultTx[] = [
    tx({ amount: 100, category_id: "A", categories: moradia }),
    tx({ amount: 50, status: "pending", category_id: "A", categories: [moradia] }),
    tx({ amount: 30, status: null, category_id: "B", categories: lazer }),
    tx({ amount: 1840, is_invoice_payment: true }),
    tx({ id: "divida2", amount: 500 }),
    tx({ amount: 20 }),
    tx({ type: "income", amount: 1000, category_id: "S", categories: { id: "S", name: "Salário" } }),
    tx({ type: "income", amount: 200, status: "pending", category_id: "R", categories: { id: "R", name: "Reembolsos" } }),
    tx({ type: "income", amount: 70, status: null }),
  ];
  const ids = new Set(["divida2"]);

  it("despesas pagas, sem fatura e sem dívida", () => {
    expect(groupByCategory(lista, { type: "expense", situation: "done", debtPaymentTxIds: ids })).toEqual([
      { key: "A", name: "Moradia", value: 100 },
      { key: "sem_categoria", name: "Sem categoria", value: 20 },
    ]);
  });

  it("despesas a pagar: tudo que não está pago", () => {
    expect(groupByCategory(lista, { type: "expense", situation: "pending", debtPaymentTxIds: ids })).toEqual([
      { key: "A", name: "Moradia", value: 50 },
      { key: "B", name: "Lazer", value: 30 },
    ]);
  });

  it("receitas: recebido = pago; a receber = pendente", () => {
    expect(groupByCategory(lista, { type: "income", situation: "done", debtPaymentTxIds: ids })).toEqual([{ key: "S", name: "Salário", value: 1000 }]);
    expect(groupByCategory(lista, { type: "income", situation: "pending", debtPaymentTxIds: ids })).toEqual([{ key: "R", name: "Reembolsos", value: 200 }]);
  });
});

describe("summarizeMonthExtras", () => {
  it("parceladas a pagar são as parcelas do mês não pagas; a agenda é à parte", () => {
    const txs = [
      tx({ amount: 100, status: "pending", is_installment: true }),
      tx({ amount: 150, status: null, is_installment: true }),
      tx({ amount: 60, status: "paid", is_installment: true }),
      tx({ amount: 40, is_recurring: true }),
      tx({ type: "income", amount: 3000, is_recurring: true }),
    ];
    const agenda = [
      { type: "receivable", amount: 400, is_paid: false },
      { type: "payable", amount: 90, is_paid: false },
      { type: "payable", amount: 60, is_paid: true },
      { type: "payable", amount: 10, is_paid: null },
    ];
    expect(summarizeMonthExtras(txs, agenda)).toEqual({
      installmentCount: 3,
      installmentToPay: 250,
      recurringCount: 2,
      agendaIncome: 400,
      agendaExpense: 100,
    });
  });
});
