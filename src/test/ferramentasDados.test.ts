import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

// Leitura das Ferramentas: só lê (nem os aportes recorrentes que a tela de Investimentos dispara).
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Leitura").

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
  rpc: [] as unknown[],
}));

vi.mock("@/integrations/supabase/client", () => {
  const responder = (c: Chamada): unknown => {
    if (c.op !== "select") return null;
    switch (c.table) {
      case "debts":
        return [{ id: "d1", name: "Carro", type: "loan", direction: "i_owe", original_amount: "28000", total_with_interest: "35280", amount_paid: "17640", has_interest: true, interest_rate: "1.89", interest_type: "monthly", has_installments: true, total_installments: 36, installments_paid: 18, installment_amount: "980", start_date: "2025-06-10", due_date: "2027-01-10", status: "active", priority: "medium", created_at: "2025-06-10T12:00:00Z" }];
      case "investments":
        return [{ id: "i1", name: "CDB", type: "fixed_income", amount_invested: "40000", current_value: "48320.5", unrealized_pnl: "8320.5", realized_gain_total: "0", created_at: "2025-01-10T10:00:00Z" }];
      case "investment_movements":
        return [{ id: "m1", investment_id: "i1", kind: "aporte", amount: "1150", invested_delta: "1150", realized_gain: "0", date: "2026-11-15", consolidated: true, consolidado_em: "2026-11-15T10:00:00Z" }];
      case "investment_values":
        return [{ id: "p1", investment_id: "i1", valor_em: "2026-12-18", valor: "48000", origem: "manual", updated_at: "2026-12-18T20:00:00Z", transaction_id: null }];
      case "investment_snapshots":
        return [{ investment_id: "i1", snapshot_date: "2026-04-01", value: "41000.25" }];
      default:
        return [];
    }
  };
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, prop: string) => {
          if (prop === "then") {
            return (resolve: (v: unknown) => void) => {
              const c = chamada ?? { table, op: "select", args: [], filtros: [] };
              const erro = db.erro[table] ?? null;
              resolve({ data: erro ? null : responder(c), error: erro });
            };
          }
          return (...args: unknown[]) => {
            if (!chamada && ["select", "insert", "update", "delete", "upsert"].includes(prop)) {
              chamada = { table, op: prop, args, filtros: [] };
              db.calls.push(chamada);
            } else if (chamada) chamada.filtros.push([prop, args]);
            return builder;
          };
        },
      },
    );
    return builder;
  };
  return {
    supabase: {
      from: (table: string) => make(table),
      rpc: (...args: unknown[]) => {
        db.rpc.push(args);
        return Promise.resolve({ data: null, error: null });
      },
    },
  };
});

import { useFerramentas } from "@/modules/financas/hooks/useFerramentas";

const de = (table: string) => db.calls.filter((c) => c.table === table);

beforeEach(() => {
  db.calls.length = 0;
  db.rpc.length = 0;
  db.erro = {};
});

describe("useFerramentas", () => {
  it("lê as cinco tabelas, as de histórico em páginas, e só lê", async () => {
    const { result } = renderHook(() => useFerramentas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));

    for (const t of ["debts", "investments", "investment_movements", "investment_values", "investment_snapshots"]) expect(de(t).length, t).toBeGreaterThan(0);
    for (const t of ["investment_movements", "investment_values", "investment_snapshots"]) expect(de(t)[0].filtros.some(([p]) => p === "range"), t).toBe(true);
    expect(db.calls.every((c) => c.op === "select")).toBe(true);
    expect(db.rpc).toHaveLength(0);

    expect(result.current.erro).toBe(false);
    expect(result.current.dividas[0]).toMatchObject({ id: "d1", installment_amount: 980, interest_rate: 1.89 });
    expect(result.current.investimentos[0]).toMatchObject({ id: "i1", current_value: 48320.5 });
    expect(result.current.movimentos[0]).toMatchObject({ id: "m1", kind: "aporte", amount: 1150, consolidated: true });
    expect(result.current.pontos).toEqual([expect.objectContaining({ id: "p1", valor: 48000 })]);
    expect(result.current.fotos).toEqual([{ investment_id: "i1", snapshot_date: "2026-04-01", value: 41000.25 }]);
  });

  it("erro nas dívidas: erro e listas vazias", async () => {
    db.erro.debts = { message: "falhou" };
    const { result } = renderHook(() => useFerramentas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
    expect(result.current.dividas).toEqual([]);
    expect(result.current.investimentos).toEqual([]);
  });

  it("erro nos investimentos: erro", async () => {
    db.erro.investments = { message: "falhou" };
    const { result } = renderHook(() => useFerramentas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });

  it("erro só nos pontos: sem erro, pontos null", async () => {
    db.erro.investment_values = { message: "sem a tabela" };
    const { result } = renderHook(() => useFerramentas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(false);
    expect(result.current.pontos).toBeNull();
    expect(result.current.fotos).not.toBeNull();
  });

  it("recarregar lê de novo", async () => {
    db.erro.debts = { message: "falhou" };
    const { result } = renderHook(() => useFerramentas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    db.erro = {};
    await act(() => result.current.recarregar());
    expect(result.current.erro).toBe(false);
    expect(de("debts")).toHaveLength(2);
  });

  it("sem usuário não lê", async () => {
    const { result } = renderHook(() => useFerramentas(undefined));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(db.calls).toHaveLength(0);
  });
});
