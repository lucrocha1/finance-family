import {
  desatualizado,
  diasDesdeAtualizacao,
  encerrado,
  historico,
  investidoAte,
  diasSemConferir,
  progressoMeta,
  proximoAporte,
  resumoCarteira,
  resumoSemMovimentos,
  resumoInvestimento,
  segmentos,
  serieMensal,
  totalAportado,
  valorNaData,
  type Investimento,
  type Movimento,
  type PontoSerie,
  type PontoValor,
  type Recorrencia,
} from "@/modules/financas/lib/carteira";

// Regras da evolução dos investimentos: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md,
// seção "Como os números funcionam".

const inv = (id: string, extra: Partial<Investimento> = {}): Investimento => ({
  id,
  name: id,
  type: "fixed_income",
  institution: null,
  notes: null,
  target_value: null,
  target_date: null,
  created_at: "2026-01-15T10:00:00Z",
  amount_invested: 0,
  current_value: 0,
  unrealized_pnl: 0,
  realized_gain_total: 0,
  ...extra,
});
const mov = (id: string, kind: Movimento["kind"], amount: number, date: string, extra: Partial<Movimento> = {}): Movimento => ({
  id,
  investment_id: "t",
  kind,
  amount,
  invested_delta: amount,
  realized_gain: 0,
  date,
  consolidated: true,
  consolidado_em: `${date}T10:00:00Z`,
  transaction_id: kind === "abertura" ? null : `tx-${id}`,
  account_id: kind === "abertura" ? null : "nubank",
  descricao: null,
  ...extra,
});
const ponto = (id: string, valor_em: string, valor: number, extra: Partial<PontoValor> = {}): PontoValor => ({
  id,
  investment_id: "t",
  valor_em,
  valor,
  origem: "manual",
  updated_at: `${valor_em}T23:00:00Z`,
  transaction_id: null,
  ...extra,
});

const t = inv("t");
const movs: Movimento[] = [
  mov("a0", "abertura", 20000, "2026-01-15"),
  mov("a1", "aporte", 1000, "2026-02-05"),
  mov("a2", "aporte", 1000, "2026-03-05"),
  mov("r1", "resgate", 5000, "2026-06-12", { invested_delta: 3795.7, realized_gain: 1204.3 }),
];
const pontos: PontoValor[] = [ponto("p1", "2026-02-28", 21500, { updated_at: "2026-03-01T12:00:00Z" })];

describe("investido e aportado", () => {
  it("investido é o líquido: aportes e abertura somam, resgate subtrai o valor resgatado", () => {
    expect(investidoAte(movs, "2026-03-31")).toBe(22000);
    expect(investidoAte(movs, "2026-06-30")).toBe(17000);
  });
  it("aporte agendado (não consolidado) não conta", () => {
    expect(investidoAte([...movs, mov("ag", "aporte", 500, "2026-03-10", { consolidated: false })], "2026-03-31")).toBe(22000);
  });
  it("total aportado é bruto", () => expect(totalAportado(movs)).toBe(22000));
});

describe("valor numa data", () => {
  it("do último ponto, mais aportes e menos resgates depois dele", () =>
    expect(valorNaData(t, movs, pontos, [], "2026-03-31")).toEqual({ valor: 22500, base: "ponto" }));
  it("antes do primeiro ponto usa a foto diária", () =>
    expect(valorNaData(t, movs, pontos, [{ investment_id: "t", snapshot_date: "2026-02-09", value: 21050 }], "2026-02-10")).toEqual({
      valor: 21050,
      base: "foto",
    }));
  it("sem ponto nem foto: custo-base na data mais o ganho em aberto de hoje", () =>
    expect(valorNaData({ ...t, unrealized_pnl: 300 }, movs, [], [], "2026-02-10")).toEqual({ valor: 21300, base: "estimado" }));
  it("ponto e foto de outro investimento não contam", () =>
    expect(valorNaData(t, movs, [ponto("x", "2026-02-01", 1, { investment_id: "u" })], [{ investment_id: "u", snapshot_date: "2026-02-01", value: 2 }], "2026-02-10").base).toBe("estimado"));
  it("mesmo dia: aporte registrado depois do ponto soma; antes, já está dentro dele", () => {
    const p = [ponto("h", "2026-12-18", 30000, { updated_at: "2026-12-18T12:00:00Z" })];
    const depois = mov("tarde", "aporte", 500, "2026-12-18", { consolidado_em: "2026-12-18T15:00:00Z" });
    const antes = mov("manha", "aporte", 500, "2026-12-18", { consolidado_em: "2026-12-18T08:00:00Z" });
    expect(valorNaData(t, [...movs, depois], p, [], "2026-12-18").valor).toBe(30500);
    expect(valorNaData(t, [...movs, antes], p, [], "2026-12-18").valor).toBe(30000);
  });
});

