import { readFileSync } from "node:fs";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { vi, type Mock } from "vitest";

// Consertos que ligam Investimentos ao resto: confirmar aporte agendado na Agenda, "Agendar" de um planejado e o
// rendimento da Visão geral. Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  rpc: null as unknown as Mock,
  erroAporte: null as unknown,
  erroMovimentos: null as unknown,
}));

vi.mock("@/integrations/supabase/client", () => {
  db.rpc = vi.fn(async (nome: string) => {
    if (nome === "invest_create") return { data: "novo", error: null };
    if (nome === "invest_contribute") return { data: "tx", error: db.erroAporte };
    return { data: null, error: null };
  });
  const responder = (c: Chamada) => {
    if (c.table === "accounts") return [{ id: "nubank", name: "Nubank" }];
    if (c.table === "investments")
      return [{ id: "t", name: "Tesouro", type: "fixed_income", amount_invested: 26204.3, current_value: 32418.55, unrealized_pnl: 6214.25, realized_gain_total: 1204.3, created_at: "2026-01-15T10:00:00Z" }];
    if (c.table === "investment_movements")
      return [
        { id: "a0", investment_id: "t", kind: "abertura", amount: 30000, invested_delta: 30000, realized_gain: 0, date: "2026-01-15", consolidated: true, created_at: "2026-01-15T10:00:00Z" },
        { id: "r1", investment_id: "t", kind: "resgate", amount: 5000, invested_delta: 3795.7, realized_gain: 1204.3, date: "2026-06-12", consolidated: true, created_at: "2026-06-12T10:00:00Z" },
      ];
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
              const erro = c.table === "investment_movements" ? db.erroMovimentos : null;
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
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/modules/financas/hooks/useEnsureRecurrencesUpTo", () => ({ useEnsureRecurrencesUpTo: () => ({ version: 0 }) }));

import { SchedulePlannedDialog } from "@/modules/financas/components/SchedulePlannedDialog";
import { useVisaoGeralData } from "@/modules/financas/hooks/useVisaoGeralData";
import { schedulePlannedInvestment, type PlannedItemRow } from "@/modules/financas/lib/plannedItems";

const planejado = { id: "pl1", kind: "investment", description: "Comprar IVVB11", amount: 2000, priority: "medium", target_date: "2027-01-05", notes: null, account_id: null } as unknown as PlannedItemRow;
const rpcs = () => db.rpc.mock.calls.map((c) => c[0]);

beforeEach(() => {
  db.calls.length = 0;
  db.rpc.mockClear();
  db.erroAporte = null;
  db.erroMovimentos = null;
});

describe("Agendar um investimento planejado", () => {
  it("cria o investimento vazio, agenda o aporte da conta e só então tira o planejado", async () => {
    const r = await schedulePlannedInvestment(planejado, "2027-01-05", { userId: "u1", investmentType: "stocks", accountId: "nubank" });
    expect(r).toEqual({ ok: true, investmentId: "novo" });
    expect(rpcs()).toEqual(["invest_create", "invest_contribute"]);
    expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_name: "Comprar IVVB11", p_type: "stocks", p_aplicado: 0, p_vale_hoje: null });
    expect(db.rpc.mock.calls[1][1]).toEqual({ p_investment_id: "novo", p_account_id: "nubank", p_amount: 2000, p_date: "2027-01-05" });
    expect(db.calls.some((c) => c.table === "investments" && c.op === "insert")).toBe(false);
    const apagar = db.calls.find((c) => c.table === "planned_items" && c.op === "delete");
    expect(apagar?.filtros).toContainEqual(["eq", ["id", "pl1"]]);
  });
  it("aporte recusado: desfaz o investimento vazio e o planejado fica", async () => {
    db.erroAporte = { message: "conta invalida ou nao e sua" };
    const r = await schedulePlannedInvestment(planejado, "2027-01-05", { userId: "u1", investmentType: "stocks", accountId: "nubank" });
    expect(r).toEqual({ ok: false, message: "conta invalida ou nao e sua" });
    expect(rpcs()).toContain("invest_delete");
    expect(db.calls.some((c) => c.table === "planned_items" && c.op === "delete")).toBe(false);
  });
  it("sem conta não agenda", async () => {
    const r = await schedulePlannedInvestment(planejado, "2027-01-05", { userId: "u1", investmentType: "stocks", accountId: "" });
    expect(r).toEqual({ ok: false, message: "Escolha a conta" });
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("a janela de agendar pede a conta e manda a escolhida", async () => {
    const onScheduled = vi.fn();
    render(<SchedulePlannedDialog open item={planejado} onClose={vi.fn()} onScheduled={onScheduled} />);
    expect(screen.getByText("De qual conta sai o dinheiro")).toBeInTheDocument();
    await waitFor(() => expect(db.calls.some((c) => c.table === "accounts")).toBe(true));
    await waitFor(() => expect(screen.getByLabelText("De qual conta sai o dinheiro")).toHaveTextContent("Nubank"));
    fireEvent.click(screen.getByText("Confirmar"));
    await waitFor(() => expect(onScheduled).toHaveBeenCalled());
    expect(db.rpc.mock.calls.find((c) => c[0] === "invest_contribute")?.[1]).toMatchObject({ p_account_id: "nubank" });
  }, 15000);
});

describe("Agenda", () => {
  const agenda = readFileSync("src/modules/financas/pages/Schedule.tsx", "utf8");
  it("lê de qual investimento é a transação pendente", () => {
    expect(agenda).toMatch(/const TX_SELECT = "[^"]*investment_id/);
    expect(agenda).toMatch(/investment_id: \(t\.investment_id as string \| null\) \?\? null/);
  });
  it("marcar como pago um aporte confirma pelo banco (a trava do extrato recusa o update direto)", () => {
    const toggle = agenda.slice(agenda.indexOf("const togglePaid"), agenda.indexOf("const togglePaid") + 1200);
    expect(toggle).toMatch(/if \(row\.investment_id\)[\s\S]*settleMovement\(row\.source_id\)/);
    expect(toggle.indexOf("settleMovement")).toBeLessThan(toggle.indexOf('update({ status: "paid" })'));
  });
  it("linha de aporte: 'Confirmar aporte' e sem 'Desfazer'", () => {
    expect(agenda).toMatch(/row\.investment_id \? "Confirmar aporte"/);
    expect(agenda).toMatch(/!\(paid && row\.investment_id\)/);
  });
});

describe("Visão geral", () => {
  const inicio = new Date(2026, 11, 1);
  const fim = new Date(2026, 11, 31);
  const hoje = new Date(2026, 11, 18);
  it("lê o ganho já resgatado e os movimentos consolidados, em páginas", async () => {
    const { result } = renderHook(() => useVisaoGeralData("u1", inicio, fim, hoje));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.investments[0]).toMatchObject({ id: "t", realized_gain_total: 1204.3, current_value: 32418.55 });
    expect(result.current.investmentMovements).toHaveLength(2);
    const leitura = db.calls.find((c) => c.table === "investment_movements");
    expect(leitura?.filtros.some(([p]) => p === "range")).toBe(true);
    expect(leitura?.filtros).toContainEqual(["eq", ["consolidated", true]]);
  });
  it("o painel usa a regra da tela Investimentos; sem os movimentos, a conta sem eles", () => {
    const dashboard = readFileSync("src/modules/financas/pages/Dashboard.tsx", "utf8");
    expect(dashboard).toMatch(/data\.investmentMovementsOk\s*\?\s*resumoCarteira\(data\.investments, data\.investmentMovements\)\s*:\s*resumoSemMovimentos\(data\.investments\)/);
  });
  it("erro na leitura dos movimentos fica marcado", async () => {
    db.erroMovimentos = { message: "falhou" };
    const { result } = renderHook(() => useVisaoGeralData("u1", inicio, fim, hoje));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.investmentMovementsOk).toBe(false);
  });
});
