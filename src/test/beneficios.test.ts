import {
  contagemSalaVip,
  dadosSchema,
  linhasSchema,
  lerAnuidade,
  lerPontos,
  lerSalaVip,
  ordenarBeneficios,
  progressoAnuidade,
  saldoEmAoSalvar,
  tiposLivres,
  usoSchema,
  type TipoBeneficio,
} from "@/modules/financas/lib/beneficios";

// Benefícios do cartão: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md ("Aba Benefícios").

const uso = (usado_em: string, convidados = 0, lugar: string | null = null) => ({ id: usado_em, benefit_id: "b", usado_em, lugar, convidados });

it("sala VIP: conta só o ano, mostra o último uso e quando renova", () => {
  const r = contagemSalaVip({ acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false }, [uso("2025-11-03"), uso("2026-09-12", 0, "Guarulhos")], 2026);
  expect(r).toMatchObject({ usados: 1, restantes: 3, acimaDoGratis: 0, convidadosRestantes: 2, renovaEm: "2027-01-01" });
  expect(r.ultimoUso?.lugar).toBe("Guarulhos");
});

it("convidado que gasta acesso desconta dos acessos e some a cota de convidados", () => {
  const r = contagemSalaVip({ acessosPorAno: 4, convidadoGastaAcesso: true }, [uso("2026-03-01", 2)], 2026);
  expect(r).toMatchObject({ usados: 1, restantes: 1, convidadosLevados: 2, convidadosRestantes: null });
});

it("sem cota de convidados, não mostra convidados restantes", () =>
  expect(contagemSalaVip({ acessosPorAno: 4, convidadoGastaAcesso: false }, [], 2026).convidadosRestantes).toBeNull());

it("passar do grátis aparece como acima do grátis", () =>
  expect(contagemSalaVip({ acessosPorAno: 1, convidadoGastaAcesso: false }, [uso("2026-01-01"), uso("2026-02-01")], 2026)).toMatchObject({
    restantes: 0,
    acimaDoGratis: 1,
  }));

it("anuidade: quanto falta e quando fica isenta; sem mínimo, sem barra", () => {
  const r = progressoAnuidade(5000, 418.9)!;
  expect(r.pct).toBeCloseTo(8.378, 2);
  expect(r.falta).toBeCloseTo(4581.1, 2);
  expect(r.isenta).toBe(false);
  expect(progressoAnuidade(5000, 5200)).toEqual({ pct: 100, falta: 0, isenta: true });
  expect(progressoAnuidade(undefined, 100)).toBeNull();
  expect(progressoAnuidade(0, 100)).toBeNull();
});

it("dados quebrados viram o padrão", () => {
  expect(lerSalaVip({ acessosPorAno: "x" })).toEqual({ acessosPorAno: 0, convidadoGastaAcesso: false });
  expect(lerSalaVip(null)).toEqual({ acessosPorAno: 0, convidadoGastaAcesso: false });
  expect(lerAnuidade({ isencaoMinimo: "muito" })).toEqual({});
  expect(lerPontos({ programa: "Livelo", saldo: 48300, saldoEm: "2026-12-01" })).toEqual({ programa: "Livelo", saldo: 48300, saldoEm: "2026-12-01" });
});

it("linhas: nome obrigatório, até 20", () => {
  expect(linhasSchema.safeParse([{ nome: " ", detalhe: "" }]).success).toBe(false);
  expect(linhasSchema.safeParse(Array.from({ length: 21 }, () => ({ nome: "a", detalhe: "" }))).success).toBe(false);
  expect(linhasSchema.safeParse([{ nome: "Seguro viagem", detalhe: "pagar a passagem com o cartão" }]).success).toBe(true);
});

it("sala VIP exige os acessos grátis por ano (0 a 99)", () => {
  expect(dadosSchema("sala_vip").safeParse({ programa: "LoungeKey", convidadoGastaAcesso: false }).success).toBe(false);
  expect(dadosSchema("sala_vip").safeParse({ acessosPorAno: 100, convidadoGastaAcesso: false }).success).toBe(false);
  expect(dadosSchema("sala_vip").safeParse({ acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false }).success).toBe(true);
});

it("uso da sala VIP: lugar até 60 e convidados de 0 a 20", () => {
  expect(usoSchema.safeParse({ usado_em: "2026-12-18", lugar: "Guarulhos", convidados: 1 }).success).toBe(true);
  expect(usoSchema.safeParse({ usado_em: "2026-12-18", lugar: "x".repeat(61), convidados: 0 }).success).toBe(false);
  expect(usoSchema.safeParse({ usado_em: "2026-12-18", lugar: null, convidados: 21 }).success).toBe(false);
});

it("ordem fixa e tipos que faltam", () => {
  const b = (tipo: TipoBeneficio) => ({ id: tipo, card_id: "c", tipo, dados: {}, linhas: [], observacao: null });
  expect(ordenarBeneficios([b("outros"), b("sala_vip")]).map((x) => x.tipo)).toEqual(["sala_vip", "outros"]);
  expect(tiposLivres([b("sala_vip")])).toEqual(["anuidade", "pontos", "seguros", "outros"]);
});

it("saldo de pontos guarda a data quando muda", () => {
  expect(saldoEmAoSalvar({ saldo: 48300 }, { saldo: 40000, saldoEm: "2026-11-01" }, "2026-12-18").saldoEm).toBe("2026-12-18");
  expect(saldoEmAoSalvar({ saldo: 40000 }, { saldo: 40000, saldoEm: "2026-11-01" }, "2026-12-18").saldoEm).toBe("2026-11-01");
  expect(saldoEmAoSalvar({}, { saldo: 40000, saldoEm: "2026-11-01" }, "2026-12-18").saldoEm).toBeUndefined();
});

it("mensagens em português nos limites dos números (saldo de pontos e isenção da anuidade)", () => {
  const msg = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? null : r.error!.issues[0].message);
  expect(msg(dadosSchema("pontos").safeParse({ saldo: 2_000_000_000 }))).toBe("Saldo até 1.000.000.000 de pontos");
  expect(msg(dadosSchema("anuidade").safeParse({ isencaoMinimo: 2_000_000 }))).toBe("Isenção até R$ 1.000.000,00");
  expect(msg(dadosSchema("sala_vip").safeParse({ acessosPorAno: 4, convidadosPorAno: 2.5, convidadoGastaAcesso: false }))).toBe("Convidados de 0 a 99");
});