describe("rendimento", () => {
  it("valor menos investido líquido; % sobre o total aportado (exemplo do desenho)", () => {
    const m = [mov("a", "aporte", 1000, "2026-01-10"), mov("r", "resgate", 750, "2026-03-10", { invested_delta: 500, realized_gain: 250 })];
    expect(resumoInvestimento(inv("t", { current_value: 750, realized_gain_total: 250 }), m)).toEqual({
      valor: 750,
      investido: 250,
      rendimento: 500,
      pct: 50,
      ganhoResgatado: 250,
      aportado: 1000,
    });
  });
  it("sem nada aportado, sem %", () => expect(resumoInvestimento(inv("t"), []).pct).toBeNull());
  it("carteira soma os investimentos e conta só os não encerrados", () => {
    const m = [
      mov("a", "aporte", 1000, "2026-01-10"),
      mov("b", "aporte", 500, "2026-01-10", { investment_id: "u" }),
      mov("z0", "aporte", 1000, "2026-01-10", { investment_id: "z" }),
      mov("z1", "resgate", 1000, "2026-03-10", { investment_id: "z" }),
    ];
    const r = resumoCarteira([inv("t", { current_value: 1100, amount_invested: 1000 }), inv("u", { current_value: 450, amount_invested: 500 }), inv("z")], m);
    expect(r).toMatchObject({ valor: 1550, investido: 1500, rendimento: 50, aportado: 2500, quantidade: 2 });
    expect(r.pct).toBeCloseTo(2, 2);
  });
});

describe("série mês a mês", () => {
  it("12 meses até hoje, com só o mês do ponto conferido", () => {
    const s = serieMensal([t], movs, pontos, [], "2026-12-18", "12m");
    expect(s).toHaveLength(12);
    expect(s[0]).toMatchObject({ mes: "2026-01", data: "2026-01-31", rotulo: "jan", investido: 20000 });
    expect(s[11]).toMatchObject({ mes: "2026-12", data: "2026-12-18", rotulo: "hoje" });
    expect(s.filter((p) => p.conferido).map((p) => p.mes)).toEqual(["2026-02"]);
    expect(s[2].valor).toBe(22500);
  });
  it("6m começa 5 meses antes; Tudo começa no primeiro movimento", () => {
    expect(serieMensal([t], movs, pontos, [], "2026-12-18", "6m")[0].mes).toBe("2026-07");
    expect(serieMensal([t], movs, pontos, [], "2026-12-18", "tudo")[0].mes).toBe("2026-01");
  });
  it("investimento entra no mês do primeiro movimento; sem ponto nele, o mês fica estimado", () => {
    const u = inv("u", { created_at: "2026-09-10T10:00:00Z" });
    const m = [...movs, mov("u0", "abertura", 5000, "2026-09-10", { investment_id: "u" })];
    const p = [...pontos, ponto("p9", "2026-09-30", 18000)];
    const s = serieMensal([t, u], m, p, [], "2026-12-18", "12m");
    expect(s.find((x) => x.mes === "2026-08")?.investido).toBe(17000);
    expect(s.find((x) => x.mes === "2026-09")?.investido).toBe(22000);
    expect(s.find((x) => x.mes === "2026-09")?.conferido).toBe(false);
    expect(serieMensal([t], movs, p, [], "2026-12-18", "12m").find((x) => x.mes === "2026-09")?.conferido).toBe(true);
  });
});

