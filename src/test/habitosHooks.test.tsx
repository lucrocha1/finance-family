import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";

type Chamada = { table: string; op: string; payload: unknown; options: unknown; filters: Record<string, unknown> };
type Resposta = { data?: unknown; error: unknown; count?: number };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; payload: unknown; options: unknown; filters: Record<string, unknown> }[],
  rows: {} as Record<string, Record<string, unknown>[]>,
  responder: null as null | ((c: { table: string; op: string; payload: unknown; options: unknown; filters: Record<string, unknown> }) => unknown),
  rpc: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());
const toastPlain = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const padrao = (c: Chamada): Resposta => {
    if (c.op === "select") return { data: db.rows[c.table] ?? [], error: null };
    return { data: null, error: null };
  };
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
            const c = chamada ?? { table, op: "select", payload: null, options: null, filters: {} };
            return Promise.resolve(db.responder?.(c) ?? padrao(c)).then(resolve, reject);
          };
        }
        return (...args: unknown[]) => {
          if (!chamada && ["select", "insert", "update", "delete", "upsert"].includes(prop)) {
            chamada = { table, op: prop, payload: args[0], options: args[1], filters: {} };
            db.calls.push(chamada);
          }
          if (chamada && ["eq", "is", "gte", "lte"].includes(prop)) chamada.filters[`${prop}:${args[0]}`] = args[1];
          return builder;
        };
      },
    });
    return builder;
  };
  return { supabase: { from: (table: string) => make(table), rpc: (...a: unknown[]) => db.rpc(...a) } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: Object.assign(toastPlain, { error: toastError, success: vi.fn() }) }));

import { CronometroProvider, useCronometro } from "@/modules/habitos/hooks/useCronometro";
import { useHabitos } from "@/modules/habitos/hooks/useHabitos";
import { useRegistros } from "@/modules/habitos/hooks/useRegistros";

const AGORA = new Date("2026-12-18T15:00:00.000Z");
const minAtras = (m: number) => new Date(AGORA.getTime() - m * 60_000).toISOString();
const registro = (extra: Record<string, unknown> = {}) => ({
  id: "r1", metric: "trabalho", day: "2026-12-18", started_at: minAtras(120), ended_at: null, planned_minutes: null, value: null,
  created_at: minAtras(120), ...extra,
});
const habito = (extra: Record<string, unknown> = {}) => ({
  id: "h1", name: "Ler", weekdays: [1, 2, 3, 4, 5, 6, 7], part_of_day: "manha", position: 0, metric: null, link_path: null,
  archived_at: null, created_at: "2026-12-01T00:00:00Z", ...extra,
});
const wrapper = ({ children }: { children: ReactNode }) => <CronometroProvider>{children}</CronometroProvider>;
const selects = (tabela: string) => db.calls.filter((c) => c.table === tabela && c.op === "select").length;
const updates = () => db.calls.filter((c) => c.table === "metric_entries" && c.op === "update");

