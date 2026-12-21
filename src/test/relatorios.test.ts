import { describe, expect, it } from "vitest";

import { intervaloDoPeriodo, montarRelatorio } from "@/modules/financas/lib/relatorios";

import { HOJE, dados, lancamento } from "./relatoriosFixture";

describe("período", () => {
  it("12 meses, o ano e o ano anterior", () => {
    expect(intervaloDoPeriodo("12meses", HOJE)).toEqual({ inicio: "2026-01-01", fim: "2026-12-21" });
    expect(intervaloDoPeriodo("ano", HOJE)).toEqual({ inicio: "2026-01-01", fim: "2026-12-21" });
    expect(intervaloDoPeriodo("anoAnterior", HOJE)).toEqual({ inicio: "2025-01-01", fim: "2025-12-31" });
    expect(intervaloDoPeriodo("12meses", "2027-03-15")).toEqual({ inicio: "2026-04-01", fim: "2027-03-15" });
  });
});

describe("os 12 meses do mockup", () => {
  const r = montarRelatorio(dados(), "12meses", HOJE);

  it("mês a mês", () => {
    expect(r.vazio).toBe(false);
    expect(r.meses.map((m) => m.saiu)).toEqual([5480, 5210, 6350, 5120, 5890, 6420, 5310, 6880, 5630, 5470, 6020, 4223.35]);
    expect(r.meses.map((m) => m.entrou)).toEqual([6500, 6500, 7700, 6500, 6500, 8200, 6500, 6500, 7300, 6500, 6500, 7700]);
    expect(r.meses.map((m) => m.guardou)).toEqual([16, 20, 18, 21, 9, 22, 18, -6, 23, 16, 7, 45]);
    expect(r.meses[0]).toMatchObject({ mes: "2026-01", rotulo: "jan", atual: false, sobrou: 1020 });
    expect(r.meses.at(-1)).toMatchObject({ rotulo: "dez", atual: true, entrou: 7700, sobrou: 3476.65 });
  });

  it("resumo, melhor e pior mês", () => {
    expect(r.resumo).toMatchObject({ entrou: 82900, saiu: 68003.35, sobrou: 14896.65, mediaEntrou: 6908.33, mediaSaiu: 5666.95, guardou: 18 });
    expect([r.resumo.melhor!.rotulo, r.resumo.pior!.rotulo]).toEqual(["jun", "ago"]);
  });

  it("o que mudou", () => {
    expect(r.mudou).toMatchObject({ suficiente: true, recentes: ["set", "out", "nov"], anteriores: 8 });
    expect(r.mudou.subiram.map((m) => m.nome)).toEqual(["Restaurantes", "Mercado", "Transporte"]);
    expect(r.mudou.subiram[0]).toMatchObject({ id: "restaurantes", antes: 455, agora: 628 });
    expect(r.mudou.subiram[0].variacao).toBeCloseTo(0.38, 2);
    expect(r.mudou.cairam.map((m) => m.nome)).toEqual(["Diversos", "Roupas", "Lazer"]);
    expect(r.mudou.cairam[1]).toMatchObject({ antes: 420, agora: 230 });
  });

  it("para onde foi o dinheiro", () => {
    expect(r.paraOnde.total).toBe(68003.35);
    expect(r.paraOnde.itens.map((i) => i.nome)).toEqual(["Moradia", "Diversos", "Mercado", "Restaurantes", "Roupas", "Lazer", "Transporte"]);
    expect(r.paraOnde.itens[0]).toMatchObject({ valor: 21600 });
    expect(r.paraOnde.itens[0].parte).toBeCloseTo(21600 / 68003.35, 4);
    expect(r.paraOnde.outras).toBeNull();
  });
});

describe("o que fica fora", () => {
  it("fatura, dívida, repasse, pendente sem cartão, cartão depois de hoje e transferência", () => {
    const d = dados();
    d.lancamentos.push(
      lancamento({ id: "fatura", amount: 2341.8, date: "2026-12-10", is_invoice_payment: true, description: "Pagamento Fatura — Nubank" }),
      lancamento({ id: "divida", amount: 512.3, date: "2026-12-05" }),
      lancamento({ amount: 120, date: "2026-12-11", repasse_id: "r1", category_id: "restaurantes", category_name: "Restaurantes" }),
      lancamento({ amount: 214.37, date: "2026-12-10", status: "pending" }),
      lancamento({ amount: 50, date: "2026-12-28", status: "pending", card_id: "nubank", category_id: "restaurantes", category_name: "Restaurantes" }),
      lancamento({ type: "transfer", amount: 1000, date: "2026-12-15" }),
    );
    d.pagamentosDeDivida = ["divida"];
    expect(montarRelatorio(d, "12meses", HOJE).resumo.saiu).toBe(68003.35);
  });

  it("compra no cartão até hoje conta, mesmo pendente", () => {
    const d = dados();
    d.lancamentos.push(lancamento({ amount: 100, date: "2026-12-20", status: "pending", card_id: "nubank", category_id: "restaurantes", category_name: "Restaurantes" }));
    expect(montarRelatorio(d, "12meses", HOJE).resumo.saiu).toBe(68103.35);
  });
});

