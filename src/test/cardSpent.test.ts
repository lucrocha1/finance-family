import { computeSpentByCard, resumoDosLimites, type CardCommitment, type CardSpentInput } from "@/modules/financas/lib/cardSpent";

// Limite usado = tudo o que não foi pago (decisão do Lucas, 18/12/2026):
// docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md, seção "Limite usado".

const nubank: CardSpentInput = { id: "n", credit_limit: 8000, closing_day: 12, due_day: 20 };
const pend = (date: string, amount: number, extra: Partial<CardCommitment> = {}): CardCommitment => ({
  card_id: "n",
  amount,
  status: "pending",
  date,
  is_recurring: false,
  recurrence_parent_id: null,
  is_installment: false,
  ...extra,
});
const run = (commitments: CardCommitment[], today = new Date(2026, 11, 18), card = nubank) =>
  computeSpentByCard([card], commitments, today).get(card.id)!;

it("fatura fechada não vencida conta no limite", () => {
  const r = run([pend("2026-12-05", 2340.18), pend("2026-12-15", 418.9), pend("2027-01-20", 200, { is_installment: true })]);
  expect(r.spent).toBeCloseTo(2959.08);
  expect(r.closedPending).toBeCloseTo(2340.18);
  expect(r.openPending).toBeCloseTo(418.9);
  expect(r.futureCycles).toBe(200);
  expect(r.futureCount).toBe(1);
  expect(r.available).toBeCloseTo(5040.92);
  expect(r.unpaidInvoices).toEqual([{ fechamento: "2026-12-12", vencimento: "2026-12-20", pendente: 2340.18, situacao: "a_pagar" }]);
});

it("fatura vencida também conta, como no banco", () => {
  const r = run([pend("2026-12-05", 2340.18)], new Date(2026, 11, 21));
  expect(r.spent).toBeCloseTo(2340.18);
  expect(r.unpaidInvoices[0].situacao).toBe("vencida");
});

it("assinatura e compra avulsa de ciclos futuros não contam; compra paga não conta", () => {
  const r = run([
    pend("2027-01-15", 39.9, { is_recurring: true }),
    pend("2027-02-15", 39.9, { recurrence_parent_id: "pai" }),
    pend("2027-03-01", 500),
    pend("2026-12-15", 100, { status: "paid" }),
  ]);
  expect(r.spent).toBe(0);
  expect(r.futureCycles).toBe(0);
});

it("duas faturas não pagas aparecem em ordem, a antiga vencida", () => {
  const r = run([pend("2026-12-05", 40), pend("2026-10-20", 30)]);
  expect(r.spent).toBe(70);
  expect(r.closedPending).toBe(70);
  expect(r.unpaidInvoices).toEqual([
    { fechamento: "2026-11-12", vencimento: "2026-11-20", pendente: 30, situacao: "vencida" },
    { fechamento: "2026-12-12", vencimento: "2026-12-20", pendente: 40, situacao: "a_pagar" },
  ]);
});

it("acima do limite: disponível zero e 100%", () => {
  const r = run([pend("2026-12-15", 1200)], new Date(2026, 11, 18), { ...nubank, credit_limit: 1000 });
  expect(r.available).toBe(0);
  expect(r.ratio).toBe(100);
});

it("cartão sem dia de fechamento: tudo pendente conta como aberta", () => {
  const r = run([pend("2025-01-01", 10), pend("2026-12-15", 20)], new Date(2026, 11, 18), { ...nubank, closing_day: 0, due_day: 0 });
  expect(r.spent).toBe(30);
  expect(r.openPending).toBe(30);
  expect(r.unpaidInvoices).toEqual([]);
});

it("resumo: o disponível soma o que sobra em cada cartão; o estouro de um não come o limite do outro", () => {
  const hoje = new Date(2026, 11, 18);
  const itau: CardSpentInput = { id: "i", credit_limit: 5000, closing_day: 12, due_day: 20 };
  const limites = computeSpentByCard(
    [{ ...nubank, credit_limit: 1000 }, itau],
    [pend("2026-12-15", 1200), { ...pend("2026-12-15", 500), card_id: "i" }],
    hoje,
  );
  const resumo = resumoDosLimites([...limites.values()], "2026-12-18");
  expect(resumo.limiteTotal).toBe(6000);
  expect(resumo.usado).toBe(1700);
  expect(resumo.disponivel).toBe(4500);
});

it("resumo: faturas a pagar, vencidas e dias até o próximo vencimento", () => {
  const limites = computeSpentByCard(
    [nubank],
    [pend("2026-10-20", 100), pend("2026-12-05", 300), pend("2026-12-15", 50)],
    new Date(2026, 11, 18),
  );
  const resumo = resumoDosLimites([...limites.values()], "2026-12-18");
  expect(resumo.aPagar).toBe(400);
  expect(resumo.vencidas).toBe(1);
  expect(resumo.proximoVencimentoEmDias).toBe(2);
});
