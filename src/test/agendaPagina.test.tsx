import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DadosAgenda } from "@/modules/financas/lib/agenda";

import { HOJE, dados, emprestimo, faturaAberta, freelance } from "./agendaFixture";

// Tela Agenda de pagamentos: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md ("Telas").
const m = vi.hoisted(() => ({
  estado: null as unknown as { carregando: boolean; erro: boolean; dados: DadosAgenda; recarregar: () => Promise<void> },
  meses: [] as { inicio: string; fim: string }[],
  recarregar: vi.fn(async () => {}),
  pagarCompromisso: vi.fn(async () => ({ transacaoId: "tx" })),
  desfazerCompromisso: vi.fn(async () => ({})),
  salvarCompromisso: vi.fn(async () => ({})),
  excluirCompromisso: vi.fn(async () => ({})),
  marcarTransacaoPaga: vi.fn(async () => ({})),
  pagarDivida: vi.fn(async () => ({ id: "p" })),
}));

vi.mock("@/modules/financas/hooks/useAgenda", () => ({
  useAgenda: (_u: string, mes: { inicio: string; fim: string }) => {
    m.meses.push(mes);
    return m.estado;
  },
}));
vi.mock("@/modules/financas/lib/agendaBanco", () => ({
  pagarCompromisso: m.pagarCompromisso,
  desfazerCompromisso: m.desfazerCompromisso,
  salvarCompromisso: m.salvarCompromisso,
  excluirCompromisso: m.excluirCompromisso,
  marcarTransacaoPaga: m.marcarTransacaoPaga,
}));
vi.mock("@/modules/financas/lib/dividasBanco", () => ({
  pagarDivida: m.pagarDivida,
  desfazerPagamentoDivida: vi.fn(),
  renegociarDivida: vi.fn(),
  excluirDivida: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "in", "order", "update", "insert", "is", "like"]) q[k] = () => q;
  q.then = (r: (v: unknown) => void) => r({ data: [], error: null });
  return { supabase: { from: () => q, rpc: vi.fn(async () => ({ data: null, error: null })) } };
});

import SchedulePage from "@/modules/financas/pages/Schedule";

const Onde = () => {
  const l = useLocation();
  return <p data-testid="onde">{`${l.pathname}${l.search}`}</p>;
};

const montar = (d: DadosAgenda = dados(), rota = "/schedule", extra: Partial<typeof m.estado> = {}) => {
  m.estado = { carregando: false, erro: false, dados: d, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  );
};

const regiao = (nome: string | RegExp) => screen.getByRole("region", { name: nome });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  localStorage.clear();
  m.meses.length = 0;
  for (const f of [m.recarregar, m.pagarCompromisso, m.desfazerCompromisso, m.salvarCompromisso, m.excluirCompromisso, m.marcarTransacaoPaga, m.pagarDivida]) f.mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => vi.useRealTimers());

