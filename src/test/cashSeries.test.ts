import { buildCashSeries, type PaidMovement } from "@/modules/financas/lib/cashSeries";
import { computeProjectedCash, listProjectedCashEvents, type ProjectedCashInput } from "@/modules/financas/lib/projectedCash";

// Saldo do caixa dia a dia: linha cheia até hoje (o que aconteceu), tracejada de hoje
// ao fim do mês (o previsto). Hoje fixo em 16/12/2026, saldo de 10.000.
const hoje = () => new Date(2026, 11, 16);

const entrada = (monthEnd: Date, today = hoje()): ProjectedCashInput => ({
  totalBankBalance: 10000,
  cumulativePendingTxs: [
    { type: "income", amount: 1000, date: "2026-12-22", description: "Reembolso" },
    { type: "expense", amount: 300, date: "2026-12-05", description: "Luz" },
    { type: "transfer", amount: 200, investment_id: "i1", transfer_direction: "out", date: "2026-12-18" },
  ],
  cards: [{ id: "c1", name: "Nubank", closing_day: 14, due_day: 21 }],
  cardTransactions: [{ card_id: "c1", amount: 1840, date: "2026-12-01", status: "pending" }],
  monthEnd,
  today,
  debts: [
    {
      name: "Financiamento",
      status: "active",
      direction: "i_owe",
      due_date: "2026-12-20",
      total_with_interest: 1500,
      original_amount: 1500,
      amount_paid: 0,
      has_installments: true,
      installment_amount: 500,
    },
  ],
});

const serie = (monthStart: Date, monthEnd: Date, paidMovements: PaidMovement[] = [], today = hoje()) =>
  buildCashSeries({
    monthStart,
    monthEnd,
    today,
    totalBankBalance: 10000,
    paidMovements,
    projectedEvents: listProjectedCashEvents(entrada(monthEnd, today)),
  });

const dia = (s: ReturnType<typeof serie>, d: number) => s[d - 1];
const dezembro = () => serie(new Date(2026, 11, 1), new Date(2026, 11, 31));

describe("buildCashSeries", () => {
  it("mês atual: a linha cheia termina no saldo de hoje e a tracejada no previsto", () => {
    const s = dezembro();
    expect(s).toHaveLength(31);
    expect(dia(s, 16).realized).toBe(10000);
    for (let d = 17; d <= 31; d++) expect(dia(s, d).realized).toBeNull();
    for (let d = 1; d <= 15; d++) expect(dia(s, d).projected).toBeNull();
    expect(dia(s, 31).projected).toBe(computeProjectedCash(entrada(new Date(2026, 11, 31))).projected);
    expect(dia(s, 16).date).toBe("2026-12-16");
  });

  it("o que venceu antes de hoje e não foi pago entra no ponto de hoje", () => {
    const s = dezembro();
    expect(dia(s, 16).items).toContainEqual({ label: "Luz", amount: -300, projected: true });
    expect(dia(s, 16).projected).toBe(9700);
    expect(dia(s, 5).items).toEqual([]);
  });

  it("um pagamento move a linha cheia no dia dele", () => {
    const s = serie(new Date(2026, 11, 1), new Date(2026, 11, 31), [{ date: "2026-12-10", amount: -50, label: "Mercado" }]);
    expect(dia(s, 9).realized).toBe(10050);
    expect(dia(s, 10).realized).toBe(10000);
    expect(dia(s, 10).items).toEqual([{ label: "Mercado", amount: -50, projected: false }]);
  });

  it("conta paga adiantada conta como paga hoje, sem mexer no previsto", () => {
    const aluguel: PaidMovement = { date: "2026-12-20", amount: -700, label: "Aluguel" };
    const s = serie(new Date(2026, 11, 1), new Date(2026, 11, 31), [aluguel]);
    expect(dia(s, 15).realized).toBe(10700);
    expect(dia(s, 16).realized).toBe(10000);
    expect(dia(s, 16).items).toContainEqual({ label: "Aluguel", amount: -700, projected: false });
    expect(dia(s, 20).items.some((i) => i.label === "Aluguel")).toBe(false);
    expect(s.map((x) => x.projected)).toEqual(dezembro().map((x) => x.projected));
  });

  it("mês passado: só a linha cheia, terminando no saldo do fim do mês", () => {
    const s = serie(new Date(2026, 10, 1), new Date(2026, 10, 30), [
      { date: "2026-11-28", amount: -100, label: "Farmácia" },
      { date: "2026-12-03", amount: 2000, label: "Salário" },
    ]);
    expect(s).toHaveLength(30);
    expect(s.every((x) => x.projected === null)).toBe(true);
    expect(dia(s, 30).realized).toBe(8000);
    expect(dia(s, 27).realized).toBe(8100);
    expect(dia(s, 28).items).toEqual([{ label: "Farmácia", amount: -100, projected: false }]);
  });

  it("mês futuro: só tracejada; o dia 1 já soma os meses do meio e o fim bate com o previsto", () => {
    const fev = new Date(2027, 1, 28);
    const s = serie(new Date(2027, 1, 1), fev);
    expect(s).toHaveLength(28);
    expect(s.every((x) => x.realized === null)).toBe(true);
    const ateDia1 = listProjectedCashEvents(entrada(fev))
      .filter((e) => e.date <= "2027-02-01")
      .reduce((sum, e) => sum + e.amount, 10000);
    expect(dia(s, 1).projected).toBe(ateDia1);
    expect(dia(s, 28).projected).toBe(computeProjectedCash(entrada(fev)).projected);
  });

  it("hoje no último dia do mês: o dia 31 tem o saldo e o previsto", () => {
    const hoje31 = new Date(2026, 11, 31);
    const s = serie(new Date(2026, 11, 1), new Date(2026, 11, 31), [], hoje31);
    expect(dia(s, 31).realized).toBe(10000);
    expect(dia(s, 31).projected).toBe(computeProjectedCash(entrada(new Date(2026, 11, 31), new Date(2026, 11, 31))).projected);
  });

  it("hoje no dia 1: o dia 1 tem o saldo e o previsto do dia", () => {
    const s = serie(new Date(2026, 11, 1), new Date(2026, 11, 31), [], new Date(2026, 11, 1));
    expect(dia(s, 1).realized).toBe(10000);
    expect(dia(s, 1).projected).not.toBeNull();
    expect(dia(s, 31).projected).toBe(computeProjectedCash(entrada(new Date(2026, 11, 31), new Date(2026, 11, 1))).projected);
  });

  it("sem movimentos: linha reta no saldo", () => {
    const s = buildCashSeries({
      monthStart: new Date(2026, 11, 1),
      monthEnd: new Date(2026, 11, 31),
      today: hoje(),
      totalBankBalance: 0,
      paidMovements: [],
      projectedEvents: [],
    });
    expect(s.every((x) => (x.realized ?? x.projected) === 0 && x.items.length === 0)).toBe(true);
  });
});