describe("histórico e períodos", () => {
  it("histórico desde abril: os meses antes não entram em nada", () => {
    const d = dados();
    d.lancamentos = d.lancamentos.filter((l) => l.date >= "2026-04-01");
    const r = montarRelatorio(d, "12meses", HOJE);
    expect(r.meses.map((m) => m.rotulo)).toEqual(["abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]);
    expect(r.resumo.mediaEntrou).toBe(Math.round(((r.resumo.entrou * 100) / 9)) / 100);
    expect(r.mudou.anteriores).toBe(5);
  });

  it("parcela de cartão com data antiga não puxa o começo do período", () => {
    const d = dados();
    d.lancamentos = d.lancamentos.filter((l) => l.date >= "2026-04-01");
    d.lancamentos.push(
      lancamento({ amount: 300, date: "2026-02-10", status: "pending", card_id: "nubank", description: "Celular (1/10)", installment_group_id: "cel", installment_total: 10 }),
      lancamento({ amount: 300, date: "2026-03-10", status: "pending", card_id: "nubank", description: "Celular (2/10)", installment_group_id: "cel", installment_total: 10 }),
    );
    const r = montarRelatorio(d, "12meses", HOJE);
    expect(r.meses[0].rotulo).toBe("abr");
    expect(r.resumo.pior!.rotulo).not.toBe("fev");
  });

  it("ano anterior sem nada: vazio", () => {
    const r = montarRelatorio(dados(), "anoAnterior", HOJE);
    expect(r.vazio).toBe(true);
    expect(r.meses).toEqual([]);
    expect(r.resumo.melhor).toBeNull();
  });

  it("12 meses que cruzam dois anos: o rótulo diz o ano", () => {
    const r = montarRelatorio(dados(), "12meses", "2027-03-15");
    expect(r.meses).toHaveLength(12);
    expect(r.meses[0].rotulo).toBe("abr/26");
    expect(r.meses.at(-1)).toMatchObject({ rotulo: "mar/27", atual: true, entrou: 0 });
  });

  it("menos de 4 meses fechados: não compara", () => {
    const d = dados();
    d.lancamentos = d.lancamentos.filter((l) => l.date >= "2026-10-01");
    expect(montarRelatorio(d, "12meses", HOJE).mudou.suficiente).toBe(false);
  });

  it("menos de 2 meses fechados: sem melhor e pior", () => {
    const d = dados();
    d.lancamentos = d.lancamentos.filter((l) => l.date >= "2026-11-01");
    const r = montarRelatorio(d, "12meses", HOJE);
    expect(r.resumo.melhor).toBeNull();
    expect(r.resumo.pior).toBeNull();
  });
});

describe("maiores gastos", () => {
  it("parcelas viram uma compra; o que se repete fica fora", () => {
    const parcelas = Array.from({ length: 10 }, (_, k) =>
      lancamento({
        amount: 600,
        date: `2026-${String(k + 3).padStart(2, "0")}-22`,
        status: "pending",
        card_id: "nubank",
        description: `Notebook (${k + 1}/10)`,
        category_id: "tecnologia",
        category_name: "Tecnologia",
        installment_group_id: "nb",
        installment_total: 10,
      }),
    );
    const lista = [
      ...parcelas,
      lancamento({ amount: 2340, date: "2026-06-18", description: "Passagens para Salvador", category_id: "viagens", category_name: "Viagens" }),
      lancamento({ amount: 1890, date: "2026-08-03", description: "Conserto do carro", category_id: "transporte", category_name: "Transporte" }),
      lancamento({ amount: 1800, date: "2026-08-10", description: "Aluguel", is_recurring: true }),
      lancamento({ amount: 1800, date: "2026-09-10", description: "Aluguel", recurrence_parent_id: "x" }),
      lancamento({ type: "income", amount: 6500, date: "2026-08-05", description: "Salário" }),
      // O histórico começa em março (a primeira entrada): as parcelas de março em diante contam.
      lancamento({ type: "income", amount: 6500, date: "2026-03-05", description: "Salário" }),
    ];
    const r = montarRelatorio({ lancamentos: lista, pagamentosDeDivida: [] }, "12meses", HOJE);
    expect(r.maiores.map((g) => g.descricao)).toEqual(["Notebook", "Passagens para Salvador", "Conserto do carro"]);
    expect(r.maiores[0]).toMatchObject({ valor: 5400, parcelas: 10, data: "2026-03-22", categoria: "Tecnologia" });
    expect(r.maiores[1]).toMatchObject({ parcelas: null, data: "2026-06-18" });
  });

  it("no máximo 20", () => {
    const lista = Array.from({ length: 30 }, (_, k) => lancamento({ amount: 100 + k, date: "2026-11-10", description: `Compra ${k}` }));
    expect(montarRelatorio({ lancamentos: lista, pagamentosDeDivida: [] }, "12meses", HOJE).maiores).toHaveLength(20);
  });
});

describe("para onde foi com muitas categorias", () => {
  it("as 7 maiores, 'Outras' com o resto e 'Sem categoria' como uma", () => {
    const lista = [
      ...Array.from({ length: 9 }, (_, k) => lancamento({ amount: 1000 - k * 100, date: "2026-11-10", category_id: `c${k}`, category_name: `Cat ${k}` })),
      lancamento({ amount: 950, date: "2026-11-11" }),
    ];
    const r = montarRelatorio({ lancamentos: lista, pagamentosDeDivida: [] }, "12meses", HOJE);
    expect(r.paraOnde.itens.map((i) => i.nome)).toEqual(["Cat 0", "Sem categoria", "Cat 1", "Cat 2", "Cat 3", "Cat 4", "Cat 5"]);
    expect(r.paraOnde.outras).toMatchObject({ quantidade: 3, valor: 300 + 200 + 400 });
  });
});
