// @vitest-environment node
import {
  installmentHint,
  pagarComDe,
  quandoDe,
  recurrenceHint,
  saldoDoFim,
  splitInstallments,
  splitInstallmentSuffix,
  statusGravado,
} from "@/modules/financas/lib/transacoes";

// Regras da tela de Transações: docs/superpowers/specs/2026-12-16-flow-financas-transacoes-design.md.

// O Intl põe um espaço que não quebra entre "R$" e o número; aqui compara com espaço comum.
const semNbsp = (text: string) => text.replace(/\u00a0/g, " ");

describe("splitInstallments", () => {
  it("divide os centavos como hoje: o que sobra vai para as primeiras", () => {
    expect(splitInstallments(10000, 3, "2026-12-16").map((p) => p.amountCents)).toEqual([3334, 3333, 3333]);
    expect(splitInstallments(120000, 10, "2026-12-16").every((p) => p.amountCents === 12000)).toBe(true);
  });

  it("cai no mesmo dia dos meses seguintes, no último dia quando o mês é menor", () => {
    expect(splitInstallments(10000, 3, "2027-01-31").map((p) => p.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(splitInstallments(10000, 2, "2028-01-30").map((p) => p.date)).toEqual(["2028-01-30", "2028-02-29"]);
  });

  it("vira o ano", () => {
    expect(splitInstallments(5000, 2, "2026-12-10").map((p) => p.date)).toEqual(["2026-12-10", "2027-01-10"]);
  });
});

describe("installmentHint", () => {
  it("valor de cada parcela e o mês da primeira e da última", () => {
    expect(semNbsp(installmentHint(120000, 10, "2026-12-16"))).toBe("10× de R$ 120,00 · a primeira em dez/2026, a última em set/2027");
  });

  it("diz 'cerca de' quando a divisão não é exata", () => {
    expect(semNbsp(installmentHint(10000, 3, "2026-12-16"))).toBe("3× de cerca de R$ 33,33 · a primeira em dez/2026, a última em fev/2027");
  });
});

describe("recurrenceHint", () => {
  it("fala da frequência escolhida", () => {
    expect(recurrenceHint("monthly", "2026-12-16")).toBe("Cria as próximas sozinho, todo dia 16, até você encerrar.");
    expect(recurrenceHint("weekly", "2026-12-16")).toBe("Cria as próximas sozinho, toda semana, até você encerrar.");
    expect(recurrenceHint("yearly", "2026-12-16")).toBe("Cria as próximas sozinho, todo ano em 16/12, até você encerrar.");
  });
});

describe("splitInstallmentSuffix", () => {
  it("separa o (i/N) que a parcela grava no fim da descrição", () => {
    expect(splitInstallmentSuffix("Notebook (3/10)")).toEqual({ name: "Notebook", suffix: "(3/10)" });
    expect(splitInstallmentSuffix("Mercado")).toEqual({ name: "Mercado", suffix: null });
    expect(splitInstallmentSuffix("Plano (2025) (1/2)")).toEqual({ name: "Plano (2025)", suffix: "(1/2)" });
  });
});

describe("saldoDoFim", () => {
  const today = new Date(2026, 11, 16);

  it("no mês atual e nos futuros, o previsto para o fim do mês", () => {
    expect(saldoDoFim({ monthEnd: new Date(2026, 11, 31), today, projected: 9215.1, bankBalance: 12480.35 }))
      .toEqual({ label: "Saldo previsto em 31/12", value: 9215.1, showToday: true });
    expect(saldoDoFim({ monthEnd: new Date(2027, 0, 31), today, projected: 8000, bankBalance: 12480.35 }))
      .toEqual({ label: "Saldo previsto em 31/01", value: 8000, showToday: true });
  });

  it("num mês passado, o saldo de hoje", () => {
    expect(saldoDoFim({ monthEnd: new Date(2026, 10, 30), today, projected: 1, bankBalance: 12480.35 }))
      .toEqual({ label: "Saldo atual", value: 12480.35, showToday: false });
  });
});

describe("formulário: Quando, Pagar com e a situação gravada", () => {
  it("Quando sai dos dois campos gravados; Parcelado só na despesa", () => {
    expect(quandoDe("expense", false, true)).toBe("installments");
    expect(quandoDe("expense", true, false)).toBe("repeat");
    expect(quandoDe("expense", false, false)).toBe("once");
    // Parcelado escolhido na despesa e depois trocado para receita: vira "Uma vez".
    expect(quandoDe("income", false, true)).toBe("once");
    expect(quandoDe("income", true, false)).toBe("repeat");
    expect(quandoDe("transfer", true, false)).toBe("once");
  });

  it("Pagar com é Cartão só na despesa com cartão escolhido", () => {
    expect(pagarComDe("expense", "c1")).toBe("card");
    expect(pagarComDe("expense", "none")).toBe("account");
    expect(pagarComDe("income", "c1")).toBe("account");
  });

  it("compra no cartão e data futura gravam pendente; o resto grava o escolhido", () => {
    const hoje = "2026-12-16";
    expect(statusGravado({ type: "expense", cardId: "c1", date: hoje, status: "paid", todayIso: hoje })).toBe("pending");
    expect(statusGravado({ type: "expense", cardId: null, date: "2026-12-17", status: "paid", todayIso: hoje })).toBe("pending");
    expect(statusGravado({ type: "income", cardId: null, date: "2026-12-20", status: "paid", todayIso: hoje })).toBe("pending");
    expect(statusGravado({ type: "expense", cardId: null, date: hoje, status: "paid", todayIso: hoje })).toBe("paid");
    expect(statusGravado({ type: "income", cardId: "c1", date: "2026-12-10", status: "paid", todayIso: hoje })).toBe("paid");
    expect(statusGravado({ type: "transfer", cardId: null, date: "2026-12-10", status: "pending", todayIso: hoje })).toBe("pending");
  });
});
