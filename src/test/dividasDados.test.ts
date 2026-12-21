import { renderHook, waitFor } from "@testing-library/react";
import { vi, type Mock } from "vitest";

// Leitura das dívidas e as funções do banco que as telas chamam.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
  rpc: null as unknown as Mock,
}));

vi.mock("@/integrations/supabase/client", () => {
  db.rpc = vi.fn(async () => ({ data: "novo-id", error: null }));
  const divida = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    user_id: "u1",
    name: `Dívida ${id}`,
    type: "loan",
    direction: "i_owe",
    original_amount: "5000",
    total_with_interest: "6147.60",
    amount_paid: "1536.90",
    has_installments: true,
    total_installments: 12,
    installments_paid: 3,
    installment_amount: "512.30",
    start_date: "2026-08-05",
    due_date: "2026-12-05",
    status: "active",
    priority: "high",
    created_at: "2026-08-05T10:00:00Z",
    ...extra,
  });
  const responder = (c: Chamada) => {
    const eq = c.filtros.filter(([p]) => p === "eq").map(([, a]) => a as [string, unknown]);
    if (c.table === "debts") {
      // A antiga (renegociada), a atual e a que nasceu dela. "velha" vem sem a coluna nova (antes da migration).
      const todas = [
        divida("velha", { status: "renegotiated" }),
        divida("atual", { renegotiated_from: "velha" }),
        divida("nova", { renegotiated_from: "atual", status: "active" }),
      ];
      delete (todas[0] as Record<string, unknown>).renegotiated_from;
      return todas.filter((d) => eq.every(([col, v]) => (d as Record<string, unknown>)[col] === v));
    }
    if (c.table === "debt_payments")
      return [
        { id: "p2", debt_id: "atual", amount: "512.30", date: "2026-10-05", installment_number: 2, notes: null, transaction_id: null, transactions: null },
        { id: "p1", debt_id: "atual", amount: "512.30", date: "2026-09-04", installment_number: 1, notes: "pix", transaction_id: "t1", transactions: { account_id: "nubank" } },
      ];
    if (c.table === "accounts") return [{ id: "nubank", name: "Nubank" }];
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
              const linhas = c.op === "select" ? responder(c) : null;
              const uma = c.filtros.some(([p]) => p === "maybeSingle");
              resolve({ data: erro ? null : uma ? (linhas?.[0] ?? null) : linhas, error: erro });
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
  return { supabase: { from: (table: string) => make(table), rpc: (...a: unknown[]) => db.rpc(...a) } };
});

import { desfazerPagamentoDivida, excluirDivida, pagarDivida, renegociarDivida } from "@/modules/financas/lib/dividasBanco";
import { paraDivida, useDivida, useDividas } from "@/modules/financas/hooks/useDividas";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 22, 30));
  db.calls.length = 0;
  db.erro = {};
  db.rpc.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("funções do banco", () => {
  it("pagar manda os parâmetros e o hoje do app (às 22h30 o banco em UTC já está no dia seguinte)", async () => {
    const r = await pagarDivida({ debtId: "d", amount: 512.3, date: "2026-12-21", accountId: "nubank", installment: 4, notes: "pix" });
    expect(db.rpc).toHaveBeenCalledWith("debt_pay", {
      p_debt_id: "d",
      p_amount: 512.3,
      p_date: "2026-12-21",
      p_account_id: "nubank",
      p_installment: 4,
      p_notes: "pix",
      p_hoje: "2026-12-21",
    });
    expect(r).toEqual({ id: "novo-id" });
  });

  it("renegociar manda os seis parâmetros", async () => {
    await renegociarDivida({ debtId: "d", total: 4900, installments: 10, firstDue: "2027-01-05", interestRate: null });
    expect(db.rpc).toHaveBeenCalledWith("debt_renegotiate", {
      p_debt_id: "d",
      p_total: 4900,
      p_installments: 10,
      p_first_due: "2027-01-05",
      p_interest_rate: null,
      p_hoje: "2026-12-21",
    });
  });

  it("desfazer e excluir", async () => {
    expect(await desfazerPagamentoDivida("p")).toEqual({});
    expect(db.rpc).toHaveBeenCalledWith("debt_undo_payment", { p_payment_id: "p" });
    expect(await excluirDivida("d")).toEqual({});
    expect(db.rpc).toHaveBeenCalledWith("debt_delete", { p_debt_id: "d" });
  });

  it("erro do banco volta como mensagem", async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: "valor maior que o restante" } });
    expect(await pagarDivida({ debtId: "d", amount: 1e6, date: "2026-12-21", accountId: null, installment: null, notes: null })).toEqual({
      error: "valor maior que o restante",
    });
  });
});

describe("paraDivida", () => {
  it("normaliza números e a coluna nova ausente", () => {
    const d = paraDivida({ id: "x", name: "X", original_amount: "100.5", amount_paid: null, total_with_interest: null, installments_paid: "2" });
    expect(d).toMatchObject({ original_amount: 100.5, amount_paid: 0, total_with_interest: null, installments_paid: 2, renegotiated_from: null });
    expect(d).toMatchObject({ type: "debt", direction: "i_owe", status: "active", priority: "medium" });
  });

  it("valores desconhecidos caem no padrão", () => {
    expect(paraDivida({ id: "x", type: "outro", direction: "x", status: "y", priority: "z", interest_type: "w" })).toMatchObject({
      type: "debt",
      direction: "i_owe",
      status: "active",
      priority: "medium",
      interest_type: null,
    });
  });
});

describe("useDividas", () => {
  it("lê as dívidas e as contas", async () => {
    const { result } = renderHook(() => useDividas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.dividas.map((d) => d.id)).toEqual(["velha", "atual", "nova"]);
    expect(result.current.dividas[1].total_with_interest).toBe(6147.6);
    expect(result.current.contas).toEqual([{ id: "nubank", name: "Nubank" }]);
    expect(db.calls.find((c) => c.table === "debts")?.args[0]).toBe("*");
  });

  it("erro nas dívidas é erro da tela", async () => {
    db.erro = { debts: { message: "falhou" } };
    const { result } = renderHook(() => useDividas("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });
});

describe("useDivida", () => {
  it("lê a dívida, os pagamentos com a conta e as ligações da renegociação", async () => {
    const { result } = renderHook(() => useDivida("u1", "atual"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.divida?.id).toBe("atual");
    expect(result.current.origem?.id).toBe("velha");
    expect(result.current.sucessora?.id).toBe("nova");
    expect(result.current.pagamentos.map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(result.current.pagamentos[1]).toMatchObject({ amount: 512.3, account_id: "nubank", notes: "pix", transaction_id: "t1" });
    expect(result.current.pagamentos[0].account_id).toBeNull();
    const pag = db.calls.find((c) => c.table === "debt_payments");
    expect(String(pag?.args[0])).toContain("transactions ( account_id )");
    expect(pag?.filtros).toContainEqual(["order", ["date", { ascending: false }]]);
  });

  it("dívida que não existe volta nula, sem erro", async () => {
    const { result } = renderHook(() => useDivida("u1", "sumiu"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.divida).toBeNull();
    expect(result.current.erro).toBe(false);
  });
});
