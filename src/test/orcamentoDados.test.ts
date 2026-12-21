import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

// Leitura do Orçamento e as gravações (limite, grupo). Desenho: docs/superpowers/specs/2026-12-21-flow-financas-orcamento-design.md.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const responder = (c: Chamada): unknown => {
    if (c.op === "insert" && c.table === "budget_groups") return { id: "g-novo" };
    if (c.op !== "select") return null;
    switch (c.table) {
      case "categories":
        return [{ id: "mercado", name: "Mercado" }];
      case "budgets":
        return [{ id: "l1", category_id: "mercado", amount: "1200", month: 9, year: 2026 }];
      case "budget_groups":
        return [{ id: "g1", name: "Lazer & Cuidados" }];
      case "budget_group_limits":
        return [{ id: "t1", group_id: "g1", amount: "1000", month: 10, year: 2026 }];
      case "budget_group_categories":
        return [{ id: "m1", group_id: "g1", category_id: "lazer", created_at: "2026-10-01T12:00:00Z" }];
      case "transactions":
        return [{ id: "x1", category_id: "mercado", amount: "862.35", date: "2026-12-07", status: "paid", card_id: null, description: null, is_invoice_payment: false, repasse_id: null }];
      case "debt_payments":
        return [{ transaction_id: "divida" }];
      case "scheduled_payments":
        return c.filtros.some(([p, a]) => p === "eq" && a[0] === "is_paid")
          ? [{ category_id: "contas", amount: "200", paid_amount: "231", paid_at: "2026-12-10T15:00:00+00:00" }]
          : [{ category_id: "contas", amount: "214.37", due_date: "2026-12-28" }];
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
              const erro = db.erro[`${table}:${c.op}`] ?? db.erro[table] ?? null;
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
  return { supabase: { from: (table: string) => make(table), rpc: vi.fn() } };
});

import { useOrcamento } from "@/modules/financas/hooks/useOrcamento";
import { mesDe } from "@/modules/financas/lib/agenda";
import { excluirGrupo, salvarGrupo, salvarLimite, tirarLimite } from "@/modules/financas/lib/orcamentoBanco";

const dez = mesDe("2026-12-01");
const de = (table: string, op?: string) => db.calls.filter((c) => c.table === table && (op === undefined || c.op === op));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  db.calls.length = 0;
  db.erro = {};
});

afterEach(() => vi.useRealTimers());

describe("limite", () => {
  it("sem registro do mês cria um; com registro atualiza", async () => {
    expect(await salvarLimite({ userId: "u1", categoryId: "mercado", amount: 1148.2, mes: dez, registroDoMes: null })).toEqual({});
    expect(de("budgets", "insert")[0].args[0]).toEqual({ user_id: "u1", category_id: "mercado", amount: 1148.2, month: 12, year: 2026 });
    await salvarLimite({ userId: "u1", categoryId: "mercado", amount: 1300, mes: dez, registroDoMes: "l9" });
    const upd = de("budgets", "update")[0];
    expect(upd.args[0]).toEqual({ amount: 1300 });
    expect(upd.filtros).toContainEqual(["eq", ["id", "l9"]]);
  });

  it("tirar o limite grava 0 no mês, nunca apaga", async () => {
    await tirarLimite({ userId: "u1", categoryId: "mercado", mes: dez, registroDoMes: "l9" });
    expect(de("budgets", "update")[0].args[0]).toEqual({ amount: 0 });
    await tirarLimite({ userId: "u1", categoryId: "mercado", mes: dez, registroDoMes: null });
    expect(de("budgets", "insert")[0].args[0]).toEqual({ user_id: "u1", category_id: "mercado", amount: 0, month: 12, year: 2026 });
    expect(de("budgets", "delete")).toHaveLength(0);
  });

  it("erro do banco volta como mensagem", async () => {
    db.erro.budgets = { message: "sem permissão" };
    expect(await salvarLimite({ userId: "u1", categoryId: "mercado", amount: 1, mes: dez, registroDoMes: null })).toEqual({ error: "sem permissão" });
  });
});

