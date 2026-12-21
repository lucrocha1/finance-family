import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import type { Divida } from "@/modules/financas/lib/dividas";

// Tela Dívidas & Empréstimos (lista): docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md ("Telas").

const m = vi.hoisted(() => ({
  estado: null as unknown as Record<string, unknown>,
  recarregar: vi.fn(async () => {}),
  pagarDivida: vi.fn(async () => ({ id: "novo" })),
}));
vi.mock("@/modules/financas/hooks/useDividas", () => ({ useDividas: () => m.estado }));
vi.mock("@/modules/financas/lib/dividasBanco", () => ({
  pagarDivida: m.pagarDivida,
  desfazerPagamentoDivida: vi.fn(async () => ({})),
  renegociarDivida: vi.fn(async () => ({})),
  excluirDivida: vi.fn(async () => ({})),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "order", "update", "insert"]) q[k] = () => q;
  q.then = (r: (v: unknown) => void) => r({ data: [], error: null });
  return { supabase: { from: () => q, rpc: vi.fn() } };
});

import DebtsPage from "@/modules/financas/pages/Debts";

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
  has_installments: true,
  total_installments: 36,
  installments_paid: 12,
  installment_amount: 689.9,
  start_date: "2025-11-28",
  due_date: "2026-12-28",
};
const notebook: Divida = { ...base, id: "notebook", name: "Notebook com o Pedro", counterpart_name: "Pedro", original_amount: 2400, amount_paid: 800, due_date: "2027-01-10" };
const rafael: Divida = { ...base, id: "rafael", name: "Empréstimo pro Rafael", direction: "they_owe", counterpart_name: "Rafael", original_amount: 1500, amount_paid: 500, due_date: "2027-02-15" };
const quitada: Divida = { ...base, id: "quitada", name: "Celular", original_amount: 1200, amount_paid: 1200, status: "paid_off" };

const contas = [{ id: "nubank", name: "Nubank" }];

const montar = (dividas: Divida[], extra: Record<string, unknown> = {}) => {
  m.estado = { carregando: false, erro: false, dividas, contas, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter>
      <DebtsPage />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  m.recarregar.mockClear();
  m.pagarDivida.mockClear();
});

afterEach(() => vi.useRealTimers());

const todas = [emprestimo, moto, notebook, rafael, quitada];

describe("Dívidas (lista)", () => {
  it("mostra a descrição, o resumo e os grupos", () => {
    montar(todas);
    expect(screen.getByText("O que você deve e o que te devem, parcela por parcela.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nova dívida" })).toBeInTheDocument();
    expect(screen.getByText("R$ 22.768,30")).toBeInTheDocument();
    expect(screen.getByText("Atrasadas · 1")).toHaveClass("text-destructive");
    expect(screen.getByText("Próximos 30 dias · 2")).toBeInTheDocument();
    expect(screen.getByText("Depois · 1")).toBeInTheDocument();
    const encerradas = screen.getByRole("button", { name: "Quitadas e renegociadas · 1" });
    expect(encerradas).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Celular")).not.toBeInTheDocument();
    fireEvent.click(encerradas);
    expect(screen.getByText("Celular")).toBeInTheDocument();
    expect(screen.getByText(/aparece no extrato como pagamento de dívida, fora das despesas do mês/)).toBeInTheDocument();
  });

  it("a aba Me devem mostra só o que te devem", () => {
    montar(todas);
    fireEvent.click(screen.getByRole("button", { name: "Me devem" }));
    expect(screen.getByText("Empréstimo pro Rafael")).toBeInTheDocument();
    expect(screen.queryByText("Empréstimo pessoal")).not.toBeInTheDocument();
    expect(screen.queryByText("Financiamento da moto")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Eu devo" }));
    expect(screen.queryByText("Empréstimo pro Rafael")).not.toBeInTheDocument();
    expect(screen.getByText("Empréstimo pessoal")).toBeInTheDocument();
  });

  it("ordenar por prioridade", () => {
    montar([emprestimo, moto, { ...notebook, priority: "urgent" }, rafael, quitada]);
    const ordem = screen.getByLabelText("Ordenar");
    expect(within(ordem).getAllByRole("option").map((o) => o.textContent)).toEqual(["Vencimento mais próximo", "Maior restante", "Prioridade"]);
    const proximos = () => within(screen.getByRole("region", { name: "Próximos 30 dias" })).getAllByRole("link", { name: /^Abrir/ });
    expect(proximos().map((l) => l.getAttribute("aria-label"))).toEqual(["Abrir Financiamento da moto", "Abrir Notebook com o Pedro"]);
    fireEvent.change(ordem, { target: { value: "prioridade" } });
    expect(proximos()[0]).toHaveAttribute("aria-label", "Abrir Notebook com o Pedro");
  });

  it("Pagar abre a janela; registrar chama o banco e recarrega", async () => {
    montar(todas);
    const atrasadas = screen.getByRole("region", { name: "Atrasadas" });
    fireEvent.click(within(atrasadas).getByRole("button", { name: "Pagar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() =>
      expect(m.pagarDivida).toHaveBeenCalledWith({ debtId: "emprestimo", amount: 512.3, date: "2026-12-21", accountId: "nubank", installment: 4, notes: null }),
    );
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  }, 15000);

  it("sem dívidas, mostra o vazio com Nova dívida", () => {
    montar([]);
    expect(screen.getByText("Nenhuma dívida ou empréstimo")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nova dívida" })).toHaveLength(2);
  });

  it("carregando e erro", () => {
    const { unmount } = montar([], { carregando: true });
    expect(screen.queryByText("Nenhuma dívida ou empréstimo")).not.toBeInTheDocument();
    unmount();
    montar([], { erro: true });
    expect(screen.getByText("Não foi possível carregar as dívidas")).toBeInTheDocument();
  });
});
