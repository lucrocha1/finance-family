import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";

// Tela de um investimento: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Telas").

class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

const m = vi.hoisted(() => ({
  estado: null as unknown as Record<string, unknown>,
  recarregar: vi.fn(async () => {}),
  deleteMovementTx: vi.fn(async () => ({})),
  settleMovement: vi.fn(async () => ({})),
  deleteValue: vi.fn(async () => ({})),
}));
vi.mock("@/modules/financas/hooks/useInvestimentos", () => ({ useInvestimentos: () => m.estado }));
vi.mock("@/modules/financas/lib/invest", () => ({
  deleteMovementTx: m.deleteMovementTx,
  settleMovement: m.settleMovement,
  deleteValue: m.deleteValue,
  deleteInvestment: vi.fn(async () => ({})),
  setValues: vi.fn(async () => ({})),
  contribute: vi.fn(),
  redeem: vi.fn(),
  createRecurrence: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "order", "update"]) q[k] = () => q;
  q.then = (r: (v: unknown) => void) => r({ data: [], error: null });
  return { supabase: { from: () => q, rpc: vi.fn() } };
});

import { AporteRecorrenteCard } from "@/modules/financas/components/investimentos/AporteRecorrenteCard";
import { MetaCard } from "@/modules/financas/components/investimentos/MetaCard";
import { MovimentacoesLista } from "@/modules/financas/components/investimentos/MovimentacoesLista";
import { historico, type Investimento, type Movimento, type PontoValor, type Recorrencia } from "@/modules/financas/lib/carteira";
import InvestmentDetailPage from "@/modules/financas/pages/InvestmentDetail";

const HOJE = "2026-12-18";
const contas = [{ id: "nubank", name: "Nubank" }];
const tesouro: Investimento = {
  id: "t",
  name: "Tesouro Selic 2029",
  type: "fixed_income",
  institution: "Nubank",
  notes: "Reserva de emergência",
  target_value: 50000,
  target_date: "2028-12-31",
  created_at: "2026-01-15T10:00:00Z",
  amount_invested: 26204.3,
  current_value: 32418.55,
  unrealized_pnl: 6214.25,
  realized_gain_total: 1204.3,
};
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
const movimentos: Movimento[] = [
  mov("a0", "abertura", 29000, "2026-01-15"),
  mov("r1", "resgate", 5000, "2026-06-12", { invested_delta: 3795.7, realized_gain: 1204.3 }),
  mov("a1", "aporte", 1000, "2026-12-05", { descricao: "Aporte recorrente" }),
  mov("ag", "aporte", 1000, "2027-01-05", { consolidated: false, consolidado_em: null }),
];
const pontos: PontoValor[] = [
  { id: "p1", investment_id: "t", valor_em: "2026-11-30", valor: 31418.55, origem: "manual", updated_at: "2026-11-30T20:00:00Z", transaction_id: null },
  { id: "pr", investment_id: "t", valor_em: "2026-06-12", valor: 20000, origem: "resgate", updated_at: "2026-06-12T20:00:00Z", transaction_id: "tx-r1" },
];
const recorrencia: Recorrencia = { id: "r", investment_id: "t", account_id: "nubank", amount: 1000, day: 5, end_date: null, active: true, last_run: "2026-12-05" };

