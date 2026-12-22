import { describe, expect, it } from "vitest";

import type { Divida } from "@/modules/financas/lib/dividas";
import {
  aVistaOuParcelado,
  dividasParaQuitar,
  juroDaDivida,
  lerTaxa,
  pagamentosDaDivida,
  pagamentosDigitados,
  quantoVaiRender,
  quitarOuInvestir,
  taxaMensal,
  taxaQueIguala,
  valorPresente,
} from "@/modules/financas/lib/ferramentas";

// As contas das Ferramentas. Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md.

const HOJE = "2026-12-22";

const divida = (campos: Partial<Divida> = {}): Divida => ({
  id: "d1",
  name: "Financiamento do carro",
  description: null,
  type: "loan",
  direction: "i_owe",
  counterpart_name: "Banco",
  counterpart_type: "company",
  original_amount: 28000,
  total_with_interest: 35280,
  iof_amount: null,
  amount_paid: 17640,
  has_interest: true,
  interest_rate: 1.89,
  interest_type: "monthly",
  has_installments: true,
  total_installments: 36,
  installments_paid: 18,
  installment_amount: 980,
  start_date: "2025-06-10",
  due_date: "2027-01-10",
  status: "active",
  priority: "medium",
  created_at: "2025-06-10T12:00:00Z",
  renegotiated_from: null,
  ...campos,
});

describe("a taxa", () => {
  it("lê % ao ano de 0 a 100, com vírgula ou ponto", () => {
    expect(lerTaxa("12")).toBe(12);
    expect(lerTaxa("10,5")).toBe(10.5);
    expect(lerTaxa("10.5")).toBe(10.5);
    expect(lerTaxa("0")).toBe(0);
    expect(lerTaxa("100")).toBe(100);
    for (const t of ["", "  ", "12,", "abc", "-1", "100,1", "1,2,3"]) expect(lerTaxa(t), t).toBeNull();
  });

  it("dá a taxa mensal equivalente", () => {
    expect(taxaMensal(12)).toBeCloseTo(0.009489, 6);
    expect(taxaMensal(0)).toBe(0);
  });
});

describe("à vista ou parcelado", () => {
  it("o cenário do mockup, com a primeira daqui a 1 mês", () => {
    const v = aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4200, primeira: "mes" }, 12)!;
    expect(v).toMatchObject({ totalPapel: 4500, valorHoje: 4273.8, diferenca: 73.8, resposta: "avista" });
    expect(v.descontoEmpata).toBeCloseTo(0.0503, 4);
    expect(v.descontoOferecido).toBeCloseTo(0.0667, 4);
  });

  it("com a primeira hoje", () => {
    const v = aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4200, primeira: "hoje" }, 12)!;
    expect(v.valorHoje).toBe(4314.35);
    expect(v.descontoEmpata).toBeCloseTo(0.0413, 4);
  });

  it("dá no mesmo abaixo de R$ 1,00 e parcelar quando o à vista é alto", () => {
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4273.3, primeira: "mes" }, 12)).toMatchObject({ diferenca: 0.5, resposta: "empate" });
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4400, primeira: "mes" }, 12)).toMatchObject({ diferenca: -126.2, resposta: "parcelar" });
  });

  it("à vista que não é menor que o total não tem desconto", () => {
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4500, primeira: "mes" }, 12)!.descontoOferecido).toBeNull();
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4600, primeira: "mes" }, 12)!.descontoOferecido).toBeNull();
  });

  it("com a taxa em 0, o desconto que empata é 0", () => {
    const v = aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4200, primeira: "mes" }, 0)!;
    expect(v.valorHoje).toBe(4500);
    expect(v.descontoEmpata).toBe(0);
  });

  it("1 parcela vale; fora de 1 a 120 ou sem valor, não", () => {
    expect(aVistaOuParcelado({ parcelas: 1, valorParcela: 1000, aVista: 990, primeira: "hoje" }, 12)).toMatchObject({ valorHoje: 1000, diferenca: 10, resposta: "avista" });
    expect(aVistaOuParcelado({ parcelas: 121, valorParcela: 450, aVista: 4200, primeira: "mes" }, 12)).toBeNull();
    expect(aVistaOuParcelado({ parcelas: 0, valorParcela: 450, aVista: 4200, primeira: "mes" }, 12)).toBeNull();
    expect(aVistaOuParcelado({ parcelas: 2.5, valorParcela: 450, aVista: 4200, primeira: "mes" }, 12)).toBeNull();
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 0, aVista: 4200, primeira: "mes" }, 12)).toBeNull();
    expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 0, primeira: "mes" }, 12)).toBeNull();
  });
});