describe("Agenda de pagamentos", () => {
  it("descrição, resumo, mês e os painéis do calendário", () => {
    montar();
    expect(screen.getByText("Tudo o que vence no mês: contas, parcelas, faturas e o que você tem a receber.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo compromisso" })).toBeInTheDocument();
    expect(screen.getByText("R$ 4.900,17")).toBeInTheDocument();
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(within(regiao("Atrasados · 2")).getByText("R$ 726,67")).toBeInTheDocument();
    expect(within(regiao("Hoje · segunda, 21/12")).getByText("2 itens")).toBeInTheDocument();
    expect(screen.getByText(/Pagar um compromisso tira o dinheiro da conta escolhida/)).toBeInTheDocument();
  });

  it("escolher outro dia troca o painel; 'Ver o mês em lista' troca a vista e fica guardado", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "22 de dezembro" }));
    expect(within(regiao("Terça, 22/12")).getByText("Academia")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver o mês em lista" }));
    expect(screen.getByText("Hoje · 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "22 de dezembro" })).toBeNull();
    expect(localStorage.getItem("flow.agenda.vista")).toBe("lista");
  });

  it("setas do mês e Hoje", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(screen.getByText("Janeiro de 2027")).toBeInTheDocument();
    expect(m.meses.at(-1)).toEqual({ inicio: "2027-01-01", fim: "2027-01-31" });
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getByText("Novembro de 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hoje" }));
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(regiao("Hoje · segunda, 21/12")).toBeInTheDocument();
  });

  it("escolher um dia de fora do mês vai para o mês dele", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "2 de janeiro" }));
    expect(screen.getByText("Janeiro de 2027")).toBeInTheDocument();
    expect(regiao("Sábado, 02/01")).toBeInTheDocument();
    expect(m.meses.at(-1)).toEqual({ inicio: "2027-01-01", fim: "2027-01-31" });
  });

  it("?dia= abre no mês e no dia", () => {
    montar(dados(), "/schedule?dia=2027-01-05");
    expect(screen.getByText("Janeiro de 2027")).toBeInTheDocument();
    expect(regiao("Terça, 05/01")).toBeInTheDocument();
  });

  it("pagar um compromisso pela janela", async () => {
    montar();
    fireEvent.click(within(regiao("Hoje · segunda, 21/12")).getByRole("button", { name: "Pagar" }));
    expect(screen.getByRole("heading", { name: "Pagar compromisso" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() =>
      expect(m.pagarCompromisso).toHaveBeenCalledWith({ id: "spotify", amount: 21.9, date: HOJE, accountId: "nubank", categoryId: "assinaturas", notes: null }),
    );
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  });

  it("desfazer diz o que acontece com o dinheiro", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "10 de dezembro" }));
    fireEvent.click(within(regiao("Quinta, 10/12")).getByRole("button", { name: "Desfazer" }));
    const confirmar = await screen.findByRole("alertdialog");
    expect(within(confirmar).getByText("O dinheiro volta para a conta Nubank e a transação sai de Transações.")).toBeInTheDocument();
    fireEvent.click(within(confirmar).getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(m.desfazerCompromisso).toHaveBeenCalledWith("internet"));
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  });

  it("desfazer o pago fora do app: nenhuma conta muda", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "15 de dezembro" }));
    fireEvent.click(within(regiao("Terça, 15/12")).getByRole("button", { name: "Desfazer" }));
    expect(within(await screen.findByRole("alertdialog")).getByText("Nenhuma conta muda.")).toBeInTheDocument();
  });

  it("receber uma transação pendente", async () => {
    montar();
    fireEvent.click(within(regiao("Hoje · segunda, 21/12")).getByRole("button", { name: "Receber" }));
    await waitFor(() => expect(m.marcarTransacaoPaga).toHaveBeenCalledWith(freelance, HOJE));
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  });

  it("clique duplo em Receber não manda duas vezes", async () => {
    let soltar: (v: object) => void = () => {};
    m.marcarTransacaoPaga.mockImplementationOnce(() => new Promise((r) => (soltar = r)));
    montar();
    const botao = within(regiao("Hoje · segunda, 21/12")).getByRole("button", { name: "Receber" });
    fireEvent.click(botao);
    fireEvent.click(botao);
    soltar({});
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
    expect(m.marcarTransacaoPaga).toHaveBeenCalledTimes(1);
  });

  it("pagar a parcela abre a janela de Dívidas", async () => {
    montar();
    fireEvent.click(within(regiao("Atrasados · 2")).getAllByRole("button", { name: "Pagar" })[0]);
    expect(screen.getByRole("heading", { name: "Registrar pagamento" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() => expect(m.pagarDivida).toHaveBeenCalledWith(expect.objectContaining({ debtId: "emprestimo", amount: 512.3, installment: 4 })));
  });

  it("parcela que não é a próxima leva à dívida; fatura aberta leva ao cartão", () => {
    const { unmount } = montar(dados({ dividas: [{ ...emprestimo, installments_paid: 2, amount_paid: 1024.6 }] }));
    fireEvent.click(within(regiao("Atrasados · 3")).getByRole("button", { name: "Ver dívida" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/debts/emprestimo");
    unmount();
    montar();
    fireEvent.click(screen.getByRole("button", { name: "30 de dezembro" }));
    fireEvent.click(within(regiao("Quarta, 30/12")).getByRole("button", { name: "Ver fatura" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/cards/nubank-card");
  });

  it("fatura fechada abre a janela de Cartões", () => {
    const fechada = { ...faturaAberta, fechamento: "2026-12-15", vencimento: "2026-12-22", situacao: "a_pagar" as const };
    montar(dados({ cartoes: [{ id: "nubank-card", name: "Nubank", faturas: [fechada] }] }));
    fireEvent.click(screen.getByRole("button", { name: "22 de dezembro" }));
    fireEvent.click(within(regiao("Terça, 22/12")).getByRole("button", { name: "Pagar fatura" }));
    expect(screen.getByRole("heading", { name: "Pagar fatura · Nubank" })).toBeInTheDocument();
  });

  it("editar e criar compromisso", async () => {
    montar();
    fireEvent.click(within(regiao("Hoje · segunda, 21/12")).getByRole("button", { name: "Editar Spotify" }));
    expect(screen.getByRole("heading", { name: "Editar compromisso" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(m.salvarCompromisso).toHaveBeenCalledWith({
        id: "spotify",
        userId: "u1",
        description: "Spotify",
        amount: 21.9,
        dueDate: "2026-12-21",
        type: "payable",
        recurrence: "monthly",
        categoryId: "assinaturas",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Editar compromisso" })).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Novo compromisso" }));
    expect(screen.getByRole("heading", { name: "Novo compromisso" })).toBeInTheDocument();
  });

  it("erro ao carregar", () => {
    montar(dados(), "/schedule", { erro: true });
    expect(screen.getByText("Não foi possível carregar a agenda")).toBeInTheDocument();
  });
});
