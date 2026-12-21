import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

// Leitura dos Relatórios. Desenho: docs/superpowers/specs/2026-12-21-flow-financas-relatorios-design.md ("Leitura").

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const responder = (c: Chamada): unknown => {
    if (c.table === "transactions")
      return [
        { id: "t1", type: "expense", amount: "862.35", date: "2026-12-12", status: "paid", card_id: null, description: "Mercado", is_invoice_payment: false, category_id: "mercado", repasse_id: null, is_recurring: false, recurrence_parent_id: null, installment_group_id: null, installment_total: null, categories: { id: "mercado", name: "Mercado" } },
        { id: "t2", type: "expense", amount: "600", date: "2026-11-22", status: "pending", card_id: "nubank", description: "Notebook (9/10)", is_invoice_payment: null, category_id: "tec", repasse_id: null, is_recurring: null, recurrence_parent_id: null, installment_group_id: "nb", installment_total: "10", categories: [{ id: "tec", name: "Tecnologia" }] },
      ];
    if (c.table === "debt_payments") return [{ transaction_id: "divida" }];
    return [];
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
            if (!chamada && ["select", "insert", "update", "delete"].includes(prop)) {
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
  return { supabase: { from: (table: string) => make(table), rpc: vi.fn() } };
});

import { useRelatorios } from "@/modules/financas/hooks/useRelatorios";

beforeEach(() => {
  db.calls.length = 0;
  db.erro = {};
});

describe("useRelatorios", () => {
  it("lê as transações do período em páginas e os pagamentos de dívida", async () => {
    const { result } = renderHook(() => useRelatorios("u1", "12meses", "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(false);
    expect(result.current.periodoDosDados).toBe("12meses");
    const tx = db.calls.find((c) => c.table === "transactions")!;
    const colunas = String(tx.args[0]);
    for (const c of ["repasse_id", "installment_group_id", "installment_total", "is_recurring", "recurrence_parent_id", "is_invoice_payment", "categories(id, name)"]) {
      expect(colunas).toContain(c);
    }
    expect(tx.filtros).toContainEqual(["in", ["type", ["income", "expense"]]]);
    expect(tx.filtros).toContainEqual(["gte", ["date", "2026-01-01"]]);
    expect(tx.filtros).toContainEqual(["lte", ["date", "2026-12-21"]]);
    expect(tx.filtros.some(([p]) => p === "range")).toBe(true);
    const { dados } = result.current;
    expect(dados.lancamentos[0]).toMatchObject({ id: "t1", amount: 862.35, category_name: "Mercado", is_invoice_payment: false });
    expect(dados.lancamentos[1]).toMatchObject({ amount: 600, category_name: "Tecnologia", installment_total: 10, is_invoice_payment: null });
    expect(dados.pagamentosDeDivida).toEqual(["divida"]);
  });

  it("ano anterior pede o ano inteiro", async () => {
    const { result } = renderHook(() => useRelatorios("u1", "anoAnterior", "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    const tx = db.calls.find((c) => c.table === "transactions")!;
    expect(tx.filtros).toContainEqual(["gte", ["date", "2025-01-01"]]);
    expect(tx.filtros).toContainEqual(["lte", ["date", "2025-12-31"]]);
  });

  it("erro em qualquer leitura é erro da tela", async () => {
    db.erro.debt_payments = { message: "falhou" };
    const { result } = renderHook(() => useRelatorios("u1", "12meses", "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });
});