describe("quitar ou investir", () => {
  it("o cenário do mockup", () => {
    const ps = pagamentosDigitados(980, 18);
    expect(ps).toHaveLength(18);
    expect(ps[0]).toEqual({ valor: 980, meses: 1 });
    expect(valorPresente(ps, 0.0189)).toBe(14835.28);
    expect(quitarOuInvestir(ps, 14835.28, 12)).toMatchObject({ quitarHoje: 14835.28, manterHoje: 16145.65, manterPapel: 17640, diferenca: 1310.37, resposta: "quitar" });
    expect(quitarOuInvestir(ps, 14835.28, 12)!.juroQuitar).toBeCloseTo(0.0189, 4);
    expect(quitarOuInvestir(ps, 14835.28, 12)!.juroSeu).toBeCloseTo(taxaMensal(12), 10);
    expect(taxaQueIguala(14835.28, ps)).toBeCloseTo(0.0189, 4);
  });

  it("quitar acima do papel não dá desconto e manter vence", () => {
    const r = quitarOuInvestir(pagamentosDigitados(980, 18), 18000, 12)!;
    expect(r.juroQuitar).toBeNull();
    expect(r.resposta).toBe("manter");
    expect(r.diferenca).toBe(-1854.35);
  });

  it("sem pagamentos ou sem valor para quitar não há conta", () => {
    expect(quitarOuInvestir(pagamentosDigitados(980, 18), 0, 12)).toBeNull();
    expect(quitarOuInvestir([], 1000, 12)).toBeNull();
    expect(pagamentosDigitados(980, 0)).toEqual([]);
    expect(pagamentosDigitados(0, 18)).toEqual([]);
    expect(pagamentosDigitados(980, 361)).toEqual([]);
  });

  it("taxaQueIguala: alvo igual à soma ou zero não tem taxa", () => {
    const ps = pagamentosDigitados(980, 18);
    expect(taxaQueIguala(17640, ps)).toBeNull();
    expect(taxaQueIguala(0, ps)).toBeNull();
  });
});

describe("desconto sem taxa que feche", () => {
  it("dívida vencida com desconto: tem desconto e não tem taxa", () => {
    expect(taxaQueIguala(800, [{ valor: 1000, meses: 0 }])).toBeNull();
    const r = quitarOuInvestir([{ valor: 1000, meses: 0 }], 800, 12)!;
    expect(r).toMatchObject({ desconto: true, juroQuitar: null, resposta: "quitar", diferenca: 200 });
  });

  it("acima de 100% ao mês a taxa é desconhecida, e não 100%", () => {
    expect(taxaQueIguala(700, [{ valor: 1000, meses: 0.33 }])).toBeNull();
  });

  it("quitar pelo que falta não é desconto", () => {
    expect(quitarOuInvestir([{ valor: 1000, meses: 1 }], 1000, 12)).toMatchObject({ desconto: false, juroQuitar: null });
    expect(quitarOuInvestir([{ valor: 1000, meses: 1 }], 990, 12)!.desconto).toBe(true);
  });
});

