import { act, renderHook, waitFor } from "@testing-library/react";
import { vi, type Mock } from "vitest";

// Leitura dos investimentos (em páginas) e as funções do banco que a tela chama.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
  rpc: null as unknown as Mock,
}));

vi.mock("@/integrations/supabase/client", () => {
  db.rpc = vi.fn(async () => ({ data: "novo-id", error: null }));
  const ponto = (i: number) => ({ id: `p${i}`, investment_id: "t", valor_em: "2026-11-30", valor: 100, origem: "manual", updated_at: "2026-11-30T12:00:00Z", transaction_id: null });
  const responder = (c: Chamada) => {
    const range = c.filtros.find(([p]) => p === "range")?.[1] as [number, number] | undefined;
    if (c.table === "investment_values") {
      const total = 1005;
      if (!range) return Array.from({ length: 1000 }, (_, i) => ponto(i));
      return Array.from({ length: Math.max(0, Math.min(range[1], total - 1) - range[0] + 1) }, (_, i) => ponto(range[0] + i));
    }
    if (c.table === "investments") return [{ id: "t", name: "Tesouro", type: "tesouro_legado", amount_invested: "30000", current_value: "32418.55", unrealized_pnl: "2418.55", realized_gain_total: "0", created_at: "2026-01-15T10:00:00Z" }];
    if (c.table === "investment_movements")
      return [{ id: "a", investment_id: "t", kind: "aporte", amount: "1000", invested_delta: "1000", realized_gain: "0", date: "2026-12-05", consolidated: true, created_at: "2026-12-05T10:00:00Z", transaction_id: "tx", account_id: "nubank", transactions: { description: "Aporte recorrente" } }];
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
              resolve({ data: erro ? null : c.op === "select" ? responder(c) : null, error: erro });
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
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { createInvestment, deleteValue, redeem, setValues, settleMovement } from "@/modules/financas/lib/invest";
import { useInvestimentos } from "@/modules/financas/hooks/useInvestimentos";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, 22, 30));
  db.calls.length = 0;
  db.erro = {};
  db.rpc.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("funções do banco", () => {
  it("resgate manda a data de hoje do app (às 22h30 o banco em UTC já está no dia seguinte)", async () => {
    await redeem({ investmentId: "t", accountId: "nubank", amount: 100, marketValue: 1000 });
    expect(db.rpc).toHaveBeenCalledWith("invest_redeem", { p_investment_id: "t", p_account_id: "nubank", p_amount: 100, p_market_value: 1000, p_hoje: "2026-12-18" });
  });
  it("atualizar valores manda a data e os itens", async () => {
    await setValues("2026-12-18", [{ investmentId: "t", valor: 32540.1 }]);
    expect(db.rpc).toHaveBeenCalledWith("invest_set_values", { p_data: "2026-12-18", p_itens: [{ investment_id: "t", valor: 32540.1 }], p_hoje: "2026-12-18" });
  });
  it("criar investimento manda os parâmetros (o desde e o hoje do app) e devolve o id", async () => {
    const r = await createInvestment({ name: "CDB", type: "fixed_income", institution: "Inter", targetValue: null, targetDate: null, notes: null, aplicado: 1000, valeHoje: 1050, data: "2026-06-01", hoje: "2026-12-18" });
    expect(db.rpc).toHaveBeenCalledWith("invest_create", {
      p_name: "CDB",
      p_type: "fixed_income",
      p_institution: "Inter",
      p_target_value: null,
      p_target_date: null,
      p_notes: null,
      p_aplicado: 1000,
      p_vale_hoje: 1050,
      p_data: "2026-06-01",
      p_hoje: "2026-12-18",
    });
    expect(r).toEqual({ id: "novo-id" });
  });
  it("confirmar aporte agendado e apagar um ponto", async () => {
    await settleMovement("x");
    expect(db.rpc).toHaveBeenCalledWith("invest_settle", { p_transaction_id: "x", p_hoje: "2026-12-18" });
    await deleteValue("p");
    expect(db.rpc).toHaveBeenCalledWith("invest_delete_value", { p_id: "p" });
  });
  it("erro do banco volta como mensagem", async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: "data antes do inicio do investimento" } });
    expect(await setValues("2026-01-01", [{ investmentId: "t", valor: 1 }])).toEqual({ error: "data antes do inicio do investimento" });
  });
});

describe("useInvestimentos", () => {
  it("dispara os aportes recorrentes e lê pontos, movimentos e fotos em páginas", async () => {
    const { result } = renderHook(() => useInvestimentos("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(db.rpc).toHaveBeenCalledWith("invest_run_recurrences");
    for (const t of ["investment_values", "investment_movements", "investment_snapshots"]) {
      expect(db.calls.find((c) => c.table === t)?.filtros.some(([p]) => p === "range"), t).toBe(true);
    }
    expect(result.current.pontos).toHaveLength(1005);
    expect(result.current.semPontos).toBe(false);
  });
  it("normaliza números, tipo desconhecido e a descrição da transferência", async () => {
    const { result } = renderHook(() => useInvestimentos("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.investimentos[0]).toMatchObject({ type: "other", current_value: 32418.55, amount_invested: 30000 });
    expect(result.current.movimentos[0]).toMatchObject({ amount: 1000, descricao: "Aporte recorrente", consolidado_em: "2026-12-05T10:00:00Z" });
  });
  it("sem a tabela de pontos (migration não aplicada), o resto carrega", async () => {
    db.erro = { investment_values: { message: 'relation "public.investment_values" does not exist' } };
    const { result } = renderHook(() => useInvestimentos("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.semPontos).toBe(true);
    expect(result.current.erro).toBe(false);
    expect(result.current.investimentos).toHaveLength(1);
  });
  it("erro nos investimentos é erro da tela", async () => {
    db.erro = { investments: { message: "falhou" } };
    const { result } = renderHook(() => useInvestimentos("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });
  it("parar e editar o aporte recorrente gravam direto na regra", async () => {
    const { result } = renderHook(() => useInvestimentos("u1"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    await act(async () => {
      expect(await result.current.pararRecorrencia("r")).toBe(true);
    });
    const parar = db.calls.find((c) => c.table === "investment_recurrences" && c.op === "update");
    expect(parar?.args[0]).toEqual({ active: false });
    expect(parar?.filtros).toContainEqual(["eq", ["id", "r"]]);
    db.calls.length = 0;
    await act(async () => {
      expect(await result.current.editarRecorrencia("r", { amount: 1500, day: 10, account_id: "inter" })).toBe(true);
    });
    expect(db.calls.find((c) => c.table === "investment_recurrences" && c.op === "update")?.args[0]).toEqual({ amount: 1500, day: 10, account_id: "inter" });
  });
});