// Só Date e o relógio de 1 s são falsos: promessas e waitFor seguem normais.
const relogioFalso = () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(AGORA);
};
const passar = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  db.calls = [];
  db.rows = { metric_entries: [], habits: [], habit_days: [] };
  db.responder = null;
  db.rpc.mockReset();
  toastError.mockClear();
  toastPlain.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("CronometroProvider", () => {
  it("o tempo vem do início", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(result.current.rodando?.id).toBe("r1");
    const inicio = new Date(result.current.rodando!.started_at!).getTime();
    expect((result.current.agoraMs - inicio) / 1000).toBe(7200);
    await passar(3000);
    expect((result.current.agoraMs - inicio) / 1000).toBe(7203);
  });

  it("relê quando o app volta a aparecer", async () => {
    relogioFalso();
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(selects("metric_entries")).toBe(1);
    // Outro aparelho começou uma sessão enquanto o app estava escondido.
    db.rows.metric_entries = [registro({ id: "r2", metric: "estudo" })];
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    try {
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        await vi.advanceTimersByTimeAsync(0);
      });
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
    expect(selects("metric_entries")).toBe(2);
    expect(result.current.rodando?.id).toBe("r2");
    expect(result.current.versao).toBe(1);
  });

  it("a releitura de foco ou visibilidade sobe a versão mesmo sem mudança; a leitura de abertura e recarregar() não", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => ({ c: useCronometro(), h: useHabitos() }), { wrapper });
    await passar(0);
    expect(result.current.c.versao).toBe(0);
    await act(async () => { await result.current.c.recarregar(); });
    expect(result.current.c.versao).toBe(0);
    const diasAntes = selects("habit_days");
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.c.versao).toBe(1);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    try {
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        await vi.advanceTimersByTimeAsync(0);
      });
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
    expect(result.current.c.versao).toBe(2);
    expect(result.current.c.rodando?.id).toBe("r1");
    // useHabitos relê as marcações a cada subida.
    await waitFor(() => expect(selects("habit_days")).toBeGreaterThanOrEqual(diasAntes + 2));
  });

  it("meditação vencida fecha no tempo escolhido", async () => {
    relogioFalso();
    const inicio = minAtras(30);
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: inicio, planned_minutes: 10 })];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(updates()[0].payload).toEqual({ ended_at: new Date(new Date(inicio).getTime() + 10 * 60_000).toISOString() });
    expect(updates()[0].filters).toMatchObject({ "eq:id": "r1", "is:ended_at": null });
    expect(result.current.rodando).toBeNull();
    expect(result.current.versao).toBe(1);
  });

  it("meditação que vence com o app aberto fecha uma vez só, no relógio de 1 s", async () => {
    relogioFalso();
    const inicio = new Date(AGORA.getTime() - 10 * 60_000 + 2500).toISOString();
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: inicio, planned_minutes: 10 })];
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: null, error: null }); });
    db.responder = (c) => (c.op === "update" ? segurada : undefined);
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(result.current.rodando?.id).toBe("r1");
    expect(updates()).toHaveLength(0);
    await passar(3000);
    expect(updates()).toHaveLength(1);
    await passar(3000);
    expect(updates()).toHaveLength(1);
    expect(updates()[0].payload).toEqual({ ended_at: new Date(new Date(inicio).getTime() + 10 * 60_000).toISOString() });
    await act(async () => { solta(); await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.rodando).toBeNull();
    expect(result.current.versao).toBe(1);
  });

  it("fechamento que falha tenta de novo na releitura, não no relógio", async () => {
    relogioFalso();
    const inicio = minAtras(30);
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: inicio, planned_minutes: 10 })];
    let falhar = true;
    db.responder = (c) => (c.op === "update" ? { data: null, error: falhar ? { message: "fora do ar" } : null } : undefined);
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
    expect(result.current.rodando?.id).toBe("r1");
    // O relógio não insiste a cada segundo.
    await passar(3000);
    expect(updates()).toHaveLength(1);
    // Voltando a olhar o app, tenta de novo e fecha.
    falhar = false;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(updates()).toHaveLength(2);
    expect(updates()[1].payload).toEqual(updates()[0].payload);
    expect(result.current.rodando).toBeNull();
  });

  it("depois de fechar a vencida na primeira leitura, a mudança seguinte sobe a versão", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: minAtras(30), planned_minutes: 10 })];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    expect(result.current.versao).toBe(1);
    db.responder = (c) => (c.op === "select" ? { data: [registro({ id: "r8", metric: "estudo" })], error: null } : undefined);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.rodando?.id).toBe("r8");
    expect(result.current.versao).toBe(2);
  });

  it("o relógio só anda enquanto há um rodando", async () => {
    relogioFalso();
    const { result, unmount } = renderHook(() => useCronometro(), { wrapper });
    await passar(3000);
    expect(vi.getTimerCount()).toBe(0);
    db.rpc.mockResolvedValue({ data: registro({ id: "r4", started_at: AGORA.toISOString() }), error: null });
    await act(async () => { await result.current.iniciar("trabalho"); });
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => { await result.current.parar(); });
    expect(vi.getTimerCount()).toBe(0);
    unmount();
  });

  it("uma releitura que lê o registro parado durante a gravação é descartada", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: null, error: null }); });
    let seguraLeitura: () => void = () => {};
    const leitura = new Promise<Resposta>((r) => { seguraLeitura = () => r({ data: [registro()], error: null }); });
    db.responder = (c) => (c.op === "update" ? segurada : c.op === "select" ? leitura : undefined);
    let parando: Promise<void> = Promise.resolve();
    let relendo: Promise<void> = Promise.resolve();
    act(() => { parando = result.current.parar(); });
    act(() => { relendo = result.current.recarregar(); });
    await act(async () => { solta(); await parando; });
    await act(async () => { seguraLeitura(); await relendo; });
    expect(result.current.rodando).toBeNull();
  });

  it("cancelar só apaga o que ainda está rodando", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.cancelar(); });
    const apagou = db.calls.find((c) => c.table === "metric_entries" && c.op === "delete");
    expect(apagou?.filters).toMatchObject({ "eq:id": "r1", "is:ended_at": null });
  });

  it("parar numa meditação vencida grava o fim previsto, não agora", async () => {
    relogioFalso();
    const inicio = new Date(AGORA.getTime() - 10 * 60_000 + 1500).toISOString();
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: inicio, planned_minutes: 10 })];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    db.responder = (c) => (c.op === "update" ? { data: null, error: null } : undefined);
    // Vence em 1,5 s; antes de o relógio perceber, o clique em Terminar chega depois do fim.
    vi.setSystemTime(new Date(AGORA.getTime() + 2000));
    await act(async () => { await result.current.parar(); });
    expect(updates()).toHaveLength(1);
    expect(updates()[0].payload).toEqual({ ended_at: new Date(new Date(inicio).getTime() + 10 * 60_000).toISOString() });
    expect(result.current.rodando).toBeNull();
  });

  it("parar grava agora, e se falhar o cronômetro volta", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    db.responder = (c) => (c.op === "update" ? { data: null, error: { message: "negado" } } : undefined);
    await act(async () => { await result.current.parar(); });
    expect(updates()[0].payload).toEqual({ ended_at: AGORA.toISOString() });
    expect(result.current.rodando?.id).toBe("r1");
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
    expect(result.current.versao).toBe(0);
  });

  it("o aviso concorda com o gênero: Meditação parada", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro({ metric: "meditacao", started_at: minAtras(12) })];
    db.rpc.mockResolvedValue({ data: registro({ id: "r2", metric: "estudo", started_at: AGORA.toISOString() }), error: null });
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.iniciar("estudo"); });
    expect(toastPlain).toHaveBeenCalledWith("Meditação parada: 12 min");
  });

  it("parar com o relógio do aparelho atrás do servidor grava pelo menos início + 1 s", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro({ started_at: new Date(AGORA.getTime() + 5000).toISOString() })];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.parar(); });
    expect(updates()[0].payload).toEqual({ ended_at: new Date(AGORA.getTime() + 6000).toISOString() });
  });

  it("depois de gravar o fim, uma releitura que já tinha trazido o registro não o deixa no selo", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: null, error: null }); });
    db.responder = (c) => (c.op === "update" ? segurada : undefined);
    let parando: Promise<void> = Promise.resolve();
    act(() => { parando = result.current.parar(); });
    // Uma releitura que começa depois e termina antes da gravação ainda vê o registro aberto.
    await act(async () => { await result.current.recarregar(); });
    expect(result.current.rodando?.id).toBe("r1");
    await act(async () => { solta(); await parando; });
    expect(result.current.rodando).toBeNull();
    // Uma subida da releitura (o selo mudou) e a da gravação.
    expect(result.current.versao).toBe(2);
  });

  it("cancelar apaga o registro", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.cancelar(); });
    const apagou = db.calls.find((c) => c.table === "metric_entries" && c.op === "delete");
    expect(apagou?.filters).toMatchObject({ "eq:id": "r1" });
    expect(result.current.rodando).toBeNull();
    expect(result.current.versao).toBe(1);
  });

  it("ligar com outro rodando avisa quem parou, numa chamada só", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro({ started_at: minAtras(135) })];
    const novo = registro({ id: "r2", metric: "estudo", started_at: AGORA.toISOString() });
    db.rpc.mockResolvedValue({ data: novo, error: null });
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.iniciar("estudo"); });
    expect(db.rpc).toHaveBeenCalledTimes(1);
    expect(db.rpc).toHaveBeenCalledWith("start_metric_timer", { p_metric: "estudo", p_planned_minutes: null });
    expect(toastPlain).toHaveBeenCalledWith("Trabalho parado: 2h15");
    expect(updates()).toHaveLength(0);
    expect(result.current.rodando?.id).toBe("r2");
    expect(result.current.versao).toBe(1);
  });

  it("iniciar sem outro rodando não avisa e manda os minutos da meditação", async () => {
    relogioFalso();
    db.rpc.mockResolvedValue({ data: registro({ id: "r3", metric: "meditacao", planned_minutes: 10 }), error: null });
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    await act(async () => { await result.current.iniciar("meditacao", 10); });
    expect(db.rpc).toHaveBeenCalledWith("start_metric_timer", { p_metric: "meditacao", p_planned_minutes: 10 });
    expect(toastPlain).not.toHaveBeenCalled();
    expect(result.current.rodando?.id).toBe("r3");
  });

  it("já tem um rodando noutro aparelho", async () => {
    relogioFalso();
    const { result } = renderHook(() => useCronometro(), { wrapper });
    await passar(0);
    db.rows.metric_entries = [registro({ id: "r9" })];
    db.rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "duplicado" } });
    let devolvido: unknown = "x";
    await act(async () => { devolvido = await result.current.iniciar("estudo"); });
    expect(devolvido).toBeNull();
    expect(toastError).toHaveBeenCalledWith("Já tem um cronômetro rodando.");
    expect(selects("metric_entries")).toBe(2);
    expect(result.current.rodando?.id).toBe("r9");
  });

  it("fora do provedor lança erro claro", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useCronometro())).toThrow("CronometroProvider");
    erro.mockRestore();
  });
});

