import { beforeEach, expect, it, vi } from "vitest";

// Banco falso: a 1ª consulta a transactions traz os pais recorrentes; as
// seguintes (última data de cada pai) não trazem nada. O upsert guarda as linhas.
const state = vi.hoisted(() => ({
  calls: 0,
  selects: [] as string[],
  upserts: [] as Record<string, unknown>[][],
  parents: [] as Record<string, unknown>[],
  rpc: null as unknown as ReturnType<typeof vi.fn>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    const n = state.calls++;
    const result = { data: n === 0 ? state.parents : [], error: null };
    const b: Record<string, unknown> = {};
    for (const m of ["eq", "is", "or", "order", "limit"]) b[m] = () => b;
    b.select = (cols: string) => {
      state.selects.push(cols);
      return b;
    };
    b.upsert = (rows: Record<string, unknown>[]) => {
      state.upserts.push(rows);
      return Promise.resolve({ error: null });
    };
    b.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, ko);
    return b;
  };
  state.rpc = vi.fn(() => Promise.resolve({ data: 0, error: null }));
  return { supabase: { from: () => builder(), rpc: (...a: unknown[]) => state.rpc(...a) } };
});

import { generateRecurrencesForUser } from "@/modules/financas/lib/generateRecurrences";

const todayIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

beforeEach(() => {
  state.calls = 0;
  state.selects = [];
  state.upserts = [];
  state.rpc.mockClear();
  state.parents = [
    {
      id: "pai-1",
      user_id: "eu",
      type: "expense",
      description: "Aluguel",
      amount: 100,
      date: todayIso(),
      notes: null,
      category_id: null,
      account_id: null,
      card_id: null,
      recurrence_type: "monthly",
      recurrence_end_date: null,
      recurrence_day: null,
      linked_user_id: "outro",
      linked_pair_id: "p1",
    },
  ];
});

it("pai vinculado gera ocorrências como qualquer pai", async () => {
  await generateRecurrencesForUser("eu");
  expect(state.rpc).not.toHaveBeenCalled();
  expect(state.upserts).toHaveLength(1);
  const rows = state.upserts[0];
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.user_id).toBe("eu");
    expect(r.recurrence_parent_id).toBe("pai-1");
  }
});

it("ocorrência e consulta sem family_id", async () => {
  await generateRecurrencesForUser("eu");
  for (const r of state.upserts.flat()) expect(r).not.toHaveProperty("family_id");
  expect(state.selects[0]).not.toMatch(/family_id|linked_/);
});