describe("os juros da dívida", () => {
  it("o que foi digitado, mensal ou anual", () => {
    expect(juroDaDivida(divida())).toBeCloseTo(0.0189, 10);
    expect(juroDaDivida(divida({ interest_type: "yearly", interest_rate: 12 }))).toBeCloseTo(taxaMensal(12), 10);
  });

  it("'total' parcelado: a taxa que sai do principal e das parcelas", () => {
    const d = divida({ original_amount: 10000, total_with_interest: 12000, interest_type: "total", interest_rate: 20, total_installments: 12, installments_paid: 0, installment_amount: 1000, amount_paid: 0, start_date: "2026-01-10" });
    expect(juroDaDivida(d)).toBeCloseTo(0.0292, 3);
  });

  it("pagamento único: a taxa que sai do principal e do total no vencimento", () => {
    const d = divida({ original_amount: 1000, total_with_interest: 1100, interest_type: "total", interest_rate: 10, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, amount_paid: 0, start_date: "2026-01-01", due_date: "2026-07-01" });
    expect(juroDaDivida(d)).toBeCloseTo(Math.pow(1.1, 365 / (181 * 12)) - 1, 6);
  });

  it("sem juros é 0; juros sem taxa nem total, ou sem prazo, é desconhecido", () => {
    expect(juroDaDivida(divida({ has_interest: false, interest_rate: null, interest_type: null, total_with_interest: null }))).toBe(0);
    expect(juroDaDivida(divida({ interest_rate: null, interest_type: null, total_with_interest: null }))).toBeNull();
    const semPrazo = divida({ original_amount: 1000, total_with_interest: 1100, interest_type: "total", interest_rate: 10, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, amount_paid: 0, start_date: "2026-07-01", due_date: "2026-07-01" });
    expect(juroDaDivida(semPrazo)).toBeNull();
  });
});

describe("os juros simples do pagamento único e as sobras de arredondamento", () => {
  // O formulário cobra juros simples no pagamento único: 10.000 a 2% ao mês por 360 dias = 12.400.
  const unica = (campos: Partial<Divida> = {}) =>
    divida({ original_amount: 10000, total_with_interest: 12400, interest_type: "monthly", interest_rate: 2, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, amount_paid: 0, start_date: "2026-12-22", due_date: "2027-12-17", ...campos });

  it("no dia em que foi pego, quitar custa o principal", () => {
    const d = unica();
    expect(valorPresente(pagamentosDaDivida(d, HOJE), juroDaDivida(d)!)).toBeCloseTo(10000, 1);
  });

  it("sem dar para tirar do total, vale a taxa digitada", () => {
    expect(juroDaDivida(unica({ total_with_interest: null }))).toBeCloseTo(0.02, 10);
    expect(juroDaDivida(unica({ due_date: null }))).toBeCloseTo(0.02, 10);
  });

  it("sem juros, os centavos do arredondamento das parcelas não viram taxa", () => {
    const d = divida({ original_amount: 1000, total_with_interest: 1000.02, has_interest: false, interest_rate: null, interest_type: null, total_installments: 6, installments_paid: 0, installment_amount: 166.67, amount_paid: 0, start_date: "2026-12-10" });
    expect(juroDaDivida(d)).toBe(0);
  });
});

describe("o que falta pagar de uma dívida do app", () => {
  it("as parcelas que faltam, com o prazo em meses pelos dias", () => {
    const ps = pagamentosDaDivida(divida(), HOJE);
    expect(ps).toHaveLength(18);
    expect(ps[0].valor).toBe(980);
    expect(ps[0].meses).toBeCloseTo((19 * 12) / 365, 10);
    expect(ps.reduce((s, p) => s + p.valor, 0)).toBe(17640);
  });

  it("a última fica no que sobra do restante", () => {
    const ps = pagamentosDaDivida(divida({ amount_paid: 35280 - (17 * 980 + 500) }), HOJE);
    expect(ps).toHaveLength(18);
    expect(ps.at(-1)!.valor).toBe(500);
    expect(ps.slice(0, 17).every((p) => p.valor === 980)).toBe(true);
  });

  it("parcela vencida conta como hoje", () => {
    const ps = pagamentosDaDivida(divida({ start_date: "2025-05-10", due_date: "2026-12-10" }), HOJE);
    expect(ps[0].meses).toBe(0);
  });

  it("pagamento único no vencimento", () => {
    const d = divida({ has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, original_amount: 5000, total_with_interest: null, amount_paid: 0, due_date: "2027-03-22" });
    const ps = pagamentosDaDivida(d, HOJE);
    expect(ps).toHaveLength(1);
    expect(ps[0].valor).toBe(5000);
    expect(ps[0].meses).toBeCloseTo((90 * 12) / 365, 10);
  });
});

