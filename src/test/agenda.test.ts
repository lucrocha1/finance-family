import { describe, expect, it } from "vitest";

import {
  atrasado,
  diaEmSaoPaulo,
  gruposDaLista,
  itensDoDia,
  mesDe,
  montarItens,
  proximoVencimento,
  resumoDoMes,
  semanasDoMes,
} from "@/modules/financas/lib/agenda";

import { HOJE, compromisso, dados, divida, emprestimo, faturaAberta } from "./agendaFixture";

const dez = mesDe(HOJE);
const jan = mesDe("2027-01-01");
const itensDez = () => montarItens(dados(), HOJE, dez);

describe("mês", () => {
  it("mesDe dá o primeiro e o último dia", () => {
    expect(dez).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
    expect(mesDe("2027-02-10")).toEqual({ inicio: "2027-02-01", fim: "2027-02-28" });
  });

  it("semanas começam no domingo e cobrem o mês inteiro", () => {
    const semanas = semanasDoMes(dez);
    expect(semanas[0][0]).toEqual({ dia: "2026-11-29", doMes: false });
    expect(semanas[0][2]).toEqual({ dia: "2026-12-01", doMes: true });
    expect(semanas.at(-1)!.at(-1)).toEqual({ dia: "2027-01-02", doMes: false });
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas).toHaveLength(5);
  });

  it("o dia do pagamento é o de São Paulo", () => {
    expect(diaEmSaoPaulo("2026-12-22T02:00:00+00:00")).toBe("2026-12-21");
    expect(diaEmSaoPaulo("2026-12-10T15:00:00+00:00")).toBe("2026-12-10");
  });
});

describe("próximo da repetição", () => {
  it("mês no dia da repetição, limitado ao fim do mês", () => {
    expect(proximoVencimento({ due_date: "2026-12-21", recurrence: "monthly", recurrence_day: 21 })).toBe("2027-01-21");
    expect(proximoVencimento({ due_date: "2027-01-31", recurrence: "monthly", recurrence_day: 31 })).toBe("2027-02-28");
    expect(proximoVencimento({ due_date: "2027-02-28", recurrence: "monthly", recurrence_day: 31 })).toBe("2027-03-31");
    expect(proximoVencimento({ due_date: "2027-01-31", recurrence: "monthly", recurrence_day: null })).toBe("2027-02-28");
  });

  it("semana, ano e uma vez", () => {
    expect(proximoVencimento({ due_date: "2026-12-29", recurrence: "weekly", recurrence_day: 29 })).toBe("2027-01-05");
    expect(proximoVencimento({ due_date: "2028-02-29", recurrence: "yearly", recurrence_day: 29 })).toBe("2029-02-28");
    expect(proximoVencimento({ due_date: "2031-02-28", recurrence: "yearly", recurrence_day: 29 })).toBe("2032-02-29");
    expect(proximoVencimento({ due_date: "2026-12-21", recurrence: "once", recurrence_day: 21 })).toBeNull();
  });
});

describe("itens e resumo do mês (o mockup)", () => {
  it("resumo de dezembro", () => {
    expect(resumoDoMes(itensDez(), HOJE, dez)).toEqual({
      aPagar: 4900.17,
      aPagarQtd: 7,
      jaPago: 1919.9,
      aReceber: 1200,
      aReceberQtd: 1,
      jaRecebido: 6500,
      atrasados: { valor: 726.67, qtd: 2, diasMaisAntigo: 16 },
      proximos7: { valor: 1831.7, qtd: 4, ate: "2026-12-28" },
    });
  });

  it("grupos da lista", () => {
    const g = gruposDaLista(itensDez(), HOJE, dez);
    expect(g.atrasados.map((i) => i.nome)).toEqual(["Empréstimo pessoal", "Conta de luz"]);
    expect(g.hoje.map((i) => i.nome)).toEqual(["Freelance · Studio Ana", "Spotify"]);
    expect(g.proximos7.map((i) => i.origem)).toEqual(["compromisso", "fechamento", "aporte", "parcela"]);
    expect(g.depois.map((i) => i.nome)).toEqual(["Fatura do Nubank"]);
    expect(g.pagos.map((i) => i.nome)).toEqual(["Salário", "Internet", "Aluguel"]);
  });

  it("detalhe, ação e sentido de cada origem", () => {
    const itens = itensDez();
    const por = (nome: string) => itens.find((i) => i.nome === nome)!;
    expect(por("Spotify")).toMatchObject({ origem: "compromisso", detalhe: "compromisso · todo mês · Assinaturas", acao: "pagar_compromisso", sentido: "pagar", chave: "c:spotify" });
    expect(por("Internet")).toMatchObject({ pago: true, acao: "desfazer_compromisso", valor: 119.9 });
    expect(por("Salário")).toMatchObject({ sentido: "receber", pago: true });
    expect(por("Freelance · Studio Ana")).toMatchObject({ origem: "transacao", detalhe: "transação · a receber · Itaú", sentido: "receber", acao: "pagar_transacao" });
    expect(por("Conta de luz")).toMatchObject({ detalhe: "transação · Itaú", acao: "pagar_transacao" });
    expect(por("Aporte · Tesouro Selic")).toMatchObject({ origem: "aporte", detalhe: "aporte agendado", acao: "confirmar_aporte", sentido: "pagar" });
    expect(por("Financiamento da moto")).toMatchObject({ origem: "parcela", detalhe: "parcela 13/36", valor: 689.9, data: "2026-12-28", acao: "pagar_parcela", chave: "p:moto:13" });
    expect(por("Fatura do Nubank")).toMatchObject({ origem: "fatura", valor: 2341.8, data: "2026-12-30", acao: "ver_fatura" });
    expect(por("Fecha a fatura do Nubank")).toMatchObject({ origem: "fechamento", valor: 2341.8, data: "2026-12-23", acao: "ver_fatura" });
    expect(itens.some((i) => i.transacao?.id === "transferencia")).toBe(false);
  });

  it("compromisso uma vez sem categoria: só 'compromisso'", () => {
    const c = compromisso({ id: "c", description: "IPVA", amount: 900, due_date: "2026-12-29" });
    const [item] = montarItens(dados({ compromissos: [c], transacoes: [], dividas: [], cartoes: [] }), HOJE, dez);
    expect(item.detalhe).toBe("compromisso");
  });

  it("valor pago diferente do previsto: mostra e soma o pago", () => {
    const luzPaga = compromisso({ id: "lz", description: "Luz", amount: 200, due_date: "2026-12-12", is_paid: true, paid_amount: 231 });
    const itens = montarItens(dados({ compromissos: [luzPaga], transacoes: [], dividas: [], cartoes: [] }), HOJE, dez);
    expect(itens[0].valor).toBe(231);
    expect(resumoDoMes(itens, HOJE, dez).jaPago).toBe(231);
  });

  it("itensDoDia e atrasado", () => {
    const itens = itensDez();
    expect(itensDoDia(itens, "2026-12-21").map((i) => i.nome)).toEqual(["Freelance · Studio Ana", "Spotify"]);
    expect(atrasado(itens.find((i) => i.nome === "Conta de luz")!, HOJE)).toBe(true);
    expect(atrasado(itens.find((i) => i.nome === "Internet")!, HOJE)).toBe(false);
  });
});

