import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FotoValor, Investimento, Movimento, PontoValor } from "@/modules/financas/lib/carteira";
import type { Divida } from "@/modules/financas/lib/dividas";
import { aporteMedio, rendimentoCarteira } from "@/modules/financas/lib/ferramentasCarteira";

// Tela Ferramentas: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Tela").

type Estado = {
  carregando: boolean;
  erro: boolean;
  dividas: Divida[];
  investimentos: Investimento[];
  movimentos: Movimento[];
  pontos: PontoValor[] | null;
  fotos: FotoValor[] | null;
  recarregar: () => Promise<void>;
};
const m = vi.hoisted(() => ({
  estado: null as unknown as Estado,
  celular: false,
  recarregar: vi.fn(async () => {}),
}));

vi.mock("@/modules/financas/hooks/useFerramentas", () => ({ useFerramentas: () => m.estado }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => m.celular }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));

class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

import ToolsPage from "@/modules/financas/pages/Tools";

const HOJE = "2026-12-22";
const nbsp = (s: string) => s.replace(/\u00a0/g, " ");

const investimento: Investimento = {
  id: "i1",
  name: "CDB",
  type: "fixed_income",
  institution: null,
  notes: null,
  target_value: null,
  target_date: null,
  created_at: "2025-01-10T10:00:00Z",
  amount_invested: 11150,
  current_value: 12303.29,
  unrealized_pnl: 1153.29,
  realized_gain_total: 0,
};
const mov = (id: string, kind: Movimento["kind"], amount: number, date: string): Movimento => ({
  id,
  investment_id: "i1",
  kind,
  amount,
  invested_delta: amount,
  realized_gain: 0,
  date,
  consolidated: true,
  consolidado_em: `${date}T10:00:00Z`,
  transaction_id: null,
  account_id: null,
  descricao: null,
});
const movimentos = [mov("a0", "abertura", 10000, "2025-01-10"), mov("a1", "aporte", 1150, "2026-11-15")];
const fotos: FotoValor[] = [{ investment_id: "i1", snapshot_date: "2025-12-22", value: 10000 }];