it("segmentos: sólido entre conferidos, tracejado onde um lado é estimado", () => {
  const s = (conf: boolean[]): PontoSerie[] => conf.map((c, i) => ({ mes: `m${i}`, data: "", rotulo: "", investido: 0, valor: i + 1, conferido: c }));
  expect(segmentos(s([false, true, true, false]))).toEqual({ solido: [null, 2, 3, null], tracejado: [1, 2, 3, 4] });
  expect(segmentos(s([true, true]))).toEqual({ solido: [1, 2], tracejado: [null, null] });
});

describe("atualizado há", () => {
  it("dias desde o ponto mais recente", () => {
    expect(diasDesdeAtualizacao([ponto("a", "2026-10-01", 1), ponto("b", "2026-11-30", 1)], "2026-12-18")).toBe(18);
    expect(diasDesdeAtualizacao([], "2026-12-18")).toBeNull();
  });
  it("desatualizado passa de 35 dias, ou sem ponto", () => {
    expect(desatualizado(36)).toBe(true);
    expect(desatualizado(null)).toBe(true);
    expect(desatualizado(35)).toBe(false);
  });
});

it("encerrado: valor e custo zerados depois de algum movimento", () => {
  const fechado = [mov("z0", "aporte", 1000, "2026-01-10"), mov("z1", "resgate", 1000, "2026-03-10")];
  expect(encerrado(inv("t"), fechado)).toBe(true);
  expect(encerrado(inv("t", { current_value: 10 }), fechado)).toBe(false);
});

describe("acertos da revisão final", () => {
  it("investimento vazio, só com aporte agendado (ou sem movimento), não é encerrado", () => {
    expect(encerrado(inv("t"), [mov("ag", "aporte", 500, "2027-01-05", { consolidated: false, consolidado_em: null })])).toBe(false);
    expect(encerrado(inv("t"), [])).toBe(false);
  });
  it("um encerrado não deixa os meses seguintes estimados para sempre", () => {
    const z = inv("z");
    const m = [...movs, mov("z0", "abertura", 1000, "2026-01-10", { investment_id: "z" }), mov("z1", "resgate", 1000, "2026-03-10", { investment_id: "z" })];
    const p = [...pontos, ponto("pd", "2026-12-10", 18000), ponto("zr", "2026-03-10", 0, { investment_id: "z", origem: "resgate" })];
    const s = serieMensal([t, z], m, p, [], "2026-12-18", "12m");
    expect(s[11].conferido).toBe(true);
    expect(s.find((x) => x.mes === "2026-02")?.conferido).toBe(false);
  });
  it("o ponto de hoje do gráfico é o valor atual, mesmo com foto do dia", () => {
    const u = inv("u", { current_value: 1550 });
    const m = [mov("u0", "abertura", 1000, "2026-12-01", { investment_id: "u" }), mov("u1", "aporte", 500, "2026-12-18", { investment_id: "u", consolidado_em: "2026-12-18T15:00:00Z" })];
    const fotos = [{ investment_id: "u", snapshot_date: "2026-12-18", value: 1050 }];
    expect(serieMensal([u], m, [], fotos, "2026-12-18", "6m").at(-1)?.valor).toBe(1550);
    expect(valorNaData(u, m, [], fotos, "2026-12-18", "2026-12-18").valor).toBe(1550);
    expect(valorNaData(u, m, [], fotos, "2026-12-18").valor).toBe(1050);
  });
});

