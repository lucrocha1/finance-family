import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { vi } from "vitest";

import type { Divida, PagamentoDivida } from "@/modules/financas/lib/dividas";

// Tela de uma dívida: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md ("Telas").

const m = vi.hoisted(() => ({
  estado: null as unknown as Record<string, unknown>,
  recarregar: vi.fn(async () => {}),
  pagarDivida: vi.fn(async () => ({ id: "pg" })),
  desfazerPagamentoDivida: vi.fn(async () => ({})),
  renegociarDivida: vi.fn(async () => ({ id: "nova" })),
  excluirDivida: vi.fn(async () => ({})),
}));
vi.mock("@/modules/financas/hooks/useDividas", () => ({ useDivida: () => m.estado }));
vi.mock("@/modules/financas/lib/dividasBanco", () => ({
  pagarDivida: m.pagarDivida,
  desfazerPagamentoDivida: m.desfazerPagamentoDivida,
  renegociarDivida: m.renegociarDivida,
  excluirDivida: m.excluirDivida,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "order", "update", "insert"]) q[k] = () => q;
  q.then = (r: (v: unknown) => void) => r({ data: [], error: null });
  return { supabase: { from: () => q, rpc: vi.fn() } };
});

import DebtDetailPage from "@/modules/financas/pages/DebtDetail";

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

const Onde = () => <p data-testid="onde">{useLocation().pathname}</p>;

const montar = (extra: Record<string, unknown> = {}) => {
  m.estado = { carregando: false, erro: false, divida: emprestimo, pagamentos, contas, origem: null, sucessora: null, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter initialEntries={["/debts/emprestimo"]}>
      <Routes>
        <Route path="/debts/:id" element={<DebtDetailPage />} />
        <Route path="/debts" element={<p>Lista de dívidas</p>} />
      </Routes>
      <Onde />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  for (const f of [m.recarregar, m.pagarDivida, m.desfazerPagamentoDivida, m.renegociarDivida, m.excluirDivida]) f.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("Tela da dívida", () => {
  it("cabeçalho, aviso de atraso, resumo e as seções", () => {
    montar();
    expect(screen.getByRole("link", { name: "Dívidas & Empréstimos" })).toHaveAttribute("href", "/debts");
    expect(screen.getByRole("heading", { level: 2, name: "Empréstimo pessoal" })).toBeInTheDocument();
    expect(screen.getByText("Empréstimo · Banco Inter · você deve · desde 05/08/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar pagamento" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Renegociar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar dívida" })).toBeInTheDocument();
    const aviso = screen.getByRole("status", { name: "Atraso" });
    expect(aviso).toHaveTextContent("A parcela 4 venceu em 05/12/2026 (há 16 dias).");
    expect(within(aviso).getByRole("button", { name: "Pagar agora" })).toBeInTheDocument();
    const resumo = screen.getByRole("region", { name: "Resumo da dívida" });
    expect(within(resumo).getByText("R$ 4.610,70")).toBeInTheDocument();
    expect(within(resumo).getByText("25% pago")).toBeInTheDocument();
    expect(within(resumo).getByText("R$ 5.000,00 + juros R$ 1.049,20 + IOF R$ 98,40")).toBeInTheDocument();
    expect(within(resumo).getByText("3 de 12 parcelas")).toBeInTheDocument();
    for (const nome of ["Parcelas", "Condições", "Simular", "Pagamentos"]) expect(screen.getByRole("region", { name: nome })).toBeInTheDocument();
  });

  it("Pagar agora registra o pagamento da parcela atrasada", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Pagar agora" }));
    fireEvent.click(await screen.findByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() =>
      expect(m.pagarDivida).toHaveBeenCalledWith({ debtId: "emprestimo", amount: 512.3, date: "2026-12-21", accountId: "nubank", installment: 4, notes: null }),
    );
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  }, 15000);

  it("Desfazer chama o banco", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer o pagamento de 04/09/2026" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(m.desfazerPagamentoDivida).toHaveBeenCalledWith("p1"));
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  }, 15000);

  it("Renegociar cria a nova e leva até ela", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    const janela = await screen.findByRole("dialog");
    fireEvent.change(within(janela).getByLabelText("Novo total a pagar"), { target: { value: "R$ 4.900,00" } });
    fireEvent.change(within(janela).getByLabelText("Parcelas"), { target: { value: "10" } });
    fireEvent.change(within(janela).getByLabelText("Primeira parcela"), { target: { value: "2027-01-05" } });
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    await waitFor(() =>
      expect(m.renegociarDivida).toHaveBeenCalledWith({ debtId: "emprestimo", total: 4900, installments: 10, firstDue: "2027-01-05", interestRate: null }),
    );
    await waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent("/debts/nova"));
  }, 15000);

  it("renegociada: aviso com a nova e sem pagar nem renegociar", () => {
    const nova = { ...emprestimo, id: "nova", name: "Acordo Inter", renegotiated_from: "emprestimo", created_at: "2026-12-10T15:00:00Z" };
    montar({ divida: { ...emprestimo, status: "renegotiated" }, sucessora: nova });
    expect(screen.getByText(/Renegociada em 10\/12\/2026: continua em/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Acordo Inter" })).toHaveAttribute("href", "/debts/nova");
    expect(screen.queryByRole("button", { name: "Registrar pagamento" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Renegociar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Atraso" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
  });

  it("nascida de renegociação: aviso com a antiga e Editar travado", async () => {
    const velha = { ...emprestimo, id: "velha", name: "Cartão antigo", status: "renegotiated" as const };
    montar({ divida: { ...emprestimo, renegotiated_from: "velha" }, origem: velha });
    expect(screen.getByText(/Nasceu da renegociação de/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cartão antigo" })).toHaveAttribute("href", "/debts/velha");
    fireEvent.click(screen.getByRole("button", { name: "Editar dívida" }));
    expect(await screen.findByLabelText("Valor original")).toBeDisabled();
  }, 15000);

  it("Excluir (sem pagamentos) desfaz a renegociação e volta para a lista", async () => {
    const velha = { ...emprestimo, id: "velha", name: "Cartão antigo", status: "renegotiated" as const };
    montar({ divida: { ...emprestimo, renegotiated_from: "velha", amount_paid: 0, installments_paid: 0 }, origem: velha, pagamentos: [] });
    fireEvent.click(screen.getByRole("button", { name: "Editar dívida" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    expect(await screen.findByText("Excluir desfaz a renegociação: Cartão antigo volta a ficar em aberto.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Excluir dívida" }));
    await waitFor(() => expect(m.excluirDivida).toHaveBeenCalledWith("emprestimo"));
    await waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent(/^\/debts$/));
  }, 15000);

  it("com pagamentos, Excluir fica desabilitado", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Editar dívida" }));
    expect(await screen.findByRole("button", { name: "Excluir" })).toBeDisabled();
  }, 15000);

  it("o que me devem", () => {
    montar({ divida: { ...base, id: "rafael", name: "Empréstimo pro Rafael", direction: "they_owe", counterpart_name: "Rafael", original_amount: 1500, amount_paid: 500, start_date: "2026-10-01", due_date: "2027-02-15" }, pagamentos: [] });
    expect(screen.getByText("Me deve · Rafael · te deve · desde 01/10/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar recebimento" })).toBeInTheDocument();
    expect(screen.getByText("Vencimento")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Parcelas" })).not.toBeInTheDocument();
  });

  it("dívida que não existe", () => {
    montar({ divida: null });
    expect(screen.getByText("Dívida não encontrada")).toBeInTheDocument();
  });
});
