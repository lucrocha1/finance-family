import { describe, expect, it } from "vitest";

import { mesDe } from "@/modules/financas/lib/agenda";
import { historico, janelaDasDespesas, limiteNoMes, mediaDe3Meses, montarOrcamento } from "@/modules/financas/lib/orcamento";

import { HOJE, dados, despesa } from "./orcamentoFixture";

const dez = mesDe(HOJE);
const nov = mesDe("2026-11-01");
const set = mesDe("2026-09-01");
const jan = mesDe("2027-01-01");

describe("o mês do mockup", () => {
  const o = montarOrcamento(dados(), dez, HOJE);

  it("resumo", () => {
    expect(o.resumo).toEqual({
      orcado: 5300,
      gasto: 4223.35,
      previsto: 236.27,
      sobra: 840.38,
      porDia: 76.4,
      pctGasto: 79.7,
      estouradas: 1,
      previstos: 2,
      nLimites: 6,
      nGrupos: 1,
      fim: "2026-12-31",
    });
  });

  it("itens: o que precisa de atenção primeiro", () => {
    expect(o.itens.map((i) => [i.nome, i.situacao])).toEqual([
      ["Transporte", "estourou"],
      ["Moradia", "atencao"],
      ["Contas da casa", "atencao"],
      ["Assinaturas", "atencao"],
      ["Lazer & Cuidados", "ok"],
      ["Mercado", "ok"],
      ["Restaurantes", "ok"],
    ]);
    expect(o.itens.find((i) => i.nome === "Contas da casa")).toMatchObject({ gasto: 119.9, previsto: 214.37, sobra: 65.73, porDia: 5.98 });
    expect(o.itens.find((i) => i.nome === "Assinaturas")).toMatchObject({ gasto: 58.1, previsto: 21.9, sobra: 20, porDia: 1.82, pct: 0.8 });
    expect(o.itens.find((i) => i.tipo === "grupo")).toMatchObject({ gasto: 742.3, previsto: 0, sobra: 257.7, porDia: 23.43, limite: 1000 });
    expect(o.itens.find((i) => i.tipo === "grupo")!.membros).toEqual([
      { id: "lazer", nome: "Lazer", total: 410 },
      { id: "roupas", nome: "Roupas", total: 239.9 },
      { id: "cuidados", nome: "Cuidados pessoais", total: 92.4 },
    ]);
    expect(o.itens.find((i) => i.nome === "Moradia")).toMatchObject({ sobra: 0, porDia: null });
    expect(o.itens.find((i) => i.nome === "Transporte")).toMatchObject({ sobra: -28.2, porDia: null });
    expect(o.itens.find((i) => i.nome === "Mercado")).toMatchObject({ gasto: 862.35, porDia: 30.7 });
    expect(o.itens.find((i) => i.nome === "Restaurantes")).toMatchObject({ gasto: 312.5, porDia: 17.05 });
  });

  it("Lazer conta só no grupo", () => {
    expect(o.itens.some((i) => i.nome === "Lazer")).toBe(false);
    expect(o.semLimite.some((s) => s.nome === "Lazer")).toBe(false);
  });

  it("sem limite, sem categoria e as sem gasto", () => {
    expect(o.semLimite.map((s) => [s.nome, s.total])).toEqual([
      ["Presentes", 150],
      ["Farmácia", 86.4],
      ["Sem categoria", 64.9],
    ]);
    expect(o.semLimite.find((s) => s.nome === "Farmácia")!.media).toBe(71.2);
    expect(o.semLimite.at(-1)).toMatchObject({ tipo: "sem_categoria", id: null, lancamentos: 2 });
    expect(o.semGasto).toHaveLength(9);
  });

  it("marca de hoje e mês editável", () => {
    expect(o.marcaHoje).toBeCloseTo(21 / 31);
    expect(o.diaDeHoje).toBe(21);
    expect(o.diasDoMes).toBe(31);
    expect(o.editavel).toBe(true);
  });
});

describe("média e histórico", () => {
  it("média de 3 meses inteiros antes do mês", () => {
    const m = mediaDe3Meses(dados(), dez);
    expect(m.get("mercado")).toBe(1148.2);
    expect(m.get("farmacia")).toBe(71.2);
    expect(m.get("presentes")).toBe(48);
    expect(m.get("pets") ?? 0).toBe(0);
  });

  it("histórico: os 3 meses e o mês até hoje", () => {
    expect(historico(dados(), dez, HOJE, "mercado")).toEqual([
      { rotulo: "set", valor: 1032, atual: false },
      { rotulo: "out", valor: 1190, atual: false },
      { rotulo: "nov", valor: 1222.6, atual: false },
      { rotulo: "dez até hoje", valor: 862.35, atual: true },
    ]);
  });

  it("janela das despesas: 3 meses antes até o fim do mês", () => {
    expect(janelaDasDespesas(dez)).toEqual({ inicio: "2026-09-01", fim: "2026-12-31" });
    expect(janelaDasDespesas(mesDe("2027-02-01"))).toEqual({ inicio: "2026-11-01", fim: "2027-02-28" });
  });
});

