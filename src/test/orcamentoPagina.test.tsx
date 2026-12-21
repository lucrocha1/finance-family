import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mesDe } from "@/modules/financas/lib/agenda";
import type { DadosOrcamento } from "@/modules/financas/lib/orcamento";

import { HOJE, dados } from "./orcamentoFixture";

// Tela Orçamento: docs/superpowers/specs/2026-12-21-flow-financas-orcamento-design.md ("Telas").
const m = vi.hoisted(() => ({
  estado: null as unknown as { carregando: boolean; atualizando: boolean; erro: boolean; dados: DadosOrcamento; recarregar: () => Promise<void> },
  meses: [] as { inicio: string; fim: string }[],
  /** Mês dos dados carregados, quando diferente do pedido (carga em andamento ou falha). */
  mesCarregado: null as { inicio: string; fim: string } | null,
  recarregar: vi.fn(async () => {}),
  salvarLimite: vi.fn(async () => ({})),
  tirarLimite: vi.fn(async () => ({})),
  salvarGrupo: vi.fn(async () => ({}) as { error?: string; parcial?: boolean }),
  excluirGrupo: vi.fn(async () => ({})),
  erroToast: vi.fn(),
}));

vi.mock("@/modules/financas/hooks/useOrcamento", () => ({
  useOrcamento: (_u: string, mes: { inicio: string; fim: string }) => {
    m.meses.push(mes);
    return { ...m.estado, mesDosDados: m.mesCarregado ?? mes };
  },
}));
vi.mock("@/modules/financas/lib/orcamentoBanco", () => ({
  salvarLimite: m.salvarLimite,
  tirarLimite: m.tirarLimite,
  salvarGrupo: m.salvarGrupo,
  excluirGrupo: m.excluirGrupo,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: m.erroToast, success: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import BudgetPage from "@/modules/financas/pages/Budget";

const dez = mesDe(HOJE);

const montar = (d: DadosOrcamento = dados(), extra: Partial<typeof m.estado> = {}) => {
  m.estado = { carregando: false, atualizando: false, erro: false, dados: d, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter>
      <BudgetPage />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  m.meses.length = 0;
  m.mesCarregado = null;
  for (const f of [m.recarregar, m.salvarLimite, m.tirarLimite, m.salvarGrupo, m.excluirGrupo, m.erroToast]) f.mockClear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => vi.useRealTimers());

describe("Orçamento", () => {
  it("descrição, botões, resumo, mês e o pé", () => {
    montar();
    expect(screen.getByText("Quanto você pode gastar em cada categoria no mês, o que já saiu e o que ainda vai sair.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo grupo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo limite" })).toBeInTheDocument();
    expect(screen.getByText("R$ 5.300,00")).toBeInTheDocument();
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(screen.getByText("Com limite · 7")).toBeInTheDocument();
    expect(screen.getByText(/Já gasto: o que saiu da conta e as compras no cartão/)).toBeInTheDocument();
  });

  it("setas do mês e Este mês", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(screen.getByText("Janeiro de 2027")).toBeInTheDocument();
    expect(m.meses.at(-1)).toEqual({ inicio: "2027-01-01", fim: "2027-01-31" });
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getByText("Novembro de 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Este mês" }));
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
  });

  it("editar e tirar o limite de uma categoria", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Editar o limite de Mercado" }));
    expect(screen.getByRole("heading", { name: "Limite de Mercado" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Limite por mês"), { target: { value: "R$ 1.300,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    await waitFor(() => expect(m.salvarLimite).toHaveBeenCalledWith({ userId: "u1", categoryId: "mercado", amount: 1300, mes: dez, registroDoMes: null }));
    await waitFor(() => expect(m.recarregar).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Editar o limite de Mercado" }));
    fireEvent.click(screen.getByRole("button", { name: "Tirar o limite" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Tirar o limite" }));
    await waitFor(() => expect(m.tirarLimite).toHaveBeenCalledWith({ userId: "u1", categoryId: "mercado", mes: dez, registroDoMes: null }));
  });

  it("editar o grupo manda os membros de hoje; salvo em parte avisa", async () => {
    m.salvarGrupo.mockResolvedValueOnce({ error: "falhou", parcial: true });
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Editar o grupo Lazer & Cuidados" }));
    expect(screen.getByRole("heading", { name: "Editar grupo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar grupo" }));
    await waitFor(() =>
      expect(m.salvarGrupo).toHaveBeenCalledWith({
        userId: "u1",
        grupoId: "g1",
        nome: "Lazer & Cuidados",
        teto: 1000,
        mes: dez,
        tetoDoMes: null,
        categorias: ["lazer", "roupas", "cuidados"],
        membrosAtuais: dados().membros,
      }),
    );
    await waitFor(() => expect(m.erroToast).toHaveBeenCalledWith(expect.stringContaining("Nem todas as categorias foram salvas")));
    expect(m.recarregar).toHaveBeenCalled();
  });

  it("Definir limite e Definir teto", () => {
    const d = dados({ tetos: [{ id: "t1", group_id: "g1", amount: 1000, month: 10, year: 2026 }, { id: "t2", group_id: "g1", amount: 0, month: 12, year: 2026 }] });
    montar(d);
    const farmacia = screen.getByText("Farmácia").closest("[data-linha]") as HTMLElement;
    fireEvent.click(within(farmacia).getByRole("button", { name: "Definir limite" }));
    expect(screen.getByRole("heading", { name: "Limite de Farmácia" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Definir teto" }));
    expect(screen.getByRole("heading", { name: "Editar grupo" })).toBeInTheDocument();
  });

  it("Novo limite e Novo grupo", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Novo limite" }));
    expect(screen.getByRole("heading", { name: "Novo limite" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Novo grupo" }));
    expect(screen.getByRole("heading", { name: "Novo grupo" })).toBeInTheDocument();
  });

  it("mês passado: só de leitura", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getByText("Mês fechado: os limites mudam do mês atual em diante.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo limite" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo grupo" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Editar/ })).toBeNull();
  });

  it("sem limite e sem gasto: vazio com Novo limite", () => {
    montar(dados({ limites: [], grupos: [], tetos: [], membros: [], despesas: [], compromissosAbertos: [] }));
    expect(screen.getByText("Nenhum limite ainda")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Novo limite" }).length).toBeGreaterThanOrEqual(1);
  });

  it("erro ao carregar: o mês continua na tela, dá para tentar de novo e nada se edita", () => {
    montar(dados(), { erro: true });
    expect(screen.getByText("Não foi possível carregar o orçamento")).toBeInTheDocument();
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(m.recarregar).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Novo limite" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo grupo" })).toBeNull();
  });

  it("enquanto o mês pedido não carregou, nada se edita (os dados são de outro mês)", () => {
    m.mesCarregado = mesDe("2026-11-01");
    montar();
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo limite" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Editar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Definir limite" })).toBeNull();
  });
});