describe("mês visto diferente do de hoje", () => {
  it("janeiro: atrasados continuam, hoje e próximos vazios, o resto em depois", () => {
    const itens = montarItens(dados(), HOJE, jan);
    const g = gruposDaLista(itens, HOJE, jan);
    expect(g.atrasados.map((i) => i.nome)).toEqual(["Empréstimo pessoal", "Conta de luz"]);
    expect(g.hoje).toEqual([]);
    expect(g.proximos7).toEqual([]);
    expect(g.depois.find((i) => i.chave === "p:emprestimo:5")?.data).toBe("2027-01-05");
    const r = resumoDoMes(itens, HOJE, jan);
    expect(r.aPagar).toBeGreaterThanOrEqual(512.3);
    expect(itens.filter((i) => i.chave === "p:emprestimo:5")).toHaveLength(1);
    expect(r.atrasados.qtd).toBe(2);
  });
});

describe("dívidas e faturas", () => {
  it("duas parcelas atrasadas: só a mais antiga tem Pagar", () => {
    const atrasada2 = { ...emprestimo, installments_paid: 2, amount_paid: 1024.6 };
    const itens = montarItens(dados({ compromissos: [], transacoes: [], dividas: [atrasada2], cartoes: [] }), HOJE, dez);
    const g = gruposDaLista(itens, HOJE, dez);
    expect(g.atrasados.map((i) => [i.chave, i.acao])).toEqual([
      ["p:emprestimo:3", "pagar_parcela"],
      ["p:emprestimo:4", "ver_divida"],
    ]);
  });

  it("me devem vira a receber; sem parcelas usa o restante no vencimento", () => {
    const rafael = divida({ id: "rafael", name: "Rafael", direction: "they_owe", original_amount: 1500, amount_paid: 500, due_date: "2026-12-27" });
    const [item] = montarItens(dados({ compromissos: [], transacoes: [], dividas: [rafael], cartoes: [] }), HOJE, dez);
    expect(item).toMatchObject({ sentido: "receber", valor: 1000, detalhe: "dívida", acao: "pagar_parcela", data: "2026-12-27" });
  });

  it("fatura vencida é atrasada com Pagar fatura; paga entra em pagos com o total", () => {
    const vencida = { ...faturaAberta, fechamento: "2026-11-23", vencimento: "2026-11-30", situacao: "vencida" as const, total: 800, pendente: 800 };
    const paga = { ...faturaAberta, fechamento: "2026-12-03", vencimento: "2026-12-10", situacao: "paga" as const, total: 300, pendente: 0 };
    const itens = montarItens(dados({ compromissos: [], transacoes: [], dividas: [], cartoes: [{ id: "k", name: "Inter", faturas: [vencida, paga] }] }), HOJE, dez);
    const g = gruposDaLista(itens, HOJE, dez);
    expect(g.atrasados).toEqual([expect.objectContaining({ nome: "Fatura do Inter", acao: "pagar_fatura", valor: 800 })]);
    expect(g.pagos).toEqual([expect.objectContaining({ nome: "Fatura do Inter", valor: 300, pago: true, acao: null })]);
  });
});
