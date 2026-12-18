import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

// Correções da revisão final da tela de Cartões (18/12): leitura dos pagamentos sem corte de data e o limite
// da Visão geral lido em páginas, como nas telas de Cartões.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({ calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[] }));

vi.mock("@/integrations/supabase/client", () => {
  const compromisso = (i: number) => ({ card_id: "c1", amount: 1, type: "expense", status: "pending", date: "2026-12-10", id: `t${i}` });
  const responder = (c: Chamada) => {
    const colunas = String(c.args[0] ?? "");
    const range = c.filtros.find(([p]) => p === "range")?.[1] as [number, number] | undefined;
    // A consulta dos compromissos do cartão (limite usado) tem 1005 linhas: 1000 na primeira página, 5 na segunda.
    if (c.table === "transactions" && colunas.includes("recurrence_parent_id") && c.filtros.some(([p, a]) => p === "neq" && a[0] === "status")) {
      if (!range) return Array.from({ length: 1000 }, (_, i) => compromisso(i));
      const total = 1005;
      return Array.from({ length: Math.max(0, Math.min(range[1], total - 1) - range[0] + 1) }, (_, i) => compromisso(range[0] + i));
    }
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
              resolve({ data: responder(c), error: null });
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
vi.mock("@/modules/financas/hooks/useEnsureRecurrencesUpTo", () => ({ useEnsureRecurrencesUpTo: () => ({ version: 0 }) }));

import { lerPagamentosDeFatura } from "@/modules/financas/components/cartoes/carga";
import { useVisaoGeralData } from "@/modules/financas/hooks/useVisaoGeralData";

// Datas fixas: uma data nova a cada desenho faria o hook ler de novo sem parar.
const inicio = new Date(2026, 11, 1);
const fim = new Date(2026, 11, 31);
const hoje = new Date(2026, 11, 18);

beforeEach(() => {
  db.calls.length = 0;
});

it("os pagamentos de fatura são lidos sem corte de data (um pagamento antigo some do desfazer se ficar de fora)", async () => {
  await lerPagamentosDeFatura();
  const leitura = db.calls.find((c) => c.table === "transactions")!;
  expect(leitura.filtros.some(([p]) => p === "gte" || p === "lt" || p === "lte")).toBe(false);
  expect(leitura.filtros).toContainEqual(["like", ["description", "Pagamento Fatura — %"]]);
});

it("a Visão geral lê os compromissos do cartão em páginas: o limite não corta em 1000 linhas", async () => {
  const { result } = renderHook(() => useVisaoGeralData("u1", inicio, fim, hoje));
  await waitFor(() => expect(result.current.loaded).toBe(true));
  expect(result.current.cardCommitments).toHaveLength(1005);
});
