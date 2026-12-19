import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AbaMeditar } from "@/modules/habitos/components/AbaMeditar";
import { SeloDoCronometro } from "@/modules/habitos/components/SeloDoCronometro";
import type { MetricEntry } from "@/modules/habitos/lib/tipos";

const m = vi.hoisted(() => ({
  estado: { rodando: null as unknown, agoraMs: 0 },
  iniciar: vi.fn(),
  parar: vi.fn(),
  cancelar: vi.fn(),
  tocarSino: vi.fn(),
  prepararSino: vi.fn(),
  vibrar: vi.fn(),
}));

vi.mock("@/modules/habitos/hooks/useCronometro", () => ({
  useCronometro: () => ({
    rodando: m.estado.rodando,
    agoraMs: m.estado.agoraMs,
    versao: 0,
    iniciar: m.iniciar,
    parar: m.parar,
    cancelar: m.cancelar,
    recarregar: vi.fn(),
  }),
}));
vi.mock("@/modules/habitos/lib/sino", () => ({ prepararSino: m.prepararSino, tocarSino: m.tocarSino, vibrar: m.vibrar }));

const AGORA = Date.parse("2026-12-18T12:00:00Z");
const HOJE = "2026-12-18";

const reg = (p: Partial<MetricEntry>, haSegundos: number): MetricEntry => ({
  id: "r1",
  metric: "meditacao",
  day: HOJE,
  started_at: new Date(AGORA - haSegundos * 1000).toISOString(),
  ended_at: null,
  planned_minutes: null,
  value: null,
  created_at: "2026-12-18T11:00:00Z",
  ...p,
});

const definir = (rodando: MetricEntry | null, agoraMs = AGORA) => {
  m.estado.rodando = rodando;
  m.estado.agoraMs = agoraMs;
};

const aba = (registros: MetricEntry[] = [], extra: Partial<Parameters<typeof AbaMeditar>[0]> = {}) => (
  <MemoryRouter>
    <AbaMeditar hoje={HOJE} registros={registros} temHabitoLigado onCriarHabito={() => {}} {...extra} />
  </MemoryRouter>
);
const selo = (compacto = false) => (
  <MemoryRouter>
    <SeloDoCronometro compacto={compacto} />
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  definir(null);
  m.parar.mockResolvedValue(undefined);
  m.iniciar.mockResolvedValue(null);
});

