import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

type Chamada = { table: string; op: string; payload: unknown; filters: Record<string, unknown> };
type Resposta = { data: unknown; error: unknown };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; payload: unknown; filters: Record<string, unknown> }[],
  rows: {} as Record<string, Record<string, unknown>[]>,
  updateError: null as unknown,
  // Deixa o teste decidir (ou segurar) a resposta de uma gravação.
  responder: null as null | ((c: { table: string; op: string; payload: unknown; filters: Record<string, unknown> }) => unknown),
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const padrao = (c: Chamada): Resposta => {
    const rows = db.rows[c.table] ?? [];
    if (c.op === "select") return { data: rows, error: null };
    if (c.op === "insert") return { data: rows[0] ?? null, error: null };
    if (db.updateError) return { data: null, error: db.updateError };
    if (c.op === "delete") return { data: null, error: null };
    const atual = rows.find((r) => r.id === c.filters.id) ?? {};
    const completed = (c.payload as { status?: string }).status === "feito" ? { completed_at: "2026-12-17T10:00:00Z" } : {};
    return { data: { ...atual, ...(c.payload as object), ...completed }, error: null };
  };
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
            const c = chamada ?? { table, op: "select", payload: null, filters: {} };
            return Promise.resolve(db.responder?.(c) ?? padrao(c)).then(resolve, reject);
          };
        }
        return (...args: unknown[]) => {
          if (!chamada && ["select", "insert", "update", "delete"].includes(prop)) {
            chamada = { table, op: prop, payload: args[0], filters: {} };
            db.calls.push(chamada);
          }
          if (prop === "eq" && chamada) chamada.filters[args[0] as string] = args[1];
          if (prop === "or" && chamada) chamada.filters.or = args[0];
          return builder;
        };
      },
    });
    return builder;
  };
  return { supabase: { from: (table: string) => make(table), rpc: vi.fn() } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: toastError, success: vi.fn() } }));

import { useProjetos } from "@/modules/tarefas/hooks/useProjetos";
import { useTarefas } from "@/modules/tarefas/hooks/useTarefas";

const tarefa = (extra: Record<string, unknown> = {}) => ({
  id: "t1", title: "Antigo", description: null, status: "a_fazer", priority: "media", do_date: null, due_date: null,
  area_id: null, project_id: null, repeat_every: null, repeat_unit: null, repeated_from_id: null, deliverable_id: null,
  completed_at: null, created_at: "2026-12-01T00:00:00Z", ...extra,
});
const selectsEmTasks = () => db.calls.filter((c) => c.table === "tasks" && c.op === "select").length;

