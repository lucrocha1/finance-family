import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[] }[],
  rows: {} as Record<string, unknown[]>,
  updateError: null as unknown,
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const make = (table: string) => {
    let op = "select";
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) => {
            if (op === "update" || op === "delete") return resolve({ data: null, error: db.updateError });
            const rows = db.rows[table] ?? [];
            return resolve({ data: op === "insert" ? rows[0] ?? null : rows, error: null });
          };
        }
        return (...args: unknown[]) => {
          if (["select", "insert", "update", "delete"].includes(prop) && op === "select") op = prop;
          if (prop === "select" || prop === "insert" || prop === "update" || prop === "delete") {
            db.calls.push({ table, op: prop, args });
          }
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

import { useTarefas } from "@/modules/tarefas/hooks/useTarefas";

const tarefa = (extra: Record<string, unknown> = {}) => ({
  id: "t1", title: "Antigo", description: null, status: "a_fazer", priority: "media", do_date: null, due_date: null,
  area_id: null, project_id: null, repeat_every: null, repeat_unit: null, repeated_from_id: null,
  completed_at: null, created_at: "2026-12-01T00:00:00Z", ...extra,
});
const selectsEmTasks = () => db.calls.filter((c) => c.table === "tasks" && c.op === "select").length;

describe("useTarefas", () => {
  beforeEach(() => {
    db.calls = [];
    db.rows = { tasks: [tarefa()], task_checklist_items: [] };
    db.updateError = null;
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
    expect(insert?.args[0]).toEqual({ title: "X", area_id: "a1", project_id: null });
  });
});
