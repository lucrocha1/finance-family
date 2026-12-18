import {
  acharPagamento,
  cicloDaData,
  cicloQueFechaEm,
  descricaoPagamento,
  diasEntre,
  faturaInicial,
  montarFaturas,
  nomeFatura,
} from "@/modules/financas/lib/faturas";

// Faturas pelo dia do fechamento: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md.

describe("ciclo", () => {
  it("vai do fechamento anterior até a véspera do fechamento; vence no mesmo mês quando vence depois de fechar", () =>
    expect(cicloQueFechaEm(12, 20, 2026, 11)).toEqual({ fechamento: "2026-12-12", inicio: "2026-11-12", fim: "2026-12-11", vencimento: "2026-12-20" }));

  it("vence no mês seguinte quando o dia de vencimento é menor que o de fechamento", () =>
    expect(cicloQueFechaEm(28, 5, 2026, 11)).toEqual({ fechamento: "2026-12-28", inicio: "2026-11-28", fim: "2026-12-27", vencimento: "2027-01-05" }));

  it("dia 31 fecha no último dia de fevereiro, sem buraco entre ciclos", () => {
    expect(cicloQueFechaEm(31, 10, 2027, 1)).toEqual({ fechamento: "2027-02-28", inicio: "2027-01-31", fim: "2027-02-27", vencimento: "2027-03-10" });
    expect(cicloQueFechaEm(31, 10, 2027, 2).inicio).toBe("2027-02-28");
  });

  it("compra no dia do fechamento já é da fatura seguinte", () => {
    expect(cicloDaData(12, 20, "2026-12-12").fechamento).toBe("2027-01-12");
    expect(cicloDaData(12, 20, "2026-12-11").fechamento).toBe("2026-12-12");
  });

  it("em fevereiro, dia 31 vira o último dia: a compra de 28/02 já é da fatura de março", () => {
    expect(cicloDaData(31, 10, "2027-02-27").fechamento).toBe("2027-02-28");
    expect(cicloDaData(31, 10, "2027-02-28").fechamento).toBe("2027-03-31");
  });
});

describe("montarFaturas", () => {
  const c = (id: string, date: string, amount: number, status = "pending") => ({ id, date, amount, status });
  const hoje = "2026-12-18";

  it("situação: paga, a pagar, aberta e próxima; a aberta aparece mesmo vazia", () => {
    const f = montarFaturas(12, 20, [c("a", "2026-11-01", 100, "paid"), c("b", "2026-12-05", 2340.18), c("p", "2027-01-20", 200)], hoje);
    expect(f.map((x) => [x.fechamento, x.situacao, x.total])).toEqual([
      ["2026-11-12", "paga", 100],
      ["2026-12-12", "a_pagar", 2340.18],
      ["2027-01-12", "aberta", 0],
      ["2027-02-12", "proxima", 200],
    ]);
    expect(f[1].idsPendentes).toEqual(["b"]);
    expect(f[1].pendente).toBe(2340.18);
    expect(f[1].compras).toBe(1);
  });

  it("depois do vencimento a fechada não paga é vencida; vence no mês seguinte conta até o dia 5", () => {
    expect(montarFaturas(28, 5, [c("x", "2026-12-10", 50)], "2027-01-05")[0].situacao).toBe("a_pagar");
    expect(montarFaturas(28, 5, [c("x", "2026-12-10", 50)], "2027-01-06")[0].situacao).toBe("vencida");
  });

  it("fechada não paga aparece de qualquer data; paga só dos últimos 12 meses", () => {
    const f = montarFaturas(12, 20, [c("velha", "2024-03-01", 10), c("pagaVelha", "2025-06-01", 10, "paid"), c("pagaNova", "2026-01-01", 10, "paid")], hoje);
    expect(f.map((x) => x.fechamento)).toEqual(["2024-03-12", "2026-01-12", "2027-01-12"]);
  });

  it("abre na fechada não paga mais antiga; sem nenhuma, na aberta", () => {
    const f = montarFaturas(12, 20, [c("v", "2026-10-20", 30), c("b", "2026-12-05", 40)], hoje);
    expect(faturaInicial(f)?.fechamento).toBe("2026-11-12");
    expect(faturaInicial(montarFaturas(12, 20, [], hoje))?.situacao).toBe("aberta");
  });
});

it("nome pelo dia do fechamento", () => {
  expect(nomeFatura({ fechamento: "2026-12-12", situacao: "a_pagar" })).toBe("Fechou 12/12");
  expect(nomeFatura({ fechamento: "2027-01-12", situacao: "aberta" })).toBe("Fecha 12/01");
});

it("dias entre datas", () => {
  expect(diasEntre("2026-12-18", "2026-12-20")).toBe(2);
  expect(diasEntre("2026-12-18", "2026-12-12")).toBe(-6);
});

it("a descrição do pagamento continua a de antes (o desfazer procura por ela)", () =>
  expect(descricaoPagamento("Nubank", "2026-12-12")).toBe("Pagamento Fatura — Nubank (Dezembro de 2026)"));

it("acha o pagamento da fatura pela descrição", () => {
  const p = [
    { id: "1", description: "Pagamento Fatura — Nubank (Novembro de 2026)", date: "2026-11-19" },
    { id: "2", description: "Pagamento Fatura — Nubank (Dezembro de 2026)", date: "2026-12-19" },
  ];
  expect(acharPagamento(p, "Nubank", "2026-12-12")?.id).toBe("2");
  expect(acharPagamento(p, "Itaú", "2026-12-12")).toBeNull();
});
