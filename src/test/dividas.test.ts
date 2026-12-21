import { describe, expect, it } from "vitest";
import {
  agrupar,
  atrasada,
  grupoDaDivida,
  parcelas,
  pctPago,
  previaRenegociacao,
  primeiraParcelaFixa,
  proximaParcela,
  restante,
  resumoDividas,
  simular,
  somarMeses,
  totalDivida,
  vencimentoParcela,
  type Divida,
  type PagamentoDivida,
} from "@/modules/financas/lib/dividas";

const HOJE = "2026-12-21";

const base: Divida = {
  id: "x",
  name: "x",
  description: null,
  type: "debt",
  direction: "i_owe",
  counterpart_name: null,
  counterpart_type: "person",
  original_amount: 0,
  total_with_interest: null,
  iof_amount: null,
  amount_paid: 0,
  has_interest: false,
  interest_rate: null,
  interest_type: null,
  has_installments: false,
  total_installments: null,
  installments_paid: null,
  installment_amount: null,
  start_date: "2026-01-01",
  due_date: null,
  status: "active",
  priority: "medium",
  created_at: "2026-01-01T00:00:00Z",
  renegotiated_from: null,
};

const emprestimo: Divida = {
  ...base,
  id: "emprestimo",
  name: "Empréstimo pessoal",
  type: "loan",
  counterpart_name: "Banco Inter",
  counterpart_type: "company",
  original_amount: 5000,
  total_with_interest: 6147.6,
  amount_paid: 1536.9,
  has_interest: true,
  interest_rate: 3.5,
  interest_type: "monthly",
  has_installments: true,
  total_installments: 12,
  installments_paid: 3,
  installment_amount: 512.3,
  start_date: "2026-08-05",
  due_date: "2026-12-05",
  priority: "high",
};

const moto: Divida = {
  ...base,
  id: "moto",
  name: "Financiamento moto",
  type: "loan",
  counterpart_name: "Banco Honda",
  counterpart_type: "company",
  original_amount: 20000,
  total_with_interest: 24836.4,
  amount_paid: 8278.8,
  has_interest: true,
  has_installments: true,
  total_installments: 36,
  installments_paid: 12,
  installment_amount: 689.9,
  start_date: "2025-11-28",
  due_date: "2026-12-28",
};

const notebook: Divida = {
  ...base,
  id: "notebook",
  name: "Notebook do Pedro",
  counterpart_name: "Pedro",
  original_amount: 2400,
  amount_paid: 800,
  due_date: "2027-01-10",
};

const rafael: Divida = {
  ...base,
  id: "rafael",
  name: "Empréstimo ao Rafael",
  direction: "they_owe",
  counterpart_name: "Rafael",
  original_amount: 1500,
  amount_paid: 500,
  due_date: "2027-02-15",
};

const quitada: Divida = {
  ...base,
  id: "quitada",
  name: "Celular",
  original_amount: 1200,
  amount_paid: 1200,
  due_date: "2026-06-10",
  status: "paid_off",
};

const pagamento1: PagamentoDivida = {
  id: "p1",
  debt_id: "emprestimo",
  amount: 512.3,
  date: "2026-09-04",
  installment_number: 1,
  notes: null,
  transaction_id: "t1",
  account_id: "nubank",
};

describe("valores de uma dívida", () => {
  it("restante, total e quanto já foi pago", () => {
    expect(totalDivida(emprestimo)).toBe(6147.6);
    expect(totalDivida(notebook)).toBe(2400);
    expect(restante(emprestimo)).toBe(4610.7);
    expect(restante(moto)).toBe(16557.6);
    expect(Math.round(pctPago(emprestimo))).toBe(25);
  });

  it("restante nunca fica negativo e pago acima do total para em 100%", () => {
    const passou = { ...notebook, amount_paid: 2500 };
    expect(restante(passou)).toBe(0);
    expect(pctPago(passou)).toBe(100);
    expect(pctPago({ ...notebook, original_amount: 0, amount_paid: 0 })).toBe(0);
  });
});