describe("regras de gasto e previsto", () => {
  it("compra no cartão depois de hoje é previsto", () => {
    const d = dados();
    d.despesas.push(despesa({ category_id: "restaurantes", amount: 50, date: "2026-12-28", status: "pending", card_id: "nubank" }));
    expect(montarOrcamento(d, dez, HOJE).itens.find((i) => i.nome === "Restaurantes")).toMatchObject({ gasto: 312.5, previsto: 50 });
  });

  it("compromisso pago fora do app conta como gasto no dia do pagamento", () => {
    const d = dados({ compromissosForaDoApp: [{ category_id: "contas", amount: 200, paid_amount: 231, paid_at: "2026-12-10T15:00:00+00:00" }] });
    expect(montarOrcamento(d, dez, HOJE).itens.find((i) => i.nome === "Contas da casa")).toMatchObject({ gasto: 350.9 });
    const outro = dados({ compromissosForaDoApp: [{ category_id: "contas", amount: 200, paid_amount: null, paid_at: "2026-12-01T02:00:00+00:00" }] });
    // 01/12 às 02h UTC ainda é 30/11 em São Paulo: fica em novembro.
    expect(montarOrcamento(outro, dez, HOJE).itens.find((i) => i.nome === "Contas da casa")).toMatchObject({ gasto: 119.9 });
  });

  it("pendente sem cartão é previsto, mesmo atrasada", () => {
    const d = dados();
    d.despesas.push(despesa({ category_id: "mercado", amount: 40, date: "2026-12-02", status: "pending" }));
    expect(montarOrcamento(d, dez, HOJE).itens.find((i) => i.nome === "Mercado")).toMatchObject({ gasto: 862.35, previsto: 40 });
  });
});

describe("outros meses", () => {
  it("setembro: Lazer volta ao limite próprio e o grupo ainda não existe", () => {
    const d = dados();
    d.despesas.push(despesa({ category_id: "lazer", amount: 120, date: "2026-09-10" }));
    const o = montarOrcamento(d, set, HOJE);
    expect(o.itens.find((i) => i.nome === "Lazer")).toMatchObject({ limite: 400, gasto: 120 });
    expect(o.itens.some((i) => i.tipo === "grupo")).toBe(false);
    expect(o.semLimite.some((s) => s.tipo === "grupo")).toBe(false);
  });

  it("novembro (passado): sem editar, sem marca, sem por dia", () => {
    const o = montarOrcamento(dados(), nov, HOJE);
    expect(o.editavel).toBe(false);
    expect(o.marcaHoje).toBeNull();
    expect(o.resumo.porDia).toBeNull();
    expect(o.itens.every((i) => i.porDia === null)).toBe(true);
  });

  it("janeiro (futuro): cartão é previsto e o por dia divide pelo mês inteiro", () => {
    const d = dados();
    d.despesas.push(despesa({ category_id: "mercado", amount: 310, date: "2027-01-05", status: "pending", card_id: "nubank" }));
    const o = montarOrcamento(d, jan, HOJE);
    expect(o.itens.find((i) => i.nome === "Mercado")).toMatchObject({ gasto: 0, previsto: 310, sobra: 890, porDia: 28.71 });
    expect(o.marcaHoje).toBeNull();
    expect(o.editavel).toBe(true);
  });
});

describe("mês de entrada no grupo", () => {
  it("é o de São Paulo: 01/11 à 01h UTC ainda é 31/10, então conta em outubro", () => {
    const d = dados();
    d.membros.push({ id: "m-presentes", group_id: "g1", category_id: "presentes", created_at: "2026-11-01T01:00:00Z" });
    d.despesas.push(despesa({ category_id: "presentes", amount: 60, date: "2026-10-20" }));
    const out = montarOrcamento(d, mesDe("2026-10-01"), HOJE);
    expect(out.itens.find((i) => i.tipo === "grupo")!.membros.map((m) => m.id)).toContain("presentes");
    expect(out.semLimite.some((s) => s.nome === "Presentes")).toBe(false);
  });
});

describe("grupo sem teto", () => {
  it("vai para Sem limite e as categorias voltam ao limite próprio", () => {
    const d = dados({ tetos: [{ id: "t1", group_id: "g1", amount: 1000, month: 10, year: 2026 }, { id: "t2", group_id: "g1", amount: 0, month: 12, year: 2026 }] });
    const o = montarOrcamento(d, dez, HOJE);
    expect(o.semLimite.find((s) => s.tipo === "grupo")).toMatchObject({ id: "g1", nome: "Lazer & Cuidados", total: 742.3 });
    expect(o.itens.find((i) => i.nome === "Lazer")).toMatchObject({ limite: 400, gasto: 410 });
    expect(o.semLimite.find((s) => s.nome === "Roupas")).toMatchObject({ total: 239.9 });
  });
});

describe("limiteNoMes", () => {
  it("acha o registro do próprio mês", () => {
    const linhas = [{ id: "a", month: 9, year: 2026 }, { id: "b", month: 12, year: 2026 }];
    expect(limiteNoMes(linhas, dez)).toBe("b");
    expect(limiteNoMes(linhas, nov)).toBeNull();
  });
});