describe("useHabitos", () => {
  it("marcar a_fazer apaga, feito faz upsert", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(1));
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "feito"); });
    const up = db.calls.find((c) => c.table === "habit_days" && c.op === "upsert");
    expect(up?.payload).toEqual({ habit_id: "h1", day: "2026-12-18", status: "feito" });
    expect(up?.options).toEqual({ onConflict: "habit_id,day" });
    expect(result.current.dias).toEqual([expect.objectContaining({ habit_id: "h1", day: "2026-12-18", status: "feito" })]);
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "a_fazer"); });
    const del = db.calls.find((c) => c.table === "habit_days" && c.op === "delete");
    expect(del?.filters).toMatchObject({ "eq:habit_id": "h1", "eq:day": "2026-12-18" });
    expect(result.current.dias).toHaveLength(0);
  });

  it("marcar que falha volta e avisa", async () => {
    db.rows.habits = [habito()];
    db.rows.habit_days = [{ id: "d1", habit_id: "h1", day: "2026-12-18", status: "fazendo" }];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.dias).toHaveLength(1));
    db.responder = (c) => (c.op === "upsert" || c.op === "delete" ? { data: null, error: { message: "negado" } } : undefined);
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "feito"); });
    expect(result.current.dias[0].status).toBe("fazendo");
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "a_fazer"); });
    expect(result.current.dias).toEqual([expect.objectContaining({ id: "d1", status: "fazendo" })]);
    expect(toastError).toHaveBeenCalledTimes(2);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("duas marcações seguidas no mesmo dia: vale a segunda, mesmo com a primeira chegando por último", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let solta: () => void = () => {};
    const primeira = new Promise<Resposta>((r) => { solta = () => r({ data: { id: "d1", habit_id: "h1", day: "2026-12-18", status: "feito" }, error: null }); });
    db.responder = (c) => {
      if (c.op !== "upsert") return undefined;
      const status = (c.payload as { status: string }).status;
      return status === "feito" ? primeira : { data: { id: "d1", habit_id: "h1", day: "2026-12-18", status }, error: null };
    };
    let a: Promise<void> = Promise.resolve();
    act(() => { a = result.current.marcar("h1", "2026-12-18", "feito"); });
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "fazendo"); });
    await act(async () => { solta(); await a; });
    expect(result.current.dias).toEqual([expect.objectContaining({ status: "fazendo" })]);
  });

  it("a primeira marcação que falha, depois da segunda, não desfaz a segunda", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let falha: () => void = () => {};
    const primeira = new Promise<Resposta>((r) => { falha = () => r({ data: null, error: { message: "negado" } }); });
    db.responder = (c) => {
      if (c.op !== "upsert") return undefined;
      const status = (c.payload as { status: string }).status;
      return status === "feito" ? primeira : { data: { id: "d1", habit_id: "h1", day: "2026-12-18", status }, error: null };
    };
    let a: Promise<void> = Promise.resolve();
    act(() => { a = result.current.marcar("h1", "2026-12-18", "feito"); });
    await act(async () => { await result.current.marcar("h1", "2026-12-18", "fazendo"); });
    await act(async () => { falha(); await a; });
    expect(result.current.dias).toEqual([expect.objectContaining({ status: "fazendo" })]);
  });

  it("uma releitura durante a gravação não faz a marca sumir", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => ({ h: useHabitos(), c: useCronometro() }), { wrapper });
    await waitFor(() => expect(result.current.h.loading).toBe(false));
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: { id: "d1", habit_id: "h1", day: "2026-12-18", status: "feito" }, error: null }); });
    db.responder = (c) => (c.op === "upsert" ? segurada : undefined);
    let a: Promise<void> = Promise.resolve();
    act(() => { a = result.current.h.marcar("h1", "2026-12-18", "feito"); });
    // A releitura das marcações (o banco ainda não tem a linha) apaga a otimista.
    await act(async () => { await result.current.h.recarregar(); });
    expect(result.current.h.dias).toHaveLength(0);
    await act(async () => { solta(); await a; });
    expect(result.current.h.dias).toEqual([expect.objectContaining({ status: "feito" })]);
  });

  it("loading só termina depois das marcações", async () => {
    db.rows.habits = [habito()];
    let solta: () => void = () => {};
    const dias = new Promise<Resposta>((r) => { solta = () => r({ data: [], error: null }); });
    db.responder = (c) => (c.table === "habit_days" && c.op === "select" ? dias : undefined);
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(1));
    expect(result.current.loading).toBe(true);
    await act(async () => { solta(); await dias; });
    expect(result.current.loading).toBe(false);
  });

  it("lê as marcações desde 34 dias atrás e relê quando o cronômetro muda", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => ({ h: useHabitos(), c: useCronometro() }), { wrapper });
    await waitFor(() => expect(result.current.h.habitos).toHaveLength(1));
    const lidas = db.calls.filter((c) => c.table === "habit_days" && c.op === "select");
    expect(lidas).toHaveLength(1);
    const desde = lidas[0].filters["gte:day"] as string;
    const esperado = new Date();
    esperado.setDate(esperado.getDate() - 34);
    expect(desde).toBe(`${esperado.getFullYear()}-${String(esperado.getMonth() + 1).padStart(2, "0")}-${String(esperado.getDate()).padStart(2, "0")}`);
    // A meditação marcou o hábito pelo banco; o início do cronômetro sobe a versão e as marcações são relidas.
    db.rows.habit_days = [{ id: "d1", habit_id: "h1", day: "2026-12-18", status: "fazendo" }];
    db.rpc.mockResolvedValue({ data: registro({ id: "r5", metric: "meditacao" }), error: null });
    await act(async () => { await result.current.c.iniciar("meditacao"); });
    await waitFor(() => expect(result.current.h.dias).toHaveLength(1));
  });

  it("criar põe no fim da parte do dia e não manda user_id", async () => {
    db.rows.habits = [habito({ id: "a", position: 4 }), habito({ id: "b", part_of_day: "tarde", position: 9 })];
    db.responder = (c) => (c.table === "habits" && c.op === "insert" ? { data: habito({ id: "novo", ...(c.payload as object) }), error: null } : undefined);
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(2));
    await act(async () => { await result.current.criar({ name: "Meditar", weekdays: [3, 1, 1], metric: "meditacao" }); });
    const insert = db.calls.find((c) => c.table === "habits" && c.op === "insert");
    expect(insert?.payload).toEqual({ name: "Meditar", position: 5, part_of_day: "manha", weekdays: [1, 3], metric: "meditacao" });
    expect(result.current.habitos.map((h) => h.id)).toContain("novo");
  });

  it("criar ligado à meditação com outro já ligado avisa e não adiciona", async () => {
    db.rows.habits = [habito({ metric: "meditacao" })];
    db.responder = (c) => (c.op === "insert" ? { data: null, error: { code: "23505", message: "duplicado" } } : undefined);
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(1));
    let criado: unknown = "x";
    await act(async () => { criado = await result.current.criar({ name: "Outro", metric: "meditacao" }); });
    expect(criado).toBeNull();
    expect(result.current.habitos).toHaveLength(1);
    expect(toastError).toHaveBeenCalledWith("Já há um hábito ligado à meditação.");
  });

  it("ligar a meditação num segundo hábito volta e avisa; o mesmo ao desarquivar", async () => {
    db.rows.habits = [habito({ id: "a", metric: "meditacao" }), habito({ id: "b", position: 1 }), habito({ id: "c", metric: "meditacao", archived_at: "2026-12-10T00:00:00Z" })];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(2));
    expect(result.current.arquivados.map((h) => h.id)).toEqual(["c"]);
    db.responder = (c) => (c.op === "update" ? { data: null, error: { code: "23505", message: "duplicado" } } : undefined);
    let ok = true;
    await act(async () => { ok = await result.current.atualizar("b", { metric: "meditacao", name: "Novo" }); });
    expect(ok).toBe(false);
    expect(result.current.habitos.find((h) => h.id === "b")).toMatchObject({ metric: null, name: "Ler" });
    await act(async () => { await result.current.desarquivar("c"); });
    expect(result.current.arquivados.map((h) => h.id)).toEqual(["c"]);
    expect(toastError).toHaveBeenCalledTimes(2);
    expect(toastError).toHaveBeenCalledWith("Já há um hábito ligado à meditação.");
  });

  it("duas edições do mesmo hábito: a que falha não desfaz a outra", async () => {
    db.rows.habits = [habito()];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.habitos).toHaveLength(1));
    db.responder = (c) => (c.op === "update" && "link_path" in (c.payload as object) ? { data: null, error: { message: "negado" } } : undefined);
    await act(async () => {
      await Promise.all([result.current.atualizar("h1", { name: "A" }), result.current.atualizar("h1", { link_path: "/x" })]);
    });
    expect(result.current.habitos[0]).toMatchObject({ name: "A", link_path: null });
  });

  it("arquivar grava archived_at e tira da lista; apagar que falha devolve", async () => {
    db.rows.habits = [habito(), habito({ id: "h2", position: 1 })];
    db.rows.habit_days = [{ id: "d1", habit_id: "h2", day: "2026-12-18", status: "feito" }];
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.dias).toHaveLength(1));
    await act(async () => { await result.current.arquivar("h1"); });
    expect(result.current.habitos.map((h) => h.id)).toEqual(["h2"]);
    expect(result.current.arquivados.map((h) => h.id)).toEqual(["h1"]);
    db.responder = (c) => (c.op === "delete" ? { data: null, error: { message: "negado" } } : undefined);
    await act(async () => { await result.current.apagar("h2"); });
    expect(result.current.habitos.map((h) => h.id)).toEqual(["h2"]);
    expect(result.current.dias).toHaveLength(1);
  });

  it("contarFeitos conta os dias feitos e devolve null se falhar", async () => {
    const { result } = renderHook(() => useHabitos(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    db.responder = (c) => (c.table === "habit_days" && c.options ? { data: null, count: 12, error: null } : undefined);
    let n: number | null = -1;
    await act(async () => { n = await result.current.contarFeitos("h1"); });
    expect(n).toBe(12);
    const chamada = db.calls.filter((c) => c.table === "habit_days" && c.op === "select").at(-1);
    expect(chamada?.options).toEqual({ count: "exact", head: true });
    expect(chamada?.filters).toMatchObject({ "eq:habit_id": "h1", "eq:status": "feito" });
    db.responder = () => ({ data: null, count: null, error: { message: "fora" } });
    await act(async () => { n = await result.current.contarFeitos("h1"); });
    expect(n).toBeNull();
    expect(toastError).not.toHaveBeenCalled();
  });
});

