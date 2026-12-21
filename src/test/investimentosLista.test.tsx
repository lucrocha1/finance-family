import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

// Tela Investimentos (lista): docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Telas").

class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

const m = vi.hoisted(() => ({
  estado: null as unknown as Record<string, unknown>,
  recarregar: vi.fn(async () => {}),
  setValues: vi.fn(async () => ({ gravados: 1 })),
  createInvestment: vi.fn(async () => ({ id: "novo" })),
  contribute: vi.fn(async () => ({})),
  deleteInvestment: vi.fn(async () => ({})),
}));
vi.mock("@/modules/financas/hooks/useInvestimentos", () => ({ useInvestimentos: () => m.estado }));
vi.mock("@/modules/financas/lib/invest", () => ({
  setValues: m.setValues,
  createInvestment: m.createInvestment,
  contribute: m.contribute,
  deleteInvestment: m.deleteInvestment,
  redeem: vi.fn(),
  createRecurrence: vi.fn(),
  runRecurrences: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const vazio = { data: [], error: null };
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "order", "delete", "in"]) q[k] = () => q;
  q.then = (r: (v: unknown) => void) => r(vazio);
  return { supabase: { from: () => q, rpc: vi.fn(async () => vazio) } };
});

import InvestmentsPage from "@/modules/financas/pages/Investments";
import type { Investimento, Movimento, PontoValor } from "@/modules/financas/lib/carteira";

const inv = (id: string, name: string, extra: Partial<Investimento> = {}): Investimento => ({
  id,
  name,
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
const abertura = (id: string, investment_id: string, amount: number): Movimento => ({
  id,
  investment_id,
  kind: "abertura",
  amount,
  invested_delta: amount,
  realized_gain: 0,
  date: "2026-01-15",
  consolidated: true,
  consolidado_em: "2026-01-15T10:00:00Z",
  transaction_id: null,
  account_id: null,
  descricao: null,
});
const ponto = (id: string, investment_id: string, valor_em: string, valor: number): PontoValor => ({
  id,
  investment_id,
  valor_em,
  valor,
  origem: "manual",
  updated_at: `${valor_em}T20:00:00Z`,
  transaction_id: null,
});

const base = () => ({
  carregando: false,
  erro: false,
  semPontos: false,
  investimentos: [
    inv("t", "Tesouro Selic 2029", { current_value: 32418.55, amount_invested: 30000 }),
    inv("p", "PETR4", { type: "stocks", current_value: 13486.2, amount_invested: 12000 }),
    inv("b", "Bitcoin", { type: "crypto", current_value: 5312.8, amount_invested: 6000 }),
    inv("z", "CDB antigo"),
  ],
  movimentos: [
    abertura("t0", "t", 30000),
    abertura("p0", "p", 12000),
    abertura("b0", "b", 6000),
    // O encerrado já teve movimento: entrou e saiu tudo.
    abertura("z0", "z", 1000),
    { ...abertura("z1", "z", 1000), kind: "resgate" as const, date: "2026-04-01" },
  ],
  pontos: [ponto("pt", "t", "2026-11-30", 32418.55), ponto("pp", "p", "2026-11-01", 13486.2)],
  fotos: [],
  recorrencias: [],
  contas: [{ id: "nubank", name: "Nubank" }],
  planejados: [
    { id: "pl1", kind: "investment", description: "Comprar IVVB11", amount: 2000, priority: "medium", target_date: null, notes: null },
    { id: "pl2", kind: "investment", description: "Reserva extra", amount: 5000, priority: "high", target_date: "2027-03-01", notes: null },
  ],
  recarregar: m.recarregar,
  pararRecorrencia: vi.fn(),
  editarRecorrencia: vi.fn(),
});

const abrir = () =>
  render(
    <MemoryRouter>
      <InvestmentsPage />
    </MemoryRouter>,
  );
const nomesNaLista = () =>
  within(screen.getByRole("region", { name: "Investimentos" }))
    .getAllByRole("link")
    .map((l) => l.textContent ?? "");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, 12));
  m.estado = base();
  for (const f of [m.recarregar, m.setValues, m.createInvestment, m.contribute, m.deleteInvestment]) f.mockClear();
});
afterEach(() => vi.useRealTimers());

it("topo: abas Atuais e Planejados, Atualizar valores e Novo investimento", () => {
  abrir();
  expect(screen.getByRole("button", { name: "Atuais" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /Planejados\s*2/ })).toBeInTheDocument();
  // O do topo; o segundo fica embaixo do gráfico enquanto o mês não foi conferido.
  const atualizar = screen.getAllByRole("button", { name: "Atualizar valores" });
  expect(atualizar).toHaveLength(2);
  expect(atualizar[0]).toBeEnabled();
  expect(screen.getByRole("button", { name: "Novo investimento" })).toBeEnabled();
});

