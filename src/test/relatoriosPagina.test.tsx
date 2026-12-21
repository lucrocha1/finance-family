import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DadosRelatorios, Periodo } from "@/modules/financas/lib/relatorios";

import { dados } from "./relatoriosFixture";

// Tela Relatórios: docs/superpowers/specs/2026-12-21-flow-financas-relatorios-design.md ("Tela").
const m = vi.hoisted(() => ({
  estado: null as unknown as { carregando: boolean; atualizando: boolean; erro: boolean; dados: DadosRelatorios; recarregar: () => Promise<void> },
  periodos: [] as string[],
  periodoCarregado: null as string | null,
  celular: false,
  recarregar: vi.fn(async () => {}),
}));

vi.mock("@/modules/financas/hooks/useRelatorios", () => ({
  useRelatorios: (_u: string, periodo: Periodo) => {
    m.periodos.push(periodo);
    return { ...m.estado, periodoDosDados: m.periodoCarregado ?? periodo };
  },
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => m.celular }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

import ReportsPage from "@/modules/financas/pages/Reports";

const montar = (d: DadosRelatorios = dados(), extra: Partial<typeof m.estado> = {}) => {
  m.estado = { carregando: false, atualizando: false, erro: false, dados: d, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  m.periodos.length = 0;
  m.periodoCarregado = null;
  m.celular = false;
  m.recarregar.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("Relatórios", () => {
  it("descrição, período, as quatro seções e o pé", () => {
    montar();
    expect(screen.getByText("Como o seu dinheiro andou ao longo dos meses: o que sobrou, o que mudou e para onde foi.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Últimos 12 meses" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2025" })).toBeInTheDocument();
    expect(screen.getByText("R$ 82.900,00")).toBeInTheDocument();
    for (const t of ["Quanto sobrou em cada mês", "O que mudou", "Para onde foi o dinheiro", "Maiores gastos do período"]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
    expect(screen.getByText(/Entrou e saiu contam só o que já aconteceu/)).toBeInTheDocument();
  });

  it("trocar o período pede o novo ao hook; enquanto carrega, as contas são do anterior", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "2025" }));
    expect(m.periodos.at(-1)).toBe("anoAnterior");
    m.periodoCarregado = "12meses";
    fireEvent.click(screen.getByRole("button", { name: "2026" }));
    expect(m.periodos.at(-1)).toBe("ano");
    expect(screen.getByText("R$ 82.900,00")).toBeInTheDocument();
  });

  it("atualizando: a área fica apagada", () => {
    montar(dados(), { atualizando: true });
    expect(screen.getByText("Quanto sobrou em cada mês").closest("[data-relatorio]")).toHaveClass("opacity-60");
  });

  it("no celular o período diz 12 meses", () => {
    m.celular = true;
    montar();
    expect(screen.getByRole("button", { name: "12 meses" })).toBeInTheDocument();
  });

  it("período vazio", () => {
    montar({ lancamentos: [], pagamentosDeDivida: [] });
    expect(screen.getByText("Nada aconteceu neste período")).toBeInTheDocument();
    expect(screen.queryByText("Quanto sobrou em cada mês")).toBeNull();
  });

  it("erro: tentar de novo, com o período na tela", () => {
    montar(dados(), { erro: true });
    expect(screen.getByText("Não foi possível carregar os relatórios")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Últimos 12 meses" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(m.recarregar).toHaveBeenCalled();
  });
});