describe("MovimentacoesLista", () => {
  const lista = () => {
    const props = {
      itens: historico(movimentos, pontos),
      contas,
      onDesfazer: vi.fn(async () => true),
      onConfirmar: vi.fn(async () => true),
      onCancelar: vi.fn(async () => true),
      onApagar: vi.fn(async () => true),
    };
    render(<MovimentacoesLista {...props} />);
    return props;
  };
  const confirmar = async (titulo: string, texto: string, acao: string) => {
    const alerta = await screen.findByRole("alertdialog");
    expect(within(alerta).getByText(titulo)).toBeInTheDocument();
    expect(within(alerta).getByText(texto)).toBeInTheDocument();
    fireEvent.click(within(alerta).getByRole("button", { name: acao }));
  };

  it("desfazer aporte pede confirmação com o efeito", async () => {
    const p = lista();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer o aporte de 05/12/2026" }));
    await confirmar("Desfazer o aporte de R$ 1.000,00 de 05/12/2026?", "O dinheiro volta para a conta Nubank e sai do investido.", "Desfazer");
    await waitFor(() => expect(p.onDesfazer).toHaveBeenCalledWith(movimentos[2]));
  });
  it("desfazer resgate", async () => {
    const p = lista();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer o resgate de 12/06/2026" }));
    await confirmar("Desfazer o resgate de R$ 5.000,00 de 12/06/2026?", "O dinheiro sai da conta Nubank e volta para o investimento.", "Desfazer");
    await waitFor(() => expect(p.onDesfazer).toHaveBeenCalledWith(movimentos[1]));
  });
  it("aporte agendado: confirmar e cancelar", async () => {
    const p = lista();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar o aporte de 05/01/2027" }));
    await confirmar("Confirmar o aporte de R$ 1.000,00?", "Sai da conta Nubank hoje.", "Confirmar aporte");
    await waitFor(() => expect(p.onConfirmar).toHaveBeenCalledWith(movimentos[3]));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar o aporte de 05/01/2027" }));
    await confirmar("Cancelar o aporte agendado de R$ 1.000,00 para 05/01/2027?", "Nada saiu da conta ainda.", "Cancelar aporte");
    await waitFor(() => expect(p.onCancelar).toHaveBeenCalledWith(movimentos[3]));
  });
  it("apagar um valor digitado; o do resgate e a abertura não têm ação", async () => {
    const p = lista();
    fireEvent.click(screen.getByRole("button", { name: "Apagar o valor de 30/11/2026" }));
    await confirmar("Apagar o valor de R$ 31.418,55 de 30/11/2026?", "Ele sai do gráfico; o valor de hoje passa a vir do valor de 12/06/2026.", "Apagar valor");
    await waitFor(() => expect(p.onApagar).toHaveBeenCalledWith(pontos[0]));
    expect(screen.queryByRole("button", { name: /12\/06\/2026$/ , hidden: false })).toHaveAccessibleName("Desfazer o resgate de 12/06/2026");
    expect(screen.queryByRole("button", { name: /15\/01\/2026/ })).not.toBeInTheDocument();
  });
  it("apagar o único valor, ou um que não é o mais recente: o valor de hoje não muda", async () => {
    const so = [pontos[0]];
    render(<MovimentacoesLista itens={historico(movimentos, so)} contas={contas} onDesfazer={vi.fn()} onConfirmar={vi.fn()} onCancelar={vi.fn()} onApagar={vi.fn(async () => true)} />);
    fireEvent.click(screen.getByRole("button", { name: "Apagar o valor de 30/11/2026" }));
    expect(within(await screen.findByRole("alertdialog")).getByText("Ele sai do gráfico; o valor de hoje não muda.")).toBeInTheDocument();
  });
  it("o aporte da regra aparece como aporte recorrente; filtro de valores", () => {
    lista();
    expect(screen.getByText(/aporte recorrente/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Valores" }));
    expect(screen.queryByText("Aporte")).not.toBeInTheDocument();
    expect(screen.getAllByText(/Valor/).length).toBeGreaterThan(0);
  });
  it("10 por vez, com Ver mais", () => {
    const muitos = Array.from({ length: 12 }, (_, i) => mov(`x${i}`, "aporte", 10, `2026-0${(i % 9) + 1}-1${i % 9}`));
    render(<MovimentacoesLista itens={historico(muitos, [])} contas={contas} onDesfazer={vi.fn()} onConfirmar={vi.fn()} onCancelar={vi.fn()} onApagar={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: /^Desfazer o aporte/ })).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Ver mais" }));
    expect(screen.getAllByRole("button", { name: /^Desfazer o aporte/ })).toHaveLength(12);
  });
});

describe("AporteRecorrenteCard", () => {
  it("valor, dia, conta e o próximo; parar pede confirmação; editar chama com os campos", async () => {
    const onParar = vi.fn(async () => true);
    const onEditar = vi.fn(async () => true);
    render(<AporteRecorrenteCard recorrencias={[recorrencia]} contas={contas} hojeIso={HOJE} onEditar={onEditar} onParar={onParar} />);
    expect(screen.getByText("R$ 1.000,00")).toBeInTheDocument();
    expect(screen.getByText("todo dia 5")).toBeInTheDocument();
    expect(screen.getByText("sai da conta Nubank · próximo em 05/01/2027")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Parar" }));
    const alerta = await screen.findByRole("alertdialog");
    expect(within(alerta).getByText("Parar não desfaz os aportes já feitos.")).toBeInTheDocument();
    fireEvent.click(within(alerta).getByRole("button", { name: "Parar aporte" }));
    await waitFor(() => expect(onParar).toHaveBeenCalledWith("r"));
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    fireEvent.change(await screen.findByLabelText("Valor por mês"), { target: { value: "150000" } });
    fireEvent.change(screen.getByLabelText("Dia do mês"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onEditar).toHaveBeenCalledWith("r", { amount: 1500, day: 10, account_id: "nubank" }));
  });
});

it("MetaCard: quanto falta e por mês até a data", () => {
  render(<MetaCard valor={32418.55} meta={50000} data="2028-12-31" hojeIso={HOJE} />);
  expect(screen.getByText("R$ 50.000,00")).toBeInTheDocument();
  expect(screen.getByText("até 12/2028")).toBeInTheDocument();
  expect(screen.getByText("65%")).toBeInTheDocument();
  expect(screen.getByText("faltam R$ 17.581,45 · cerca de R$ 733 por mês até lá")).toBeInTheDocument();
});

describe("InvestmentDetail", () => {
  const abrir = (id = "t") =>
    render(
      <MemoryRouter initialEntries={[`/investments/${id}`]}>
        <Routes>
          <Route path="/investments/:id" element={<InvestmentDetailPage />} />
          <Route path="/investments" element={<p>Lista</p>} />
        </Routes>
      </MemoryRouter>,
    );
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 12));
    m.estado = {
      carregando: false,
      erro: false,
      semPontos: false,
      investimentos: [tesouro],
      movimentos,
      pontos,
      fotos: [],
      recorrencias: [recorrencia],
      contas,
      planejados: [],
      recarregar: m.recarregar,
      pararRecorrencia: vi.fn(async () => true),
      editarRecorrencia: vi.fn(async () => true),
    };
    for (const f of [m.recarregar, m.deleteMovementTx, m.settleMovement, m.deleteValue]) f.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("cabeçalho, ações e resumo", () => {
    abrir();
    expect(screen.getByRole("link", { name: "Investimentos" })).toHaveAttribute("href", "/investments");
    expect(screen.getByRole("heading", { level: 2, name: "Tesouro Selic 2029" })).toBeInTheDocument();
    expect(screen.getByText("Renda fixa · Nubank · desde 15/01/2026")).toBeInTheDocument();
    for (const b of ["Aportar", "Resgatar", "Atualizar valor"]) expect(screen.getByRole("button", { name: b })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar investimento" })).toBeInTheDocument();
    expect(screen.getByText("atualizado 30/11 (há 18 dias), mais o aporte de 05/12")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s6\.214,25 em aberto e R\$\s1\.204,30 já resgatado/)).toBeInTheDocument();
    expect(screen.getByText(/Reserva de emergência/)).toBeInTheDocument();
  });
  it("desfazer chama o estorno do banco e recarrega", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer o aporte de 05/12/2026" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(m.deleteMovementTx).toHaveBeenCalledWith("tx-a1"));
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
  });
  it("confirmar o agendado e apagar um valor usam as funções do banco", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar o aporte de 05/01/2027" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Confirmar aporte" }));
    await waitFor(() => expect(m.settleMovement).toHaveBeenCalledWith("tx-ag"));
    fireEvent.click(screen.getByRole("button", { name: "Apagar o valor de 30/11/2026" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Apagar valor" }));
    await waitFor(() => expect(m.deleteValue).toHaveBeenCalledWith("p1"));
  });
  it("encerrado: Atualizar valor desabilitado", () => {
    m.estado = {
      ...m.estado,
      investimentos: [{ ...tesouro, current_value: 0, amount_invested: 0, unrealized_pnl: 0 }],
      movimentos: [mov("z0", "abertura", 1000, "2026-01-15"), mov("z1", "resgate", 1000, "2026-03-01")],
      pontos: [],
      recorrencias: [],
    };
    abrir();
    expect(screen.getByRole("button", { name: "Atualizar valor" })).toBeDisabled();
  });
  it("investimento que não existe", () => {
    abrir("nao-existe");
    expect(screen.getByText("Investimento não encontrado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Investimentos/ })).toHaveAttribute("href", "/investments");
  });
});
