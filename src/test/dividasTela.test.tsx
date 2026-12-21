import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { CondicoesCard } from "@/modules/financas/components/dividas/CondicoesCard";
import { DividaLinha } from "@/modules/financas/components/dividas/DividaLinha";
import { DividasResumo } from "@/modules/financas/components/dividas/DividasResumo";
import { PagamentosLista } from "@/modules/financas/components/dividas/PagamentosLista";
import { ParcelasLista } from "@/modules/financas/components/dividas/ParcelasLista";
import { SimularCard } from "@/modules/financas/components/dividas/SimularCard";
import { resumoDividas, type Divida, type PagamentoDivida } from "@/modules/financas/lib/dividas";

// As peças das telas de Dívidas, com os números do mockup (hoje 21/12/2026).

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
  description: "Contrato 4471.",
  type: "loan",
  counterpart_name: "Banco Inter",
  counterpart_type: "company",
  original_amount: 5000,
  total_with_interest: 6147.6,
  iof_amount: 98.4,
  amount_paid: 1536.9,
  has_interest: true,
  interest_rate: 2.49,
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
  name: "Financiamento da moto",
  type: "loan",
  counterpart_name: "Santander",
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

const notebook: Divida = { ...base, id: "notebook", name: "Notebook com o Pedro", counterpart_name: "Pedro", original_amount: 2400, amount_paid: 800, due_date: "2027-01-10" };
const rafael: Divida = {
  ...base,
  id: "rafael",
  name: "Empréstimo pro Rafael",
  direction: "they_owe",
  counterpart_name: "Rafael",
  original_amount: 1500,
  amount_paid: 500,
  due_date: "2027-02-15",
};
const quitada: Divida = { ...base, id: "quitada", name: "Celular", original_amount: 1200, amount_paid: 1200, status: "paid_off" };

const pag = (id: string, date: string, k: number, conta: string | null): PagamentoDivida => ({
  id,
  debt_id: "emprestimo",
  amount: 512.3,
  date,
  installment_number: k,
  notes: null,
  transaction_id: conta ? `t-${id}` : null,
  account_id: conta,
});
const pagamentos = [pag("p3", "2026-11-07", 3, null), pag("p2", "2026-10-05", 2, "nubank"), pag("p1", "2026-09-04", 1, "nubank")];
const contas = [{ id: "nubank", name: "Nubank" }];

const naRota = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("DividasResumo", () => {
  it("mostra eu devo, me devem, saldo e o próximo vencimento", () => {
    render(<DividasResumo resumo={resumoDividas([emprestimo, moto, notebook, rafael, quitada], HOJE)} />);
    expect(screen.getByText("R$ 22.768,30")).toBeInTheDocument();
    expect(screen.getByText(/3 dívidas/)).toBeInTheDocument();
    expect(screen.getByText("1 atrasada")).toHaveClass("text-destructive");
    expect(screen.getByText("R$ 1.000,00")).toBeInTheDocument();
    expect(screen.getByText("1 pessoa")).toBeInTheDocument();
    expect(screen.getByText("−R$ 21.768,30")).toHaveClass("text-destructive");
    expect(screen.getByText("R$ 689,90")).toBeInTheDocument();
    expect(screen.getByText("Financiamento da moto · 28/12 (em 7 dias)")).toBeInTheDocument();
  });

  it("sem nada a vencer, diz Nenhum", () => {
    render(<DividasResumo resumo={resumoDividas([quitada], HOJE)} />);
    expect(screen.getByText("Nenhum")).toBeInTheDocument();
    expect(screen.queryByText(/atrasada/)).not.toBeInTheDocument();
  });
});