describe("AbaMeditar", () => {
  it("escolher 10 e Começar chama iniciar('meditacao', 10)", async () => {
    render(aba());
    fireEvent.click(screen.getByRole("button", { name: "10 min" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    });
    expect(m.iniciar).toHaveBeenCalledWith("meditacao", 10);
  });

  it("Começar prepara o sino no toque", async () => {
    render(aba());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    });
    expect(m.prepararSino).toHaveBeenCalledOnce();
  });

  it("Começar fica travado enquanto iniciar não volta (sem toque duplo)", async () => {
    let soltar: (v: null) => void = () => {};
    m.iniciar.mockReturnValue(new Promise<null>((r) => (soltar = r)));
    render(aba());
    const botao = screen.getByRole("button", { name: "Começar" });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(m.iniciar).toHaveBeenCalledOnce();
    expect(botao).toBeDisabled();
    await act(async () => soltar(null));
    expect(botao).toBeEnabled();
  });

  it("Livre começa sem tempo", async () => {
    render(aba());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    });
    expect(m.iniciar).toHaveBeenCalledWith("meditacao", null);
  });

  it("com outro cronômetro rodando, Começar continua ativo", () => {
    definir(reg({ metric: "estudo" }, 100));
    render(aba());
    expect(screen.getByRole("button", { name: "Começar" })).toBeEnabled();
  });

  it("meditação de 10 min rodando há 9:58 mostra 00:02", () => {
    definir(reg({ planned_minutes: 10 }, 598));
    render(aba());
    expect(screen.getByText("00:02")).toBeInTheDocument();
  });

  it("meditação livre conta para cima", () => {
    definir(reg({}, 125));
    render(aba());
    expect(screen.getByText("02:05")).toBeInTheDocument();
  });

  it("ao passar de zero toca o sino, vibra e para, uma vez só", () => {
    definir(reg({ planned_minutes: 10 }, 598));
    const { rerender } = render(aba());
    expect(m.tocarSino).not.toHaveBeenCalled();
    definir(reg({ planned_minutes: 10 }, 601), AGORA + 3000);
    rerender(aba());
    expect(m.tocarSino).toHaveBeenCalledOnce();
    expect(m.vibrar).toHaveBeenCalledOnce();
    expect(m.parar).toHaveBeenCalledOnce();
    definir(reg({ planned_minutes: 10 }, 601), AGORA + 4000);
    rerender(aba());
    definir(null);
    rerender(aba());
    expect(m.tocarSino).toHaveBeenCalledOnce();
    expect(m.parar).toHaveBeenCalledOnce();
  });

  it("destravar o celular bem depois do fim fecha mudo: sem sino nem vibração, mas para", () => {
    definir(reg({ planned_minutes: 10 }, 598));
    const { rerender } = render(aba());
    // O celular ficou bloqueado; ao destravar, já se passaram 2 minutos do fim.
    definir(reg({ planned_minutes: 10 }, 598), AGORA + 122_000);
    rerender(aba());
    expect(m.tocarSino).not.toHaveBeenCalled();
    expect(m.vibrar).not.toHaveBeenCalled();
    expect(m.parar).toHaveBeenCalledOnce();
  });

  it("os tempos têm rótulo curto, com min só para o leitor de tela e numa legenda", () => {
    render(aba());
    const grupo = screen.getByRole("group", { name: "Tempo da meditação" });
    expect(grupo).toHaveTextContent("Livre5 min10 min15 min20 min30 min");
    expect(screen.getByRole("button", { name: "5 min" })).toHaveTextContent(/^5/);
    expect(screen.getByText("minutos")).toBeInTheDocument();
  });

  it("o sino não toca quando a aba abre com a meditação já vencida", () => {
    definir(reg({ planned_minutes: 10 }, 700));
    const { rerender } = render(aba());
    definir(reg({ planned_minutes: 10 }, 700), AGORA + 1000);
    rerender(aba());
    expect(m.tocarSino).not.toHaveBeenCalled();
    expect(m.parar).not.toHaveBeenCalled();
  });

  describe("Wake Lock", () => {
    const solta = vi.fn().mockResolvedValue(undefined);
    const pede = vi.fn();
    beforeEach(() => {
      solta.mockClear();
      pede.mockReset().mockImplementation(() => Promise.resolve({ release: solta }));
      Object.defineProperty(navigator, "wakeLock", { value: { request: pede }, configurable: true });
    });
    afterEach(() => {
      Object.defineProperty(navigator, "wakeLock", { value: undefined, configurable: true });
    });

    it("pede a trava com tempo, e solta ao desmontar", async () => {
      definir(reg({ planned_minutes: 10 }, 100));
      const { unmount } = render(aba());
      await act(async () => {});
      expect(pede).toHaveBeenCalledWith("screen");
      unmount();
      expect(solta).toHaveBeenCalledOnce();
    });

    it("meditação livre não pede a trava", async () => {
      definir(reg({}, 100));
      render(aba());
      await act(async () => {});
      expect(pede).not.toHaveBeenCalled();
    });

    it("pede de novo quando a página volta a ficar visível", async () => {
      definir(reg({ planned_minutes: 10 }, 100));
      render(aba());
      await act(async () => {});
      expect(pede).toHaveBeenCalledOnce();
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(pede).toHaveBeenCalledTimes(2);
      expect(solta).toHaveBeenCalledOnce();
    });
  });

  it("Cancelar logo no começo (até 60 s) cancela direto", () => {
    definir(reg({ planned_minutes: 10 }, 30));
    render(aba());
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(m.cancelar).toHaveBeenCalledOnce();
    expect(screen.queryByText("Cancelar a meditação?")).toBeNull();
  });

  it("Cancelar depois de 60 s pede confirmação: Continuar meditando não cancela, Descartar cancela", async () => {
    definir(reg({ planned_minutes: 10 }, 100));
    render(aba());
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(await screen.findByText("Cancelar a meditação?")).toBeInTheDocument();
    expect(screen.getByText("O tempo não vai ser gravado.")).toBeInTheDocument();
    expect(m.cancelar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Continuar meditando" }));
    });
    expect(m.cancelar).not.toHaveBeenCalled();
    expect(screen.queryByText("Cancelar a meditação?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    });
    expect(m.cancelar).toHaveBeenCalledOnce();
  });

  it("Terminar chama parar", () => {
    definir(reg({ planned_minutes: 10 }, 100));
    render(aba());
    fireEvent.click(screen.getByRole("button", { name: "Terminar" }));
    expect(m.parar).toHaveBeenCalledOnce();
  });

  it("mostra Hoje e Semana", () => {
    const antes = reg({ id: "a", day: "2026-12-16", ended_at: "2026-12-16T10:00:00Z", started_at: "2026-12-16T09:00:00Z" }, 0);
    const hoje = reg({ id: "b", value: 12 }, 0);
    render(aba([antes, hoje]));
    expect(screen.getByText("Hoje 12 min · Semana 1h12")).toBeInTheDocument();
  });

  it("sem hábito ligado mostra o aviso e o botão chama onCriarHabito", () => {
    const onCriarHabito = vi.fn();
    render(aba([], { temHabitoLigado: false, onCriarHabito }));
    expect(screen.getByText("Ligue um hábito à meditação para ele ficar feito sozinho.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /hábito/i }));
    expect(onCriarHabito).toHaveBeenCalledOnce();
  });

  it("com um hábito solto para ligar, o botão diz qual", () => {
    render(aba([], { temHabitoLigado: false, nomeParaLigar: "Meditação" }));
    expect(screen.getByRole("button", { name: "Ligar o hábito Meditação" })).toBeInTheDocument();
  });

  it("com hábito ligado não mostra o aviso", () => {
    render(aba());
    expect(screen.queryByText(/Ligue um hábito/)).not.toBeInTheDocument();
  });
});

describe("SeloDoCronometro", () => {
  it("some sem rodando", () => {
    const { container } = render(selo());
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra Estudo e 42:10 e Parar chama parar", () => {
    definir(reg({ metric: "estudo" }, 42 * 60 + 10));
    render(selo());
    expect(screen.getByText("Estudo")).toBeInTheDocument();
    expect(screen.getByText("42:10")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/metricas");
    fireEvent.click(screen.getByRole("button", { name: "Parar o cronômetro" }));
    expect(m.parar).toHaveBeenCalledOnce();
  });

  it("a meditação leva a /habitos?vista=meditar", () => {
    definir(reg({}, 60));
    render(selo());
    expect(screen.getByRole("link")).toHaveAttribute("href", "/habitos?vista=meditar");
  });

  it("rodando há 13 h, o tempo fica em text-warning com o título", () => {
    definir(reg({ metric: "trabalho" }, 13 * 3600));
    render(selo());
    const tempo = screen.getByText("13:00:00");
    expect(tempo).toHaveClass("text-warning");
    expect(screen.getByTitle("Rodando há 13h: esqueceu ligado?")).toBeInTheDocument();
  });

  it("compacto esconde o nome, mantém o tempo, o botão de parar e o nome acessível do link", () => {
    definir(reg({ metric: "estudo" }, 42 * 60 + 10));
    render(selo(true));
    expect(screen.queryByText("Estudo")).not.toBeInTheDocument();
    expect(screen.getByText("42:10")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName("Estudo 42:10");
    fireEvent.click(screen.getByRole("button", { name: "Parar o cronômetro" }));
    expect(m.parar).toHaveBeenCalledOnce();
  });
});