describe("useTarefas", () => {
  beforeEach(() => {
    db.calls = [];
    db.rows = { tasks: [tarefa()], task_checklist_items: [] };
    db.updateError = null;
    db.responder = null;
    toastError.mockClear();
  });

  it("atualizar muda na hora e volta se o banco recusar", async () => {
    db.updateError = { message: "negado" };
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(1));
    await act(async () => { await result.current.atualizar("t1", { title: "Novo" }); });
    expect(result.current.tarefas[0].title).toBe("Antigo");
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("mudar a situação de uma tarefa repetida recarrega", async () => {
    db.rows.tasks = [tarefa({ repeat_every: 5, repeat_unit: "dia" }), tarefa({ id: "t2" })];
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(2));
    const antes = selectsEmTasks();
    await act(async () => { await result.current.atualizar("t2", { status: "feito" }); });
    expect(selectsEmTasks()).toBe(antes);
    await act(async () => { await result.current.atualizar("t1", { status: "feito" }); });
    expect(selectsEmTasks()).toBe(antes + 1);
  });

  it("criar não manda user_id", async () => {
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.criar({ title: "X", area_id: "a1" }); });
    const insert = db.calls.find((c) => c.table === "tasks" && c.op === "insert");
    expect(insert?.payload).toEqual({ title: "X", area_id: "a1", project_id: null });
  });

  it("fechar põe completed_at na hora e reabrir tira", async () => {
    db.rows.tasks = [tarefa(), tarefa({ id: "t2", status: "feito", completed_at: "2026-12-10T10:00:00Z" })];
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(2));
    let solta: () => void = () => {};
    const segurada = new Promise<Resposta>((r) => { solta = () => r({ data: { ...tarefa(), status: "feito", completed_at: "2026-12-17T10:00:00Z" }, error: null }); });
    db.responder = (c) => (c.op === "update" ? segurada : undefined);
    let p: Promise<void> = Promise.resolve();
    act(() => { p = result.current.atualizar("t1", { status: "feito" }); });
    expect(result.current.tarefas.find((t) => t.id === "t1")?.completed_at).not.toBeNull();
    await act(async () => { solta(); await p; });
    expect(result.current.tarefas.find((t) => t.id === "t1")?.completed_at).toBe("2026-12-17T10:00:00Z");
    db.responder = null;
    act(() => { p = result.current.atualizar("t2", { status: "a_fazer" }); });
    expect(result.current.tarefas.find((t) => t.id === "t2")?.completed_at).toBeNull();
    await act(async () => { await p; });
  });

  it("duas edições da mesma tarefa: a que falha não desfaz a outra", async () => {
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(1));
    db.responder = (c) => c.op === "update" && "description" in (c.payload as object)
      ? { data: null, error: { message: "negado" } }
      : undefined;
    await act(async () => {
      await Promise.all([
        result.current.atualizar("t1", { title: "A" }),
        result.current.atualizar("t1", { description: "B" }),
      ]);
    });
    expect(result.current.tarefas[0].title).toBe("A");
    expect(result.current.tarefas[0].description).toBeNull();
  });

  it("apagar que falha devolve só aquela tarefa", async () => {
    db.rows.tasks = [tarefa(), tarefa({ id: "t2", created_at: "2026-12-02T00:00:00Z" })];
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(2));
    db.responder = (c) => c.op === "delete" && c.filters.id === "t1" ? { data: null, error: { message: "negado" } } : undefined;
    await act(async () => {
      await Promise.all([result.current.apagar("t1"), result.current.apagar("t2")]);
    });
    expect(result.current.tarefas.map((t) => t.id)).toEqual(["t1"]);
  });

  it("mover com posições iguais renumera os itens", async () => {
    const item = (id: string) => ({ id, task_id: "t1", content: id, done: false, position: 0 });
    db.rows.task_checklist_items = [item("i1"), item("i2")];
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.checklist.get("t1")).toHaveLength(2));
    await act(async () => { await result.current.moverItem("i2", "cima"); });
    const escritas = db.calls.filter((c) => c.table === "task_checklist_items" && c.op === "update");
    expect(escritas.map((c) => [c.filters.id, (c.payload as { position: number }).position]).sort()).toEqual([["i1", 1], ["i2", 0]]);
    expect(result.current.checklist.get("t1")?.map((i) => i.id)).toEqual(["i2", "i1"]);
  });

  it("depois de Ver todas as feitas, recarregar continua trazendo as antigas", async () => {
    const recente = tarefa({ id: "recente", status: "feito", completed_at: "2026-12-16T10:00:00Z" });
    const antiga = tarefa({ id: "antiga", status: "feito", completed_at: "2026-10-01T10:00:00Z" });
    // Com o filtro da janela de 14 dias vem só a recente; sem ele, as duas.
    db.responder = (c) => c.table === "tasks" && c.op === "select"
      ? { data: c.filters.or ? [recente] : [recente, antiga], error: null }
      : undefined;
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas.map((t) => t.id)).toEqual(["recente"]));
    let leu = false;
    await act(async () => { leu = await result.current.carregarFechadasAntigas(); });
    expect(leu).toBe(true);
    expect(result.current.tarefas.map((t) => t.id)).toEqual(["recente", "antiga"]);
    await act(async () => { await result.current.recarregar(); });
    expect(result.current.tarefas.map((t) => t.id)).toEqual(["recente", "antiga"]);
  });

  it("Ver todas as feitas que falha devolve false e não muda as recargas", async () => {
    const recente = tarefa({ id: "recente", status: "feito", completed_at: "2026-12-16T10:00:00Z" });
    const antiga = tarefa({ id: "antiga", status: "feito", completed_at: "2026-10-01T10:00:00Z" });
    let falhar = false;
    db.responder = (c) => {
      if (c.table !== "tasks" || c.op !== "select") return undefined;
      if (falhar) return { data: null, error: { message: "fora do ar" } };
      return { data: c.filters.or ? [recente] : [recente, antiga], error: null };
    };
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(1));
    falhar = true;
    let leu = true;
    await act(async () => { leu = await result.current.carregarFechadasAntigas(); });
    expect(leu).toBe(false);
    expect(toastError).toHaveBeenCalledWith("Não deu para carregar as tarefas.");
    falhar = false;
    await act(async () => { await result.current.recarregar(); });
    expect(result.current.tarefas.map((t) => t.id)).toEqual(["recente"]);
  });

  it("adicionarItem devolve se o item foi gravado", async () => {
    const { result } = renderHook(() => useTarefas());
    await waitFor(() => expect(result.current.tarefas).toHaveLength(1));
    db.rows.task_checklist_items = [{ id: "i1", task_id: "t1", content: "Um", done: false, position: 0 }];
    let gravou: boolean | undefined;
    await act(async () => { gravou = await result.current.adicionarItem("t1", "Um"); });
    expect(gravou).toBe(true);
    expect(result.current.checklist.get("t1")?.map((i) => i.content)).toEqual(["Um"]);
    db.responder = (c) => (c.op === "insert" ? { data: null, error: { message: "negado" } } : undefined);
    await act(async () => { gravou = await result.current.adicionarItem("t1", "Dois"); });
    expect(gravou).toBe(false);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("trocar de projeto limpa a tela e ignora a resposta atrasada do anterior", async () => {
    let soltaA: () => void = () => {};
    const deA = new Promise<Resposta>((r) => { soltaA = () => r({ data: [tarefa({ id: "doA" })], error: null }); });
    db.responder = (c) => c.table === "tasks" && c.op === "select" && c.filters.project_id === "pA"
      ? deA
      : c.table === "tasks" && c.op === "select" ? { data: [tarefa({ id: "doB" })], error: null } : undefined;
    const { result, rerender } = renderHook(({ projectId }) => useTarefas({ projectId }), { initialProps: { projectId: "pA" } });
    rerender({ projectId: "pB" });
    await waitFor(() => expect(result.current.tarefas.map((t) => t.id)).toEqual(["doB"]));
    await act(async () => { soltaA(); });
    expect(result.current.tarefas.map((t) => t.id)).toEqual(["doB"]);
  });
});

describe("useProjetos", () => {
  const projeto = { id: "p1", name: "TCC", description: null, area_id: "a1", status: "em_andamento", due_date: null, completed_at: null, links: [], created_at: "2026-12-01T00:00:00Z" };

  beforeEach(() => {
    db.calls = [];
    db.rows = { projects: [projeto], tasks: [] };
    db.updateError = null;
    db.responder = null;
    toastError.mockClear();
  });

  it("atualizar devolve true quando grava e false quando o banco recusa", async () => {
    const { result } = renderHook(() => useProjetos());
    await waitFor(() => expect(result.current.projetos).toHaveLength(1));
    let gravou: boolean | undefined;
    await act(async () => { gravou = await result.current.atualizar("p1", { name: "TCC 2" }); });
    expect(gravou).toBe(true);
    expect(result.current.projetos[0].name).toBe("TCC 2");
    db.updateError = { message: "negado" };
    await act(async () => { gravou = await result.current.atualizar("p1", { name: "TCC 3" }); });
    expect(gravou).toBe(false);
    expect(result.current.projetos[0].name).toBe("TCC 2");
    await act(async () => { gravou = await result.current.atualizar("nao-existe", { name: "X" }); });
    expect(gravou).toBe(false);
  });
});