describe("DividaLinha", () => {
  it("a parcelada atrasada, com prioridade alta", () => {
    const onPagar = vi.fn();
    naRota(<DividaLinha divida={emprestimo} hojeIso={HOJE} onPagar={onPagar} />);
    expect(screen.getByText("Empréstimo pessoal")).toBeInTheDocument();
    expect(screen.getByText("Empréstimo · Banco Inter")).toBeInTheDocument();
    expect(screen.getByText("Alta")).toHaveClass("text-warning");
    expect(screen.getByText("25% pago · R$ 1.536,90 de R$ 6.147,60")).toBeInTheDocument();
    expect(screen.getByText("R$ 4.610,70")).toBeInTheDocument();
    expect(screen.getByText("parcela 4/12 · R$ 512,30")).toBeInTheDocument();
    expect(screen.getByText("venceu 05/12 (há 16 dias)")).toHaveClass("text-destructive");
    fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(onPagar).toHaveBeenCalledWith(emprestimo);
    expect(screen.getByRole("link", { name: "Abrir Empréstimo pessoal" })).toHaveAttribute("href", "/debts/emprestimo");
  });

  it("o que me devem é Receber, e sem parcelas mostra só o valor", () => {
    naRota(<DividaLinha divida={rafael} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Receber" })).toBeInTheDocument();
    expect(screen.getByText("33% recebido · R$ 500,00 de R$ 1.500,00")).toBeInTheDocument();
    expect(screen.getByText("Me deve · Rafael")).toBeInTheDocument();
    expect(screen.getByText("vence 15/02/2027")).toBeInTheDocument();
  });

  it("sem parcelas, vence em poucos dias, prioridade média sem selo", () => {
    naRota(<DividaLinha divida={notebook} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.getByText("vence 10/01 (em 20 dias)")).not.toHaveClass("text-destructive");
    expect(screen.queryByText(/parcela/)).not.toBeInTheDocument();
    expect(screen.queryByText("Média")).not.toBeInTheDocument();
    expect(screen.getByText("Dívida · Pedro")).toBeInTheDocument();
  });

  it("quitada e renegociada não têm Pagar", () => {
    naRota(<DividaLinha divida={quitada} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.getByText("quitada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pagar" })).not.toBeInTheDocument();
  });

  it("renegociada", () => {
    naRota(<DividaLinha divida={{ ...moto, status: "renegotiated" }} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.getByText("renegociada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pagar" })).not.toBeInTheDocument();
  });
});

describe("ParcelasLista", () => {
  it("mostra 6 parcelas, a situação de cada uma e o Pagar só na próxima em aberto", () => {
    const onPagar = vi.fn();
    render(<ParcelasLista divida={emprestimo} pagamentos={pagamentos} contas={contas} hojeIso={HOJE} onPagar={onPagar} />);
    expect(screen.getByText("12 × R$ 512,30 · todo dia 5")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getAllByText("Paga")).toHaveLength(3);
    expect(screen.getByText("em 04/09 · Nubank")).toBeInTheDocument();
    expect(screen.getByText("em 07/11 · fora do app")).toBeInTheDocument();
    expect(screen.getByText("Atrasada")).toHaveClass("text-destructive");
    expect(screen.getByText("há 16 dias")).toBeInTheDocument();
    expect(screen.getByText("em 15 dias")).toBeInTheDocument();
    const pagar = screen.getAllByRole("button", { name: /Pagar/ });
    expect(pagar).toHaveLength(1);
    expect(within(screen.getAllByRole("listitem")[3]).getByRole("button", { name: /Pagar/ })).toBe(pagar[0]);
    fireEvent.click(pagar[0]);
    expect(onPagar).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver as 6 restantes, até 05/08/2027" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
  });

  it("longe do começo, mostra a partir das últimas pagas", () => {
    render(<ParcelasLista divida={moto} pagamentos={[]} contas={contas} hojeIso={HOJE} onPagar={vi.fn()} />);
    const linhas = screen.getAllByRole("listitem");
    expect(linhas).toHaveLength(6);
    expect(within(linhas[0]).getByText("10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver todas as 36 parcelas" })).toBeInTheDocument();
  });

  it("renegociada não tem Pagar", () => {
    render(<ParcelasLista divida={{ ...emprestimo, status: "renegotiated" }} pagamentos={pagamentos} contas={contas} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Pagar/ })).not.toBeInTheDocument();
  });
});

