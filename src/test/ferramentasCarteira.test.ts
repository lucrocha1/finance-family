import { describe, expect, it } from "vitest";

import type { FotoValor, Investimento, Movimento } from "@/modules/financas/lib/carteira";
import { aporteMedio, rendimentoCarteira } from "@/modules/financas/lib/ferramentasCarteira";

// A sugestão de taxa (quanto a carteira rendeu) e o aporte médio das Ferramentas.
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Quanto a carteira rendeu" e
// "O aporte médio").

const HOJE = "2026-12-22";

const inv = (id: string, extra: Partial<Investimento> = {}): Investimento => ({
  id,
  name: id,
  type: "fixed_income",
  institution: null,
  notes: null,
  target_value: null,
  target_date: null,
  created_at: "2025-01-10T10:00:00Z",
  amount_invested: 10000,
  current_value: 0,
  unrealized_pnl: 0,
  realized_gain_total: 0,
  ...extra,
});
const mov = (id: string, kind: Movimento["kind"], amount: number, date: string, extra: Partial<Movimento> = {}): Movimento => ({
  id,
  investment_id: "a",
  kind,
  amount,
  invested_delta: amount,
  realized_gain: 0,
  date,
  consolidated: true,
  consolidado_em: `${date}T10:00:00Z`,
  transaction_id: null,
  account_id: null,
  descricao: null,
  ...extra,
});
const foto = (snapshot_date: string, value: number, investment_id = "a"): FotoValor => ({ investment_id, snapshot_date, value });

// A: aberto em jan/2025, com a foto de 10.000 de um ano atrás.
const cenarioA = (valorHoje: number) => ({
  invs: [inv("a", { current_value: valorHoje })],
  movs: [mov("a0", "abertura", 10000, "2025-01-10")],
  fotos: [foto("2025-12-22", 10000)],
});