describe("grupo", () => {
  it("novo: grupo, teto e as categorias", async () => {
    expect(
      await salvarGrupo({ userId: "u1", grupoId: null, nome: "Lazer", teto: 1000, mes: dez, tetoDoMes: null, categorias: ["lazer", "roupas"], membrosAtuais: [] }),
    ).toEqual({});
    expect(de("budget_groups", "insert")[0].args[0]).toEqual({ user_id: "u1", name: "Lazer" });
    expect(de("budget_group_limits", "insert")[0].args[0]).toEqual({ group_id: "g-novo", user_id: "u1", amount: 1000, month: 12, year: 2026 });
    const ups = de("budget_group_categories", "upsert");
    expect(ups.map((c) => (c.args[0] as { category_id: string }).category_id)).toEqual(["lazer", "roupas"]);
    expect(ups[0].args[0]).toMatchObject({ group_id: "g-novo", user_id: "u1" });
    expect(ups[0].args[1]).toEqual({ onConflict: "user_id,category_id" });
  });

  it("editar: atualiza o nome e o teto do mês, entra quem é novo e sai quem foi desmarcado", async () => {
    const membrosAtuais = [
      { id: "m1", group_id: "g1", category_id: "lazer", created_at: "2026-10-01T12:00:00Z" },
      { id: "m2", group_id: "g1", category_id: "roupas", created_at: "2026-10-01T12:00:00Z" },
    ];
    await salvarGrupo({ userId: "u1", grupoId: "g1", nome: "Lazer & Cuidados", teto: 1100, mes: dez, tetoDoMes: "t9", categorias: ["lazer", "cuidados"], membrosAtuais });
    expect(de("budget_groups", "update")[0].args[0]).toEqual({ name: "Lazer & Cuidados" });
    expect(de("budget_group_limits", "update")[0].args[0]).toEqual({ amount: 1100 });
    // Quem já estava (lazer) não é regravado: o mês de entrada fica.
    expect(de("budget_group_categories", "upsert").map((c) => (c.args[0] as { category_id: string }).category_id)).toEqual(["cuidados"]);
    expect(de("budget_group_categories", "delete")[0].filtros).toContainEqual(["eq", ["id", "m2"]]);
  });

  it("teto falhando num grupo novo apaga o grupo", async () => {
    db.erro["budget_group_limits:insert"] = { message: "falhou" };
    expect(await salvarGrupo({ userId: "u1", grupoId: null, nome: "X", teto: 10, mes: dez, tetoDoMes: null, categorias: ["a"], membrosAtuais: [] })).toEqual({ error: "falhou" });
    expect(de("budget_groups", "delete")[0].filtros).toContainEqual(["eq", ["id", "g-novo"]]);
  });

  it("categoria falhando: salvo em parte", async () => {
    db.erro["budget_group_categories:upsert"] = { message: "falhou" };
    expect(await salvarGrupo({ userId: "u1", grupoId: "g1", nome: "X", teto: 10, mes: dez, tetoDoMes: "t9", categorias: ["a"], membrosAtuais: [] })).toEqual({
      error: "falhou",
      parcial: true,
    });
  });

  it("excluir", async () => {
    expect(await excluirGrupo("g1")).toEqual({});
    expect(de("budget_groups", "delete")[0].filtros).toContainEqual(["eq", ["id", "g1"]]);
  });
});

describe("leitura", () => {
  it("lê tudo o que a tela precisa, as despesas da janela em páginas", async () => {
    const { result } = renderHook(() => useOrcamento("u1", dez));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    const { dados } = result.current;
    expect(result.current.erro).toBe(false);
    expect(result.current.mesDosDados).toEqual(dez);
    expect(dados.categorias).toEqual([{ id: "mercado", name: "Mercado" }]);
    expect(dados.limites).toEqual([{ id: "l1", category_id: "mercado", amount: 1200, month: 9, year: 2026 }]);
    expect(dados.tetos[0].amount).toBe(1000);
    expect(dados.despesas[0]).toMatchObject({ id: "x1", amount: 862.35 });
    expect(dados.pagamentosDeDivida).toEqual(["divida"]);
    expect(dados.compromissosAbertos).toEqual([{ category_id: "contas", amount: 214.37, due_date: "2026-12-28" }]);
    expect(dados.compromissosForaDoApp).toEqual([{ category_id: "contas", amount: 200, paid_amount: 231, paid_at: "2026-12-10T15:00:00+00:00" }]);
    const tx = de("transactions", "select")[0];
    expect(String(tx.args[0])).toMatch(/\brepasse_id\b/);
    expect(tx.filtros).toContainEqual(["eq", ["type", "expense"]]);
    expect(tx.filtros).toContainEqual(["gte", ["date", "2026-09-01"]]);
    expect(tx.filtros).toContainEqual(["lte", ["date", "2026-12-31"]]);
    expect(tx.filtros.some(([p]) => p === "range")).toBe(true);
    const cats = de("categories", "select")[0];
    expect(cats.filtros).toContainEqual(["or", ["type.eq.expense,type.is.null"]]);
  });

  it("erro numa leitura é erro da tela", async () => {
    db.erro.budgets = { message: "falhou" };
    const { result } = renderHook(() => useOrcamento("u1", dez));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });
});
