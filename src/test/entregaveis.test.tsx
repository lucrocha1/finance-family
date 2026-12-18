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

import { agruparPorEntregavel, compararEntregaveis } from "@/modules/tarefas/lib/projetos";
import type { Deliverable, Task } from "@/modules/tarefas/lib/tipos";
import { useEntregaveis } from "@/modules/tarefas/hooks/useEntregaveis";

const tarefa = (extra: Partial<Task> = {}): Task => ({
  id: "t", title: "T", description: null, status: "a_fazer", priority: "media", do_date: null, due_date: null,
  area_id: null, project_id: "p1", deliverable_id: null, repeat_every: null, repeat_unit: null, repeated_from_id: null,
  completed_at: null, created_at: "2026-12-01T00:00:00Z", ...extra,
});
const entregavel = (extra: Partial<Deliverable> = {}): Deliverable => ({
  id: "e1", project_id: "p1", name: "Macro", due_date: null, position: 0, created_at: "2026-12-01T00:00:00Z", ...extra,
});

describe("agruparPorEntregavel", () => {
  const macro = entregavel({ id: "e1", name: "Macro", position: 0 });
  const micro = entregavel({ id: "e2", name: "Micro", position: 1 });

  it("um grupo por entregável com aberta, mais o sem entregável; progresso conta todas", () => {
    const grupos = agruparPorEntregavel(
      [
        tarefa({ id: "a", deliverable_id: "e1" }),
        tarefa({ id: "b", deliverable_id: "e1" }),
        tarefa({ id: "c", deliverable_id: "e1", status: "feito" }),
        tarefa({ id: "d", deliverable_id: "e2", status: "feito" }),
        tarefa({ id: "e" }),
      ],
      [micro, macro],
    );
    expect(grupos.map((g) => g.id)).toEqual(["e1", "sem"]);
    expect(grupos[0].abertas.map((t) => t.id)).toEqual(["a", "b"]);
    expect(grupos[0].progresso).toMatchObject({ feitas: 1, total: 3 });
    expect(grupos[1].entregavel).toBeNull();
    expect(grupos[1].abertas.map((t) => t.id)).toEqual(["e"]);
  });

  it("tarefa cujo entregável não está na lista vai para Sem entregável", () => {
    const grupos = agruparPorEntregavel([tarefa({ id: "x", deliverable_id: "fantasma" })], [macro]);
    expect(grupos.map((g) => g.id)).toEqual(["sem"]);
    expect(grupos[0].abertas.map((t) => t.id)).toEqual(["x"]);
  });

  it("empate de position: created_at, depois o nome, igual ao comparador compartilhado", () => {
    const a = entregavel({ id: "a", name: "Zeta", position: 0, created_at: "2026-12-01T00:00:00Z" });
    const b = entregavel({ id: "b", name: "Alfa", position: 0, created_at: "2026-12-02T00:00:00Z" });
    const c = entregavel({ id: "c", name: "Beta", position: 0, created_at: "2026-12-02T00:00:00Z" });
    const grupos = agruparPorEntregavel(
      [tarefa({ id: "1", deliverable_id: "c" }), tarefa({ id: "2", deliverable_id: "b" }), tarefa({ id: "3", deliverable_id: "a" })],
      [c, b, a],
    );
    expect(grupos.map((g) => g.id)).toEqual(["a", "b", "c"]);
    expect([c, b, a].sort(compararEntregaveis).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("sem tarefa sem entregável não há grupo sem", () => {
    const grupos = agruparPorEntregavel([tarefa({ deliverable_id: "e1" })], [macro]);
    expect(grupos.map((g) => g.id)).toEqual(["e1"]);
  });
});

describe("useEntregaveis", () => {
  beforeEach(() => {
    db.calls = [];
    db.rows = {
      deliverables: [
        { id: "e1", project_id: "p1", name: "A", due_date: null, position: 0, created_at: "2026-12-01T00:00:00Z" },
        { id: "e2", project_id: "p1", name: "B", due_date: null, position: 1, created_at: "2026-12-01T00:00:00Z" },
      ],
    };
    db.updateError = null;
    db.responder = null;
    toastError.mockClear();
  });

  it("criar manda project_id, name e position, sem user_id", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    db.rows.deliverables = [{ id: "e3", project_id: "p1", name: "C", due_date: null, position: 2, created_at: "2026-12-02T00:00:00Z" }];
    await act(async () => { await result.current.criar("p1", "C"); });
    const ins = db.calls.find((c) => c.op === "insert");
    expect(ins?.payload).toEqual({ project_id: "p1", name: "C", position: 2 });
    expect(result.current.entregaveis.map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
  });

  it("criar com prazo manda due_date no mesmo insert", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    db.rows.deliverables = [{ id: "e3", project_id: "p1", name: "C", due_date: "2026-12-30", position: 2, created_at: "2026-12-02T00:00:00Z" }];
    await act(async () => { await result.current.criar("p1", "C", "2026-12-30"); });
    expect(db.calls.filter((c) => c.op === "insert")).toHaveLength(1);
    expect(db.calls.find((c) => c.op === "insert")?.payload).toEqual({ project_id: "p1", name: "C", position: 2, due_date: "2026-12-30" });
  });

  it("mover troca a position com o vizinho", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    await act(async () => { await result.current.mover("e2", "cima"); });
    const ups = db.calls.filter((c) => c.op === "update");
    expect(ups).toHaveLength(2);
    expect(ups.find((c) => c.filters.id === "e2")?.payload).toEqual({ position: 0 });
    expect(ups.find((c) => c.filters.id === "e1")?.payload).toEqual({ position: 1 });
    expect(result.current.entregaveis.map((e) => e.id)).toEqual(["e2", "e1"]);
  });

  it("falha ao atualizar volta atrás e avisa", async () => {
    db.updateError = { message: "negado" };
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    let ok = true;
    await act(async () => { ok = await result.current.atualizar("e1", { name: "Novo" }); });
    expect(ok).toBe(false);
    expect(result.current.entregaveis[0].name).toBe("A");
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("criar devolve null e avisa quando o banco recusa", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    db.responder = (c) => (c.op === "insert" ? { data: null, error: { message: "negado" } } : { data: db.rows[c.table], error: null });
    let r: unknown = "x";
    await act(async () => { r = await result.current.criar("p1", "C"); });
    expect(r).toBeNull();
    expect(result.current.entregaveis).toHaveLength(2);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("apagar volta o entregável se o banco recusar", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    db.responder = (c) => (c.op === "delete" ? { data: null, error: { message: "negado" } } : { data: db.rows[c.table], error: null });
    await act(async () => { await result.current.apagar("e1"); });
    expect(result.current.entregaveis.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("mover com falha volta as posições mesmo se a releitura também falhar", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    db.responder = () => ({ data: null, error: { message: "fora" } });
    await act(async () => { await result.current.mover("e2", "cima"); });
    expect(result.current.entregaveis.map((e) => [e.id, e.position])).toEqual([["e1", 0], ["e2", 1]]);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("mover desfaz o empate de position e grava só as linhas que mudaram", async () => {
    db.rows.deliverables = [
      { id: "e1", project_id: "p1", name: "A", due_date: null, position: 0, created_at: "2026-12-01T00:00:00Z" },
      { id: "e2", project_id: "p1", name: "B", due_date: null, position: 0, created_at: "2026-12-02T00:00:00Z" },
      { id: "e3", project_id: "p1", name: "C", due_date: null, position: 0, created_at: "2026-12-03T00:00:00Z" },
    ];
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(3));
    await act(async () => { await result.current.mover("e3", "cima"); });
    const ups = db.calls.filter((c) => c.op === "update");
    expect(ups.map((c) => [c.filters.id, c.payload])).toEqual([["e3", { position: 1 }], ["e2", { position: 2 }]]);
    expect(result.current.entregaveis.map((e) => [e.id, e.position])).toEqual([["e1", 0], ["e3", 1], ["e2", 2]]);
  });

  it("mover com falha parcial volta todas as linhas que mudaram", async () => {
    db.rows.deliverables = [
      { id: "e1", project_id: "p1", name: "A", due_date: null, position: 0, created_at: "2026-12-01T00:00:00Z" },
      { id: "e2", project_id: "p1", name: "B", due_date: null, position: 0, created_at: "2026-12-02T00:00:00Z" },
      { id: "e3", project_id: "p1", name: "C", due_date: null, position: 0, created_at: "2026-12-03T00:00:00Z" },
    ];
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(3));
    db.responder = (c) => (c.op === "update" && c.filters.id === "e2" ? { data: null, error: { message: "fora" } } : c.op === "select" ? { data: null, error: { message: "fora" } } : { data: null, error: null });
    await act(async () => { await result.current.mover("e3", "cima"); });
    expect(result.current.entregaveis.map((e) => [e.id, e.position])).toEqual([["e1", 0], ["e2", 0], ["e3", 0]]);
    expect(toastError).toHaveBeenCalledWith("Não deu para salvar. Tente de novo.");
  });

  it("mover nas pontas não grava nada", async () => {
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    await act(async () => { await result.current.mover("e1", "cima"); await result.current.mover("e2", "baixo"); });
    expect(db.calls.filter((c) => c.op === "update")).toHaveLength(0);
  });

  it("mover só troca com vizinho do mesmo projeto", async () => {
    db.rows.deliverables = [
      { id: "e1", project_id: "p1", name: "A", due_date: null, position: 0, created_at: "2026-12-01T00:00:00Z" },
      { id: "x1", project_id: "p2", name: "X", due_date: null, position: 1, created_at: "2026-12-01T00:00:00Z" },
      { id: "e2", project_id: "p1", name: "B", due_date: null, position: 2, created_at: "2026-12-01T00:00:00Z" },
    ];
    const { result } = renderHook(() => useEntregaveis());
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(3));
    await act(async () => { await result.current.mover("e2", "cima"); });
    const ups = db.calls.filter((c) => c.op === "update");
    expect(ups.map((c) => c.filters.id).sort()).toEqual(["e1", "e2"]);
    expect(result.current.entregaveis.find((e) => e.id === "x1")?.position).toBe(1);
  });

  it("atualizar com falha desfaz só o campo que mudou", async () => {
    db.updateError = { message: "negado" };
    const { result } = renderHook(() => useEntregaveis({ projectId: "p1" }));
    await waitFor(() => expect(result.current.entregaveis).toHaveLength(2));
    await act(async () => { await result.current.atualizar("e1", { due_date: "2026-12-30" }); });
    expect(result.current.entregaveis[0].due_date).toBeNull();
    expect(result.current.entregaveis[0].name).toBe("A");
  });
});