describe("datas das parcelas", () => {
  it("parcela k vence em início + k meses", () => {
    expect(vencimentoParcela(emprestimo, 4)).toBe("2026-12-05");
    expect(vencimentoParcela(moto, 13)).toBe("2026-12-28");
  });

  it("somar meses cai no último dia quando o dia não existe", () => {
    expect(somarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(somarMeses("2027-01-05", -1)).toBe("2026-12-05");
    expect(somarMeses("2026-12-21", 6)).toBe("2027-06-21");
  });
});

describe("situação", () => {
  it("atrasada é a ativa com restante e vencimento antes de hoje", () => {
    expect(atrasada(emprestimo, HOJE)).toBe(true);
    expect(atrasada(moto, HOJE)).toBe(false);
    expect(atrasada({ ...emprestimo, status: "renegotiated" }, HOJE)).toBe(false);
    expect(atrasada({ ...notebook, due_date: "2026-12-01", amount_paid: 2400 }, HOJE)).toBe(false);
  });

  it("próxima parcela", () => {
    expect(proximaParcela(emprestimo)).toEqual({ numero: 4, valor: 512.3, vence: "2026-12-05" });
    expect(proximaParcela(notebook)).toEqual({ numero: null, valor: 1600, vence: "2027-01-10" });
    expect(proximaParcela(quitada)).toBeNull();
    expect(proximaParcela({ ...emprestimo, status: "renegotiated" })).toBeNull();
  });

  it("a última parcela vale o restante quando ele é menor", () => {
    const quase = { ...emprestimo, installments_paid: 11, amount_paid: 5635.3 };
    expect(proximaParcela(quase)).toEqual({ numero: 12, valor: 512.3, vence: "2027-08-05" });
    const sobra = { ...emprestimo, installments_paid: 11, amount_paid: 5700 };
    expect(proximaParcela(sobra)?.valor).toBe(447.6);
  });

  it("grupos da lista", () => {
    expect(grupoDaDivida(emprestimo, HOJE)).toBe("atrasadas");
    expect(grupoDaDivida(moto, HOJE)).toBe("proximos");
    expect(grupoDaDivida(notebook, HOJE)).toBe("proximos");
    expect(grupoDaDivida(rafael, HOJE)).toBe("depois");
    expect(grupoDaDivida({ ...rafael, due_date: null }, HOJE)).toBe("depois");
    expect(grupoDaDivida({ ...notebook, due_date: "2027-01-20" }, HOJE)).toBe("proximos");
    expect(grupoDaDivida({ ...notebook, due_date: "2027-01-21" }, HOJE)).toBe("depois");
    expect(grupoDaDivida(quitada, HOJE)).toBe("encerradas");
    expect(grupoDaDivida({ ...moto, status: "renegotiated" }, HOJE)).toBe("encerradas");
  });
});

describe("resumo da lista", () => {
  it("eu devo, me devem, saldo e o próximo vencimento", () => {
    expect(resumoDividas([emprestimo, moto, notebook, rafael, quitada], HOJE)).toMatchObject({
      euDevo: 22768.3,
      euDevoQtd: 3,
      atrasadas: 1,
      meDevem: 1000,
      pessoas: 1,
      saldo: -21768.3,
      proximo: { valor: 689.9, vence: "2026-12-28", dias: 7 },
    });
    expect(resumoDividas([emprestimo, moto], HOJE).proximo?.divida.id).toBe("moto");
  });

  it("renegociada não soma", () => {
    const r = resumoDividas([{ ...moto, status: "renegotiated" }, notebook], HOJE);
    expect(r.euDevo).toBe(1600);
    expect(r.euDevoQtd).toBe(1);
  });

  it("pessoas conta nomes diferentes", () => {
    const outro = { ...rafael, id: "r2", counterpart_name: " rafael " };
    const ana = { ...rafael, id: "r3", counterpart_name: "Ana" };
    expect(resumoDividas([rafael, outro, ana], HOJE).pessoas).toBe(2);
  });

  it("próximo vencimento olha a próxima parcela de hoje em diante, mesmo com uma atrasada", () => {
    expect(resumoDividas([emprestimo], HOJE).proximo).toMatchObject({ valor: 512.3, vence: "2027-01-05", dias: 15 });
    expect(resumoDividas([quitada], HOJE).proximo).toBeNull();
  });
});

describe("agrupar e ordenar", () => {
  it("separa nos grupos e ordena por vencimento", () => {
    const g = agrupar([rafael, notebook, quitada, moto, emprestimo], HOJE, "vencimento");
    expect(g.atrasadas.map((d) => d.id)).toEqual(["emprestimo"]);
    expect(g.proximos.map((d) => d.id)).toEqual(["moto", "notebook"]);
    expect(g.depois.map((d) => d.id)).toEqual(["rafael"]);
    expect(g.encerradas.map((d) => d.id)).toEqual(["quitada"]);
  });

  it("ordena por restante e por prioridade dentro do grupo", () => {
    expect(agrupar([notebook, moto], HOJE, "restante").proximos.map((d) => d.id)).toEqual(["moto", "notebook"]);
    const urgente = { ...notebook, priority: "urgent" as const };
    expect(agrupar([moto, urgente], HOJE, "prioridade").proximos.map((d) => d.id)).toEqual(["notebook", "moto"]);
  });
});

describe("parcelas", () => {
  it("uma linha por parcela, com situação e o pagamento", () => {
    const lista = parcelas(emprestimo, [pagamento1], HOJE);
    expect(lista).toHaveLength(12);
    expect(lista.slice(0, 3).map((p) => p.situacao)).toEqual(["paga", "paga", "paga"]);
    expect(lista[0].pagamento?.id).toBe("p1");
    expect(lista[1].pagamento).toBeNull();
    expect(lista[3]).toMatchObject({ numero: 4, situacao: "atrasada", vence: "2026-12-05", dias: -16 });
    expect(lista[4]).toMatchObject({ numero: 5, situacao: "a_vencer", vence: "2027-01-05", dias: 15, valor: 512.3 });
    expect(lista[11].vence).toBe("2027-08-05");
  });

  it("sem parcelas, a lista é vazia", () => {
    expect(parcelas(notebook, [], HOJE)).toEqual([]);
  });
});

describe("simular e renegociar", () => {
  it("simular quita em N meses", () => {
    expect(simular(4610.7, 800, HOJE)).toEqual({ meses: 6, ate: "jun/2027" });
    expect(simular(800, 800, HOJE)).toEqual({ meses: 1, ate: "jan/2027" });
    expect(simular(100, 0, HOJE)).toBeNull();
    expect(simular(0, 100, HOJE)).toBeNull();
  });

  it("a primeira parcela precisa cair no mesmo dia todo mês (início + 1 mês)", () => {
    expect(primeiraParcelaFixa("2027-01-05")).toBe(true);
    expect(primeiraParcelaFixa("2027-03-31")).toBe(false);
    expect(primeiraParcelaFixa("2027-03-29")).toBe(false);
    expect(primeiraParcelaFixa("2027-08-31")).toBe(true);
    expect(primeiraParcelaFixa("2028-03-29")).toBe(true);
  });

  it("prévia da renegociação", () => {
    expect(previaRenegociacao(4900, 10, "2027-01-05", 4610.7)).toEqual({ parcela: 490, ultima: "2027-10-05", diferenca: 289.3 });
    expect(previaRenegociacao(1000, 3, "2027-01-05", 1000)).toEqual({ parcela: 333.33, ultima: "2027-03-05", diferenca: -0.01 });
    expect(previaRenegociacao(1000, 1, "2027-01-05", 1200)).toEqual({ parcela: 1000, ultima: "2027-01-05", diferenca: -200 });
  });
});