describe("quanto a carteira rendeu", () => {
  it("12 meses sem movimento no meio", () => {
    const a = cenarioA(11000);
    const r = rendimentoCarteira(a.invs, a.movs, [], a.fotos, HOJE)!;
    expect(r.taxaAno).toBeCloseTo(0.1, 10);
    expect(r).toMatchObject({ meses: 12, doze: true });
  });

  it("com aporte no meio, pesado pelos dias que ficou", () => {
    const a = cenarioA(12100);
    const r = rendimentoCarteira(a.invs, [...a.movs, mov("a1", "aporte", 1000, "2026-06-22")], [], a.fotos, HOJE)!;
    expect(r.taxaAno).toBeCloseTo(1100 / (10000 + (1000 * 183) / 365), 10);
  });

  it("período curto vira o equivalente ao ano", () => {
    const r = rendimentoCarteira([inv("a", { current_value: 10600 })], [mov("a0", "abertura", 10000, "2026-04-01")], [], [foto("2026-04-01", 10000)], HOJE)!;
    expect(r.taxaAno).toBeCloseTo(1.06 ** (365 / 265) - 1, 10);
    expect(r).toMatchObject({ meses: 9, doze: false });
  });

  it("com menos de 180 dias, não há sugestão", () => {
    expect(rendimentoCarteira([inv("a", { current_value: 10600 })], [mov("a0", "abertura", 10000, "2026-08-01")], [], [foto("2026-08-01", 10000)], HOJE)).toBeNull();
  });

  it("o começo anda até a primeira foto", () => {
    const r = rendimentoCarteira([inv("a", { current_value: 10500 })], [mov("a0", "abertura", 10000, "2025-01-10")], [], [foto("2026-04-10", 10000), foto("2026-04-11", 10010)], HOJE)!;
    expect(r.taxaAno).toBeCloseTo(1.05 ** (365 / 256) - 1, 10);
    expect(r).toMatchObject({ meses: 8, doze: false });
  });

  it("com o começo só estimado, não há sugestão", () => {
    expect(rendimentoCarteira([inv("a", { current_value: 10500 })], [mov("a0", "abertura", 10000, "2025-01-10")], [], [foto("2026-07-01", 10000)], HOJE)).toBeNull();
  });

  it("um ponto também serve de começo", () => {
    const ponto = { id: "p1", investment_id: "a", valor_em: "2025-12-22", valor: 10000, origem: "manual" as const, updated_at: "2025-12-22T23:00:00Z", transaction_id: null };
    const r = rendimentoCarteira([inv("a", { current_value: 11000 })], [mov("a0", "abertura", 10000, "2025-01-10")], [ponto], [], HOJE)!;
    expect(r.taxaAno).toBeCloseTo(0.1, 10);
  });

  it("um investimento encerrado antes não segura a sugestão", () => {
    const a = cenarioA(11000);
    const fechado = inv("b", { amount_invested: 0, current_value: 0 });
    const movsB = [mov("b0", "abertura", 5000, "2025-03-01", { investment_id: "b" }), mov("b1", "resgate", 5200, "2025-06-01", { investment_id: "b", invested_delta: 5000 })];
    const r = rendimentoCarteira([...a.invs, fechado], [...a.movs, ...movsB], [], a.fotos, HOJE)!;
    expect(r.taxaAno).toBeCloseTo(0.1, 10);
  });

  it("negativo aparece; fora da faixa ou com base pequena, não", () => {
    const neg = cenarioA(9680);
    expect(rendimentoCarteira(neg.invs, neg.movs, [], neg.fotos, HOJE)!.taxaAno).toBeCloseTo(-0.032, 10);
    const alto = cenarioA(30000);
    expect(rendimentoCarteira(alto.invs, alto.movs, [], alto.fotos, HOJE)).toBeNull();
    expect(rendimentoCarteira([inv("a", { current_value: 55 })], [mov("a0", "abertura", 50, "2025-01-10")], [], [foto("2025-12-22", 50)], HOJE)).toBeNull();
  });

  it("aporte no dia do começo, depois da foto da manhã, não vira rendimento", () => {
    const base = [mov("a0", "abertura", 10000, "2025-01-10")];
    const fotos = [foto("2025-12-22", 10000)];
    const tarde = mov("a1", "aporte", 5000, "2025-12-22", { consolidado_em: "2025-12-22T18:00:00Z" });
    expect(rendimentoCarteira([inv("a", { current_value: 15000 })], [...base, tarde], [], fotos, HOJE)!.taxaAno).toBeCloseTo(0, 10);
    // De madrugada, antes da foto, ele já está no valor dela.
    const cedo = mov("a1", "aporte", 5000, "2025-12-22", { consolidado_em: "2025-12-22T05:00:00Z" });
    expect(rendimentoCarteira([inv("a", { current_value: 15000 })], [...base, cedo], [], [foto("2025-12-22", 15000)], HOJE)!.taxaAno).toBeCloseTo(0, 10);
  });

  it("aporte entre a última foto e o começo entra no valor do começo", () => {
    const movs = [mov("a0", "abertura", 10000, "2025-01-10"), mov("a1", "aporte", 5000, "2025-12-21")];
    const r = rendimentoCarteira([inv("a", { current_value: 16500 })], movs, [], [foto("2025-12-19", 10000)], HOJE)!;
    expect(r.taxaAno).toBeCloseTo(0.1, 10);
  });

  it("a abertura do dia da foto já está na foto", () => {
    const movs = [mov("a0", "abertura", 10000, "2026-01-10", { consolidado_em: "2026-08-25T12:00:00Z" })];
    const r = rendimentoCarteira([inv("a", { current_value: 10000 })], movs, [], [foto("2026-01-10", 10000)], HOJE)!;
    expect(r.taxaAno).toBeCloseTo(0, 10);
  });

  it("sem movimento nenhum, não há sugestão", () => {
    expect(rendimentoCarteira([], [], [], [], HOJE)).toBeNull();
  });
});

describe("o aporte médio", () => {
  const antigo = mov("x0", "abertura", 20000, "2025-01-10");

  it("sem movimentos é 0", () => {
    expect(aporteMedio([], HOJE)).toBe(0);
  });

  it("histórico curto divide só pelos meses que a carteira já existia, sem a abertura", () => {
    expect(aporteMedio([mov("o0", "abertura", 5000, "2026-10-05"), mov("o1", "aporte", 1000, "2026-10-20"), mov("o2", "aporte", 1300, "2026-11-05")], HOJE)).toBe(1150);
  });

  it("os 6 meses fechados: aportes menos resgates, fora o mês atual e o não consolidado", () => {
    const aportes = ["06", "07", "08", "09", "10", "11"].map((m) => mov(`ap${m}`, "aporte", 1150, `2026-${m}-15`));
    const movs = [antigo, ...aportes, mov("r1", "resgate", 600, "2026-08-20"), mov("dez", "aporte", 999, "2026-12-05"), mov("pend", "aporte", 2000, "2026-09-15", { consolidated: false })];
    expect(aporteMedio(movs, HOJE)).toBe(1050);
  });

  it("só aberturas, ou resgate maior que os aportes, dá 0", () => {
    expect(aporteMedio([antigo, mov("ab", "abertura", 3000, "2026-07-01")], HOJE)).toBe(0);
    expect(aporteMedio([antigo, mov("ap", "aporte", 1000, "2026-07-10"), mov("rs", "resgate", 5000, "2026-09-10")], HOJE)).toBe(0);
  });
});