describe("próximo aporte recorrente", () => {
  const r = (day: number, last_run: string | null, extra: Partial<Recorrencia> = {}): Recorrencia => ({
    id: "r",
    investment_id: "t",
    account_id: "nubank",
    amount: 1000,
    day,
    end_date: null,
    active: true,
    last_run,
    ...extra,
  });
  it("já rodou no mês: o do mês seguinte", () => expect(proximoAporte(r(5, "2026-12-05"), "2026-12-18")).toBe("2027-01-05"));
  it("ainda não chegou o dia: este mês", () => expect(proximoAporte(r(20, "2026-11-20"), "2026-12-18")).toBe("2026-12-20"));
  it("dia 31 em fevereiro cai no último dia", () => expect(proximoAporte(r(31, "2027-01-31"), "2027-02-10")).toBe("2027-02-28"));
  it("depois do fim da regra, ou parada: nenhum", () => {
    expect(proximoAporte(r(5, "2026-12-05", { end_date: "2026-12-31" }), "2026-12-18")).toBeNull();
    expect(proximoAporte(r(5, "2026-12-05", { active: false }), "2026-12-18")).toBeNull();
  });
});

it("meta: quanto falta e por mês até a data", () => {
  const m = progressoMeta(32418.55, 50000, "2028-12-31", "2026-12-18");
  expect(m.pct).toBeCloseTo(64.84, 2);
  expect(m.falta).toBe(17581.45);
  expect(m.porMes).toBe(732.56);
  expect(progressoMeta(100, 50000, "2026-01-31", "2026-12-18").porMes).toBeNull();
});

it("histórico: movimentos e pontos, do mais novo ao mais antigo, com o agendado marcado", () => {
  const ag = mov("ag", "aporte", 500, "2027-01-05", { consolidated: false, consolidado_em: null });
  const p = [ponto("p2", "2026-03-05", 22600, { updated_at: "2026-03-05T12:00:00Z" })];
  const h = historico([...movs, ag], p);
  expect(h.map((i) => i.chave)).toEqual(["m:ag", "m:r1", "p:p2", "m:a2", "m:a1", "m:a0"]);
  expect(h[0]).toMatchObject({ tipo: "aporte", pendente: true, valor: 500 });
  expect(h[2]).toMatchObject({ tipo: "ponto", valor: 22600 });
});

describe("pequenos acertos (19/12)", () => {
  it("o valor que o app tinha (legado) não conta como conferido nem como atualização", () => {
    const legado = ponto("lg", "2026-12-18", 32000, { origem: "legado" });
    expect(serieMensal([t], movs, [legado], [], "2026-12-18", "6m").at(-1)?.conferido).toBe(false);
    expect(diasDesdeAtualizacao([ponto("a", "2026-11-30", 1), legado], "2026-12-18")).toBe(18);
    expect(diasDesdeAtualizacao([legado], "2026-12-18")).toBeNull();
  });
  it("ponto com a data de amanhã (banco em UTC) não dá dias negativos", () =>
    expect(diasDesdeAtualizacao([ponto("a", "2026-12-19", 1)], "2026-12-18")).toBe(0));
  it("sem ponto, conta os dias desde o começo do investimento", () => {
    expect(diasSemConferir([], [mov("n0", "aporte", 500, "2026-12-15")], "2026-12-18")).toBe(3);
    expect(diasSemConferir([ponto("a", "2026-11-30", 1)], movs, "2026-12-18")).toBe(18);
    expect(diasSemConferir([], [], "2026-12-18")).toBeNull();
  });
  it("6m e 12m começam no primeiro movimento, sem meses zerados antes", () => {
    const m = [mov("s0", "abertura", 1000, "2026-09-10")];
    expect(serieMensal([t], m, [], [], "2026-12-18", "12m").map((p) => p.mes)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(serieMensal([t], [], [], [], "2026-12-18", "12m").map((p) => p.mes)).toEqual(["2026-12"]);
  });
  it("sem os movimentos (erro na leitura): investido pelo custo menos o ganho resgatado, sem %", () =>
    expect(resumoSemMovimentos([inv("t", { current_value: 750, amount_invested: 500, realized_gain_total: 250 }), inv("z")])).toMatchObject({
      valor: 750,
      investido: 250,
      rendimento: 500,
      pct: null,
      quantidade: 1,
    }));
});