const montar = (extra: Partial<Estado> = {}) => {
  m.estado = { carregando: false, erro: false, dividas: [], investimentos: [investimento], movimentos, pontos: [], fotos, recarregar: m.recarregar, ...extra };
  return render(
    <MemoryRouter>
      <ToolsPage />
    </MemoryRouter>,
  );
};
const aba = (nome: string) => screen.getByRole("button", { name: nome });
const taxa = () => screen.getByLabelText("Seu dinheiro rende") as HTMLInputElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 10, 0));
  localStorage.clear();
  m.celular = false;
  m.recarregar.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("Ferramentas", () => {
  it("carregando: só o esqueleto", () => {
    montar({ carregando: true });
    expect(screen.queryByText("Contas para decidir antes de gastar, partindo dos seus números.")).toBeNull();
    expect(screen.queryByRole("button", { name: "À vista ou parcelado" })).toBeNull();
  });

  it("descrição, abas e a aba guardada", () => {
    const { unmount } = montar();
    expect(screen.getByText("Contas para decidir antes de gastar, partindo dos seus números.")).toBeInTheDocument();
    expect(aba("À vista ou parcelado")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "À vista ou parcelado" })).toBeInTheDocument();
    fireEvent.click(aba("Quitar ou investir"));
    expect(localStorage.getItem("flow.ferramentas.aba")).toBe("quitar");
    expect(screen.getByRole("region", { name: "Quitar ou investir" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "À vista ou parcelado" })).toBeNull();
    unmount();
    montar();
    expect(aba("Quitar ou investir")).toHaveAttribute("aria-pressed", "true");
  });

  it("aba guardada estranha volta para a primeira", () => {
    localStorage.setItem("flow.ferramentas.aba", "lixo");
    montar();
    expect(aba("À vista ou parcelado")).toHaveAttribute("aria-pressed", "true");
  });

  it("no celular, as abas são curtas", () => {
    m.celular = true;
    montar();
    for (const nome of ["À vista?", "Quitar?", "Render"]) expect(aba(nome)).toBeInTheDocument();
  });

  it("a taxa começa em 10, guarda o que vale e ignora o inválido", () => {
    const { unmount } = montar();
    expect(taxa().value).toBe("10");
    fireEvent.change(taxa(), { target: { value: "12,5" } });
    expect(localStorage.getItem("flow.ferramentas.taxa")).toBe("12.5");
    fireEvent.change(taxa(), { target: { value: "abc" } });
    expect(localStorage.getItem("flow.ferramentas.taxa")).toBe("12.5");
    const resposta = within(screen.getByRole("region", { name: "À vista ou parcelado" })).getByRole("region", { name: "Resposta" });
    expect(resposta).toHaveTextContent("Digite quanto o seu dinheiro rende, de 0 a 100% ao ano.");
    unmount();
    montar();
    expect(taxa().value).toBe("12,5");
  });

  it("a sugestão sai da carteira e o Usar troca a taxa", () => {
    montar();
    const sugestao = rendimentoCarteira([investimento], movimentos, [], fotos, HOJE)!;
    const texto = `${(Math.round(sugestao.taxaAno * 1000) / 10).toFixed(1).replace(".", ",")}%`;
    expect(screen.getByRole("region", { name: "Quanto o seu dinheiro rende" })).toHaveTextContent(`Sua carteira rendeu ${texto} nos últimos 12 meses`);
    fireEvent.click(screen.getByRole("button", { name: `Usar ${texto}` }));
    expect(taxa().value).toBe(texto.replace("%", ""));
  });

  it("Quanto vai render vem com a carteira e o aporte médio", () => {
    montar();
    fireEvent.click(aba("Quanto vai render"));
    expect(nbsp((screen.getByLabelText("Hoje você tem") as HTMLInputElement).value)).toBe("R$ 12.303,29");
    const media = aporteMedio(movimentos, HOJE);
    expect(media).toBe(191.67);
    expect(nbsp((screen.getByLabelText("Põe por mês") as HTMLInputElement).value)).toBe("R$ 191,67");
  });

  it("trocar de aba não apaga o que foi digitado", () => {
    montar();
    fireEvent.click(aba("Quanto vai render"));
    fireEvent.change(screen.getByLabelText("Põe por mês"), { target: { value: "50000" } });
    fireEvent.click(aba("À vista ou parcelado"));
    fireEvent.click(aba("Quanto vai render"));
    expect(nbsp((screen.getByLabelText("Põe por mês") as HTMLInputElement).value)).toBe("R$ 500,00");
  });

  it("depois de um erro, a leitura que volta preenche a carteira", () => {
    localStorage.setItem("flow.ferramentas.aba", "render");
    const { rerender } = montar({ erro: true, investimentos: [], movimentos: [], pontos: null, fotos: null });
    expect((screen.getByLabelText("Hoje você tem") as HTMLInputElement).value).toBe("");
    m.estado = { ...m.estado, erro: false, investimentos: [investimento], movimentos, pontos: [], fotos };
    rerender(
      <MemoryRouter>
        <ToolsPage />
      </MemoryRouter>,
    );
    expect(nbsp((screen.getByLabelText("Hoje você tem") as HTMLInputElement).value)).toBe("R$ 12.303,29");
  });

  it("erro: o aviso, Tentar de novo e as contas continuam", () => {
    montar({ erro: true, investimentos: [], movimentos: [], pontos: null, fotos: null });
    expect(screen.getByText("Não deu para ler seus investimentos e dívidas. As contas funcionam com o que você digitar.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(m.recarregar).toHaveBeenCalled();
    expect(aba("À vista ou parcelado")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "À vista ou parcelado" })).toBeInTheDocument();
  });
});