describe("PagamentosLista", () => {
  it("lista os pagamentos e desfaz com confirmação", async () => {
    const onDesfazer = vi.fn(async () => true);
    render(<PagamentosLista divida={emprestimo} pagamentos={pagamentos} contas={contas} onDesfazer={onDesfazer} />);
    expect(screen.getByText("3 pagamentos · R$ 1.536,90")).toBeInTheDocument();
    expect(screen.getByText("Parcela 3")).toBeInTheDocument();
    expect(screen.getAllByText("da conta Nubank")).toHaveLength(2);
    expect(screen.getByText("fora do app; não mexeu em conta")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Desfazer o pagamento de 07/11/2026" }));
    expect(await screen.findByText("Desfazer o pagamento de R$ 512,30 de 07/11/2026?")).toBeInTheDocument();
    expect(screen.getByText("A parcela reabre; nenhuma conta muda.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByText(/nenhuma conta muda/)).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Desfazer o pagamento de 04/09/2026" }));
    expect(await screen.findByText("O dinheiro volta para a conta Nubank e a parcela reabre.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(onDesfazer).toHaveBeenCalledWith(pagamentos[2]));
  });

  it("dívida renegociada não desfaz", () => {
    render(<PagamentosLista divida={{ ...emprestimo, status: "renegotiated" }} pagamentos={pagamentos} contas={contas} onDesfazer={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
  });

  it("recebimento sem parcela", () => {
    const r = { ...pag("r1", "2026-12-01", 1, "nubank"), installment_number: null, amount: 500 };
    render(<PagamentosLista divida={rafael} pagamentos={[r]} contas={contas} onDesfazer={vi.fn()} />);
    expect(screen.getByText("Recebimento")).toBeInTheDocument();
    expect(screen.getByText("para a conta Nubank")).toBeInTheDocument();
    expect(screen.getByText("1 recebimento · R$ 500,00")).toBeInTheDocument();
  });

  it("sem pagamentos", () => {
    render(<PagamentosLista divida={notebook} pagamentos={[]} contas={contas} onDesfazer={vi.fn()} />);
    expect(screen.getByText("Nenhum pagamento ainda.")).toBeInTheDocument();
  });
});

describe("CondicoesCard", () => {
  it("juros, parcelas, IOF, prioridade e a observação", () => {
    render(<CondicoesCard divida={emprestimo} />);
    expect(screen.getByText("2,49% a.m.")).toBeInTheDocument();
    expect(screen.getByText("iguais (Tabela Price)")).toBeInTheDocument();
    expect(screen.getByText("R$ 98,40")).toBeInTheDocument();
    expect(screen.getByText("Alta")).toHaveClass("text-warning");
    expect(screen.getByText("Contrato 4471.")).toBeInTheDocument();
  });

  it("sem juros", () => {
    render(<CondicoesCard divida={notebook} />);
    expect(screen.getByText("sem juros")).toBeInTheDocument();
    expect(screen.queryByText("IOF")).not.toBeInTheDocument();
    expect(screen.getByText("Média")).not.toHaveClass("text-warning");
  });
});

describe("SimularCard", () => {
  it("quita em N meses", () => {
    render(<SimularCard restante={4610.7} padrao={512.3} hojeIso={HOJE} />);
    fireEvent.change(screen.getByLabelText("Pagando por mês"), { target: { value: "R$ 800,00" } });
    expect(screen.getByRole("status")).toHaveTextContent("quita em 6 meses, em jun/2027");
  });

  it("sem valor, pede um", () => {
    render(<SimularCard restante={4610.7} padrao={0} hojeIso={HOJE} />);
    expect(screen.getByRole("status")).toHaveTextContent("Digite quanto dá para pagar por mês.");
  });
});
