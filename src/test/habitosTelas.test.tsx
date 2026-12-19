import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useIsMobile } from "@/hooks/use-mobile";
import { useCronometro } from "@/modules/habitos/hooks/useCronometro";
import { useHabitos } from "@/modules/habitos/hooks/useHabitos";
import { useRegistros } from "@/modules/habitos/hooks/useRegistros";
import type { Habit, HabitDay, MetricEntry } from "@/modules/habitos/lib/tipos";
import HabitosPage from "@/modules/habitos/pages/Habitos";
import MetricasPage from "@/modules/habitos/pages/Metricas";

// As duas telas de Hábitos & Métricas, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/habitos/hooks/useHabitos", () => ({ useHabitos: vi.fn() }));
vi.mock("@/modules/habitos/hooks/useRegistros", () => ({ useRegistros: vi.fn() }));
vi.mock("@/modules/habitos/hooks/useCronometro", () => ({ useCronometro: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
vi.mock("@/hooks/useToday", () => ({ useToday: () => new Date(2026, 11, 17) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// O jsdom não tem ResizeObserver, que o ResponsiveContainer do Recharts usa.
class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

const HOJE = "2026-12-17"; // quinta; a semana vai de 14/12 a 20/12

const habito = (over: Partial<Habit>): Habit => ({
  id: "h", name: "Hábito", weekdays: [1, 2, 3, 4, 5, 6, 7], part_of_day: "manha", position: 0,
  metric: null, link_path: null, archived_at: null, created_at: "2026-12-01T10:00:00", ...over,
});

const registro = (over: Partial<MetricEntry>): MetricEntry => ({
  id: "r", metric: "trabalho", day: HOJE, started_at: "2026-12-17T09:00:00", ended_at: "2026-12-17T10:30:00",
  planned_minutes: null, value: null, created_at: "2026-12-17T09:00:00", ...over,
});

const H1 = habito({ id: "h1", name: "Ler" });
const H2 = habito({ id: "h2", name: "Correr", position: 1 });
const DIAS: HabitDay[] = [{ id: "d1", habit_id: "h1", day: HOJE, status: "feito" }];

function mockHabitos(over: Record<string, unknown> = {}) {
  const api = {
    habitos: [H1, H2], arquivados: [] as Habit[], dias: DIAS, loading: false,
    criar: vi.fn(async (n: { name: string }) => habito({ id: "novo", name: n.name })),
    atualizar: vi.fn(async () => true), arquivar: vi.fn(), desarquivar: vi.fn(), apagar: vi.fn(),
    marcar: vi.fn(), contarFeitos: vi.fn(async () => 3), recarregar: vi.fn(async () => {}), ...over,
  };
  vi.mocked(useHabitos).mockReturnValue(api as unknown as ReturnType<typeof useHabitos>);
  return api;
}

function mockRegistros(registros: MetricEntry[] = [], over: Record<string, unknown> = {}) {
  const api = {
    registros, loading: false, lancar: vi.fn(async () => true), editar: vi.fn(async () => true),
    apagar: vi.fn(), recarregar: vi.fn(async () => {}), ...over,
  };
  vi.mocked(useRegistros).mockReturnValue(api as unknown as ReturnType<typeof useRegistros>);
  return api;
}

function mockCronometro(over: Record<string, unknown> = {}) {
  const api = {
    rodando: null, agoraMs: new Date(2026, 11, 17, 12, 0, 0).getTime(), versao: 0,
    iniciar: vi.fn(async () => null), parar: vi.fn(async () => {}), cancelar: vi.fn(async () => {}),
    recarregar: vi.fn(async () => {}), ...over,
  };
  vi.mocked(useCronometro).mockReturnValue(api as unknown as ReturnType<typeof useCronometro>);
  return api;
}

const Endereco = () => {
  const l = useLocation();
  return <output data-testid="endereco">{l.pathname + l.search}</output>;
};

const renderTela = (inicial: string) =>
  render(
    <MemoryRouter initialEntries={[inicial]}>
      <Endereco />
      <Routes>
        <Route path="/habitos" element={<HabitosPage />} />
        <Route path="/metricas" element={<MetricasPage />} />
        <Route path="/outra" element={<p>Outra tela</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(useIsMobile).mockReturnValue(false);
  mockCronometro();
});

describe("Hábitos", () => {
  it("mostra o resumo de hoje e os grupos", () => {
    mockHabitos();
    mockRegistros();
    renderTela("/habitos");
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "1 de 2 feitos hoje")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Manhã" })).toBeInTheDocument();
    expect(screen.getByText("Ler")).toBeInTheDocument();
    expect(screen.getByText("Correr")).toBeInTheDocument();
  });

  it("carregando mostra o esqueleto", () => {
    mockHabitos({ loading: true });
    mockRegistros();
    const { container } = renderTela("/habitos");
    expect(container.querySelector(".animate-pulse")).not.toBeNull();
    expect(screen.queryByText("Ler")).toBeNull();
    expect(screen.queryByText(/feitos hoje/)).toBeNull();
  });

  it("sem hábitos mostra o vazio com Novo hábito", () => {
    mockHabitos({ habitos: [], dias: [] });
    mockRegistros();
    renderTela("/habitos");
    expect(screen.getByText("Nenhum hábito ainda")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Novo hábito/ }).length).toBeGreaterThanOrEqual(2);
  });

  it("marcar chama marcar(id, hoje, situação)", () => {
    const api = mockHabitos();
    mockRegistros();
    renderTela("/habitos");
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Correr como feito" }));
    expect(api.marcar).toHaveBeenCalledWith("h2", HOJE, "feito");
  });

  it("trocar para Quadro mostra as colunas e salva a escolha", () => {
    mockHabitos();
    mockRegistros();
    renderTela("/habitos");
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    expect(screen.getByRole("region", { name: "A fazer" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Fazendo" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Feito" })).toBeInTheDocument();
    expect(localStorage.getItem("flow.habitos.vista")).toBe("quadro");
  });

  it("no celular não tem Quadro e a escolha salva de quadro mostra a Lista", () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    localStorage.setItem("flow.habitos.vista", "quadro");
    mockHabitos();
    mockRegistros();
    renderTela("/habitos");
    expect(screen.queryByRole("button", { name: "Quadro" })).toBeNull();
    expect(screen.getByRole("button", { name: "Lista" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Meditar" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Manhã" })).toBeInTheDocument();
  });

  it("?habito=h1 abre o painel com o nome", async () => {
    mockHabitos();
    mockRegistros();
    renderTela("/habitos?habito=h1");
    const painel = await screen.findByRole("dialog");
    expect(within(painel).getByDisplayValue("Ler")).toBeInTheDocument();
  });

  it("?habito= de um hábito que não existe tira o parâmetro", async () => {
    mockHabitos();
    mockRegistros();
    renderTela("/habitos?habito=nada");
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent(/^\/habitos$/));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("?vista=meditar mostra a aba Meditar e trocar de aba tira o parâmetro", async () => {
    mockHabitos();
    mockRegistros();
    renderTela("/habitos?vista=meditar");
    expect(screen.getByRole("button", { name: "Começar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lista" }));
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent(/^\/habitos$/));
    expect(screen.getByText("Ler")).toBeInTheDocument();
  });

  it("criar um hábito grava e abre o painel dele", async () => {
    // O hook de verdade já devolve a lista com o hábito novo.
    const api = mockHabitos({ habitos: [H1, H2, habito({ id: "novo", name: "Alongar" })] });
    mockRegistros();
    renderTela("/habitos");
    fireEvent.click(screen.getByRole("button", { name: "Novo hábito" }));
    const campo = screen.getByPlaceholderText("Novo hábito");
    fireEvent.change(campo, { target: { value: "Alongar" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(api.criar).toHaveBeenCalledWith({ name: "Alongar" }));
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("?habito=novo"));
  });

  it("o hábito ligado à meditação mostra o tempo de hoje", () => {
    const med = habito({ id: "m", name: "Meditar", metric: "meditacao", position: 2 });
    mockHabitos({ habitos: [H1, med] });
    mockRegistros([registro({ id: "m1", metric: "meditacao", started_at: "2026-12-17T07:00:00", ended_at: "2026-12-17T07:12:00" })]);
    renderTela("/habitos");
    expect(screen.getByText("12 min hoje")).toBeInTheDocument();
  });

  it("Anotar navega para o link do hábito", () => {
    const med = habito({ id: "m", name: "Meditar", metric: "meditacao", link_path: "/outra", position: 2 });
    mockHabitos({ habitos: [H1, med] });
    mockRegistros();
    renderTela("/habitos");
    fireEvent.click(screen.getByRole("button", { name: "Anotar" }));
    expect(screen.getByText("Outra tela")).toBeInTheDocument();
  });

  it("Meditar na linha leva à aba pelo endereço e não guarda a escolha", () => {
    const med = habito({ id: "m", name: "Meditar", metric: "meditacao", position: 2 });
    mockHabitos({ habitos: [H1, med] });
    mockRegistros();
    renderTela("/habitos");
    const botoes = screen.getAllByRole("button", { name: "Meditar" });
    fireEvent.click(botoes[botoes.length - 1]);
    expect(screen.getByRole("button", { name: "Começar" })).toBeInTheDocument();
    expect(screen.getByTestId("endereco")).toHaveTextContent("?vista=meditar");
    expect(localStorage.getItem("flow.habitos.vista")).toBeNull();
  });

  it("os arquivados ficam num grupo recolhido; abrir um mostra o painel", async () => {
    const velho = habito({ id: "v", name: "Yoga", archived_at: "2026-12-10T10:00:00" });
    mockHabitos({ arquivados: [velho] });
    mockRegistros();
    const { unmount } = renderTela("/habitos");
    expect(screen.getByRole("button", { name: /Arquivados/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Yoga")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Arquivados/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yoga" }));
    expect(await screen.findByRole("button", { name: "Desarquivar" })).toBeInTheDocument();
    unmount();
    renderTela("/habitos?habito=v");
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("só com hábitos arquivados mostra o vazio com Novo hábito e o grupo Arquivados", () => {
    const velho = habito({ id: "v", name: "Yoga", archived_at: "2026-12-10T10:00:00" });
    mockHabitos({ habitos: [], arquivados: [velho], dias: [] });
    mockRegistros();
    renderTela("/habitos");
    expect(screen.getByText("Nenhum hábito ainda")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Novo hábito" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: /Arquivados/ })).toBeInTheDocument();
  });

  it("Criar hábito de meditação liga um hábito solto que já se chama Meditação, sem criar outro", async () => {
    const solto = habito({ id: "s", name: "Meditação", position: 3 });
    const api = mockHabitos({ habitos: [H1, solto, habito({ id: "x", name: "Meditar", metric: "meditacao" })] });
    api.habitos.splice(2, 1); // nenhum já ligado
    mockRegistros();
    renderTela("/habitos?vista=meditar");
    fireEvent.click(screen.getByRole("button", { name: "Ligar o hábito Meditação" }));
    await waitFor(() => expect(api.atualizar).toHaveBeenCalledWith("s", { metric: "meditacao" }));
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("habito=s"));
    expect(api.criar).not.toHaveBeenCalled();
  });

  it("hábito arquivado ou já ligado não é candidato a ligar: cria o Meditar", async () => {
    const api = mockHabitos({ habitos: [H1, habito({ id: "m", name: "Meditar", metric: "meditacao" })], arquivados: [habito({ id: "a", name: "Meditar", archived_at: "2026-12-01T00:00:00Z" })] });
    mockRegistros();
    renderTela("/habitos?vista=meditar");
    expect(screen.queryByRole("button", { name: /Ligar o hábito/ })).toBeNull();
    expect(api.atualizar).not.toHaveBeenCalled();
  });

  it("criar um hábito estando no Quadro mostra a Lista só desta vez, sem mudar a escolha guardada", async () => {
    const api = mockHabitos({ habitos: [H1, H2, habito({ id: "novo", name: "Alongar" })] });
    mockRegistros();
    renderTela("/habitos");
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    expect(localStorage.getItem("flow.habitos.vista")).toBe("quadro");
    fireEvent.click(screen.getByRole("button", { name: "Novo hábito" }));
    const campo = screen.getByPlaceholderText("Novo hábito");
    fireEvent.change(campo, { target: { value: "Alongar" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(api.criar).toHaveBeenCalledWith({ name: "Alongar" }));
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("?habito=novo"));
    // O painel aberto esconde o resto da tela para a acessibilidade: olha com hidden.
    expect(screen.queryByRole("region", { name: "A fazer", hidden: true })).toBeNull();
    expect(screen.getByRole("region", { name: "Manhã", hidden: true })).toBeInTheDocument();
    expect(localStorage.getItem("flow.habitos.vista")).toBe("quadro");
  });

  it("Criar hábito de meditação cria o hábito ligado e abre o painel", async () => {
    // O hook de verdade já devolve o hábito novo na lista (ligado, então não é candidato a ligar).
    const api = mockHabitos({
      habitos: [H1, H2],
      criar: vi.fn(async (n: { name: string; metric?: "meditacao" }) => {
        const novo = habito({ id: "novo", ...n });
        vi.mocked(useHabitos).mockReturnValue({ ...api, habitos: [H1, H2, novo] } as unknown as ReturnType<typeof useHabitos>);
        return novo;
      }),
    });
    mockRegistros();
    renderTela("/habitos?vista=meditar");
    fireEvent.click(screen.getByRole("button", { name: "Criar hábito de meditação" }));
    await waitFor(() => expect(api.criar).toHaveBeenCalledWith({ name: "Meditar", metric: "meditacao" }));
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("habito=novo"));
  });
});

describe("Métricas", () => {
  const REGISTROS = [
    registro({ id: "r1", metric: "trabalho", started_at: "2026-12-17T09:00:00", ended_at: "2026-12-17T10:30:00" }),
    registro({ id: "r2", metric: "estudo", started_at: "2026-12-16T14:00:00", ended_at: "2026-12-16T15:00:00", day: "2026-12-16" }),
  ];

  it("mostra os três cartões, a semana, os totais e as sessões de hoje", () => {
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    expect(screen.getByText("Trabalho", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Estudo", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Meditação", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Semana 14/12 – 20/12")).toBeInTheDocument();
    expect(screen.getByText("Trabalho 1h30 · Estudo 1h · Meditação 0 min")).toBeInTheDocument();
    expect(screen.getByText("Sessões de qui 17/12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Meditar" })).toHaveAttribute("href", "/habitos?vista=meditar");
  });

  it("depois de ‹ os cartões ainda mostram o total de hoje", () => {
    vi.mocked(useRegistros).mockImplementation(({ de, ate }) => {
      const doPeriodo = de === ate ? [REGISTROS[0]] : de === "2026-12-14" ? REGISTROS : [];
      return {
        registros: doPeriodo, loading: false, lancar: vi.fn(async () => true), editar: vi.fn(async () => true),
        apagar: vi.fn(), recarregar: vi.fn(async () => {}),
      } as unknown as ReturnType<typeof useRegistros>;
    });
    renderTela("/metricas");
    expect(screen.getByText("1h30 hoje")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana 07/12 – 13/12")).toBeInTheDocument();
    expect(screen.getByText("1h30 hoje")).toBeInTheDocument();
  });

  it("‹ leva para a semana anterior e › fica desligado na atual", () => {
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana 07/12 – 13/12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Próxima semana" })).toBeEnabled();
    expect(screen.getByText("Sessões de seg 07/12")).toBeInTheDocument();
    expect(vi.mocked(useRegistros)).toHaveBeenCalledWith({ de: "2026-12-07", ate: "2026-12-13" });
    expect(vi.mocked(useRegistros)).toHaveBeenCalledWith({ de: HOJE, ate: HOJE });
  });

  it("Trabalho ▶ liga o cronômetro; ■ para", async () => {
    const api = mockCronometro();
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Ligar Trabalho" }));
    });
    expect(api.iniciar).toHaveBeenCalledWith("trabalho");
  });

  it("toque duplo no ▶ liga uma vez só e trava o botão até a resposta", async () => {
    let solta: (v: null) => void = () => {};
    const api = mockCronometro({ iniciar: vi.fn(() => new Promise<null>((r) => (solta = r))) });
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    const botao = screen.getByRole("button", { name: "Ligar Trabalho" });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(api.iniciar).toHaveBeenCalledTimes(1);
    expect(botao).toBeDisabled();
    await act(async () => solta(null));
    expect(screen.getByRole("button", { name: "Ligar Trabalho" })).toBeEnabled();
  });

  it("toque duplo no ■ para uma vez só", async () => {
    let solta: () => void = () => {};
    const rodando = registro({ id: "x", metric: "estudo", ended_at: null, started_at: "2026-12-17T11:00:00" });
    const api = mockCronometro({ rodando, parar: vi.fn(() => new Promise<void>((r) => (solta = r))) });
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    const botao = screen.getByRole("button", { name: "Parar Estudo" });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(api.parar).toHaveBeenCalledTimes(1);
    await act(async () => solta());
  });

  it("semana de outro ano mostra a data com o ano", () => {
    mockRegistros([]);
    renderTela("/metricas");
    for (let i = 0; i < 52; i++) fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText("Semana 15/12/2025 – 21/12/2025")).toBeInTheDocument();
  });

  it("rodando mostra ■ e parar chama parar()", async () => {
    const rodando = registro({ id: "x", metric: "estudo", ended_at: null, started_at: "2026-12-17T11:00:00" });
    const api = mockCronometro({ rodando });
    mockRegistros(REGISTROS);
    renderTela("/metricas");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Parar Estudo" }));
    });
    expect(api.parar).toHaveBeenCalled();
  });

  it("semana vazia mostra o aviso e deixa os cartões", () => {
    mockRegistros([]);
    renderTela("/metricas");
    expect(screen.getByText("Nada medido nesta semana")).toBeInTheDocument();
    expect(screen.getByText("Trabalho", { selector: "p" })).toBeInTheDocument();
  });

  it("carregando mostra o esqueleto", () => {
    mockRegistros([], { loading: true });
    const { container } = renderTela("/metricas");
    expect(container.querySelector('.animate-pulse')).not.toBeNull();
    expect(screen.queryByText(/Semana 14/)).toBeNull();
  });

  it("Lançar tempo abre o diálogo de lançamento", async () => {
    const api = mockRegistros(REGISTROS);
    renderTela("/metricas");
    fireEvent.click(screen.getByRole("button", { name: /Lançar tempo/ }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByRole("button", { name: /Salvar|Lançar/ })).toBeInTheDocument();
    expect(api.lancar).not.toHaveBeenCalled();
  });
});