describe("as dívidas que aparecem", () => {
  it("só as que eu devo, ativas, com restante e prazo, pelo vencimento", () => {
    const lista = [
      divida({ id: "carro" }),
      divida({ id: "cedo", start_date: "2025-05-20", due_date: "2026-12-20" }),
      divida({ id: "me-devem", direction: "they_owe" }),
      divida({ id: "quitada", status: "paid_off" }),
      divida({ id: "zerada", amount_paid: 35280 }),
      divida({ id: "sem-prazo", has_installments: false, total_installments: null, installment_amount: null, due_date: null }),
      divida({ id: "unica", has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, total_with_interest: null, original_amount: 500, amount_paid: 0, due_date: "2027-01-05" }),
    ];
    expect(dividasParaQuitar(lista, HOJE).map((d) => d.id)).toEqual(["cedo", "unica", "carro"]);
  });
});

describe("quanto vai render", () => {
  it("o cenário do mockup", () => {
    const r = quantoVaiRender({ hoje: 48320, porMes: 1150, anos: 10, meta: 300000 }, 12)!;
    expect(r).toMatchObject({ meses: 120, final: 405294.13, seu: 186320, rendimento: 218974.13, meta: { situacao: "noPrazo", mes: 97 } });
    expect(r.porAno[0]).toEqual({ ano: 0, valor: 48320, posto: 48320 });
    expect(r.porAno.slice(1).map((p) => Math.round(p.valor))).toEqual([68662, 91445, 116962, 145540, 177549, 213398, 253549, 298519, 348885, 405294]);
    expect(r.porAno[10].posto).toBe(186320);
    expect(r.marcos.map((m) => m.anos)).toEqual([1, 5, 10]);
    expect(r.marcos[2].valor).toBe(405294.13);
  });

  it("meta já alcançada, depois do prazo e nunca", () => {
    expect(quantoVaiRender({ hoje: 48320, porMes: 1150, anos: 10, meta: 40000 }, 12)!.meta).toEqual({ situacao: "ja", mes: 0 });
    expect(quantoVaiRender({ hoje: 48320, porMes: 1150, anos: 10, meta: 500000 }, 12)!.meta).toEqual({ situacao: "depois", mes: 138 });
    expect(quantoVaiRender({ hoje: 0, porMes: 0, anos: 10, meta: 1 }, 0)!.meta).toEqual({ situacao: "nunca", mes: null });
    expect(quantoVaiRender({ hoje: 48320, porMes: 1150, anos: 10, meta: null }, 12)!.meta).toBeNull();
  });

  it("marcos sem repetir ano", () => {
    const marcos = (anos: number) => quantoVaiRender({ hoje: 1000, porMes: 100, anos, meta: null }, 12)!.marcos.map((m) => m.anos);
    expect(marcos(1)).toEqual([1]);
    expect(marcos(2)).toEqual([1, 2]);
    expect(marcos(3)).toEqual([1, 2, 3]);
  });

  it("fora de 1 a 50 anos, ou valor negativo, não há conta", () => {
    expect(quantoVaiRender({ hoje: 1000, porMes: 100, anos: 51, meta: null }, 12)).toBeNull();
    expect(quantoVaiRender({ hoje: 1000, porMes: 100, anos: 0, meta: null }, 12)).toBeNull();
    expect(quantoVaiRender({ hoje: 1000, porMes: 100, anos: 2.5, meta: null }, 12)).toBeNull();
    expect(quantoVaiRender({ hoje: -1, porMes: 100, anos: 10, meta: null }, 12)).toBeNull();
  });
});