describe("useRegistros", () => {
  const sem = (extra: Record<string, unknown> = {}) => registro({ id: "e1", started_at: minAtras(300), ended_at: minAtras(240), ...extra });

  it("lê o intervalo e descarta a resposta atrasada de um intervalo antigo", async () => {
    let soltaVelha: () => void = () => {};
    const velha = new Promise<Resposta>((r) => { soltaVelha = () => r({ data: [sem({ id: "velho" })], error: null }); });
    db.responder = (c) => {
      if (c.table !== "metric_entries") return undefined;
      return c.filters["gte:day"] === "2026-12-01" ? velha : { data: [sem({ id: "novo" })], error: null };
    };
    const { result, rerender } = renderHook(({ de, ate }) => useRegistros({ de, ate }), {
      wrapper, initialProps: { de: "2026-12-01", ate: "2026-12-07" },
    });
    rerender({ de: "2026-12-08", ate: "2026-12-14" });
    await waitFor(() => expect(result.current.registros.map((r) => r.id)).toEqual(["novo"]));
    await act(async () => { soltaVelha(); await velha; });
    expect(result.current.registros.map((r) => r.id)).toEqual(["novo"]);
    const ultima = db.calls.filter((c) => c.table === "metric_entries" && c.filters["gte:day"] === "2026-12-08").at(-1);
    expect(ultima?.filters).toMatchObject({ "gte:day": "2026-12-08", "lte:day": "2026-12-14" });
  });

  it("relê quando o cronômetro muda", async () => {
    const { result } = renderHook(() => ({ r: useRegistros({ de: "2026-12-14", ate: "2026-12-20" }), c: useCronometro() }), { wrapper });
    await waitFor(() => expect(result.current.r.loading).toBe(false));
    const antes = db.calls.filter((c) => c.table === "metric_entries" && c.filters["gte:day"]).length;
    db.rpc.mockResolvedValue({ data: registro({ id: "r7" }), error: null });
    await act(async () => { await result.current.c.iniciar("trabalho"); });
    await waitFor(() => expect(db.calls.filter((c) => c.table === "metric_entries" && c.filters["gte:day"]).length).toBe(antes + 1));
  });

  it("lançar só manda metric, day e value", async () => {
    db.responder = (c) => (c.op === "insert" ? { data: sem({ id: "n1", started_at: null, ended_at: null, value: 120 }), error: null } : undefined);
    const { result } = renderHook(() => useRegistros({ de: "2026-12-14", ate: "2026-12-20" }), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let ok = false;
    await act(async () => { ok = await result.current.lancar({ metric: "estudo", day: "2026-12-18", value: 120 }); });
    expect(ok).toBe(true);
    expect(db.calls.find((c) => c.op === "insert")?.payload).toEqual({ metric: "estudo", day: "2026-12-18", value: 120 });
    expect(result.current.registros.map((r) => r.id)).toEqual(["n1"]);
  });

  it("lançar usa o intervalo de agora, não o do desenho em que foi chamado", async () => {
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: sem({ id: "n2", day: "2026-12-25", started_at: null, ended_at: null, value: 30 }), error: null }); });
    db.responder = (c) => (c.op === "insert" ? segurada : c.op === "select" ? { data: [], error: null } : undefined);
    const { result, rerender } = renderHook(({ de, ate }) => useRegistros({ de, ate }), { wrapper, initialProps: { de: "2026-12-14", ate: "2026-12-20" } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let p: Promise<boolean> = Promise.resolve(false);
    act(() => { p = result.current.lancar({ metric: "estudo", day: "2026-12-25", value: 30 }); });
    rerender({ de: "2026-12-21", ate: "2026-12-27" });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { solta(); await p; });
    expect(result.current.registros.map((r) => r.id)).toEqual(["n2"]);
  });

  it("editar que falha volta só o que mudou", async () => {
    db.rows.metric_entries = [sem()];
    const { result } = renderHook(() => useRegistros({ de: "2026-12-14", ate: "2026-12-20" }), { wrapper });
    await waitFor(() => expect(result.current.registros).toHaveLength(1));
    const fim = sem().ended_at;
    db.responder = (c) => (c.op === "update" ? { data: null, error: { message: "negado" } } : undefined);
    let ok = true;
    await act(async () => { ok = await result.current.editar("e1", { ended_at: minAtras(10) }); });
    expect(ok).toBe(false);
    expect(result.current.registros[0].ended_at).toBe(fim);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("editar e apagar o registro que está rodando relê o cronômetro", async () => {
    relogioFalso();
    db.rows.metric_entries = [registro()];
    const { result } = renderHook(() => ({ r: useRegistros({ de: "2026-12-14", ate: "2026-12-20" }), c: useCronometro() }), { wrapper });
    await passar(0);
    expect(result.current.c.rodando?.id).toBe("r1");
    const leituras = () => db.calls.filter((c) => c.table === "metric_entries" && c.filters["is:ended_at"] === null && c.op === "select").length;
    const antes = leituras();
    await act(async () => { await result.current.r.editar("r1", { started_at: minAtras(60) }); });
    expect(leituras()).toBe(antes + 1);
    await act(async () => { await result.current.r.apagar("r1"); });
    expect(leituras()).toBe(antes + 2);
  });

  it("apagar um registro que não roda não relê o cronômetro", async () => {
    const fechado = registro({ id: "e1", ended_at: minAtras(10) });
    // Nada rodando: a leitura do rodando (ended_at is null) vem vazia; a do intervalo traz o fechado.
    db.responder = (c) => (c.table === "metric_entries" && c.op === "select" ? { data: "is:ended_at" in c.filters ? [] : [fechado], error: null } : undefined);
    const { result } = renderHook(() => ({ r: useRegistros({ de: "2026-12-14", ate: "2026-12-20" }), c: useCronometro() }), { wrapper });
    await waitFor(() => expect(result.current.r.registros).toHaveLength(1));
    const antes = selects("metric_entries");
    await act(async () => { await result.current.r.apagar("e1"); });
    expect(selects("metric_entries")).toBe(antes);
    expect(result.current.r.registros).toHaveLength(0);
  });
});