it("resumo, por tipo e a lista por maior valor; ordenar por atualizado há mais tempo põe o sem ponto primeiro", () => {
  abrir();
  expect(screen.getByRole("region", { name: "Resumo dos investimentos" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Por tipo" })).toBeInTheDocument();
  expect(screen.getByText("3 investimentos", { selector: "h2" })).toBeInTheDocument();
  expect(nomesNaLista().map((t) => t.split(/Renda|Ações|Cripto/)[0])).toEqual(["Tesouro Selic 2029", "PETR4", "Bitcoin"]);
  fireEvent.change(screen.getByLabelText("Ordenar"), { target: { value: "atualizado" } });
  expect(nomesNaLista()[0]).toMatch(/^Bitcoin/);
});

it("encerrado vai para Encerrados, recolhido, fora da contagem", () => {
  abrir();
  const grupo = screen.getByRole("button", { name: /Encerrados · 1/ });
  expect(grupo).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("CDB antigo")).not.toBeInTheDocument();
  fireEvent.click(grupo);
  expect(screen.getByText("CDB antigo")).toBeInTheDocument();
});

it("sem a tabela de pontos: aviso no lugar do gráfico e os dois botões desabilitados", () => {
  m.estado = { ...base(), semPontos: true };
  abrir();
  expect(screen.getByText(/O histórico dos valores ainda não está no banco/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Atualizar valores" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Novo investimento" })).toBeDisabled();
});

it("sem investimento: estado vazio com Novo investimento", () => {
  m.estado = { ...base(), investimentos: [], movimentos: [], pontos: [] };
  abrir();
  expect(screen.getByText("Nenhum investimento")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Novo investimento" }).length).toBeGreaterThan(0);
});

it("atualizar valores grava pelo banco e recarrega", async () => {
  abrir();
  fireEvent.click(screen.getAllByRole("button", { name: "Atualizar valores" })[0]);
  fireEvent.change(await screen.findByLabelText("Valor de PETR4"), { target: { value: "1298000" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar 1 valor" }));
  await waitFor(() => expect(m.setValues).toHaveBeenCalledWith("2026-12-18", [{ investmentId: "p", valor: 12980 }]));
  await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
});

it("novo investimento já aplicado: cria pelo banco com a abertura", async () => {
  abrir();
  fireEvent.click(screen.getByRole("button", { name: "Novo investimento" }));
  fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "CDB Inter" } });
  fireEvent.change(screen.getByLabelText("Quanto aplicou"), { target: { value: "100000" } });
  fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
  await waitFor(() =>
    expect(m.createInvestment).toHaveBeenCalledWith(expect.objectContaining({ name: "CDB Inter", type: "fixed_income", aplicado: 1000, valeHoje: 1000, data: "2026-12-18" })),
  );
  expect(m.contribute).not.toHaveBeenCalled();
});

it("novo investimento saindo de uma conta: cria vazio e aporta", async () => {
  abrir();
  fireEvent.click(screen.getByRole("button", { name: "Novo investimento" }));
  fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "PETR4" } });
  fireEvent.click(screen.getByRole("button", { name: "Sai de uma conta agora" }));
  fireEvent.change(screen.getByLabelText("Valor do aporte"), { target: { value: "50000" } });
  fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
  await waitFor(() => expect(m.contribute).toHaveBeenCalledWith({ investmentId: "novo", accountId: "nubank", amount: 500, date: "2026-12-18" }));
  expect(m.createInvestment).toHaveBeenCalledWith(expect.objectContaining({ aplicado: 0, valeHoje: null }));
});

it("aporte recusado ao criar saindo de uma conta: desfaz o investimento vazio e a janela fica aberta", async () => {
  m.contribute.mockResolvedValueOnce({ error: "conta invalida ou nao e sua" });
  abrir();
  fireEvent.click(screen.getByRole("button", { name: "Novo investimento" }));
  fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "PETR4" } });
  fireEvent.click(screen.getByRole("button", { name: "Sai de uma conta agora" }));
  fireEvent.change(screen.getByLabelText("Valor do aporte"), { target: { value: "50000" } });
  fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
  await waitFor(() => expect(m.deleteInvestment).toHaveBeenCalledWith("novo"));
  expect(screen.getByRole("button", { name: "Criar investimento" })).toBeInTheDocument();
});

it("Planejados: a lista de hoje, com Agendar", () => {
  abrir();
  fireEvent.click(screen.getByRole("button", { name: /Planejados\s*2/ }));
  expect(screen.getByText("Comprar IVVB11")).toBeInTheDocument();
  expect(screen.getByText("Reserva extra")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Agendar" })).toHaveLength(2);
});
