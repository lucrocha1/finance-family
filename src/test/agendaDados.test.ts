import { renderHook, waitFor } from "@testing-library/react";
import { vi, type Mock } from "vitest";

// Leitura da Agenda e as funções do banco que a tela chama.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md.

type Chamada = { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[],
  erro: {} as Record<string, unknown>,
  rpc: null as unknown as Mock,
}));

vi.mock("@/integrations/supabase/client", () => {
  db.rpc = vi.fn(async () => ({ data: "novo-id", error: null }));
  const tem = (c: Chamada, metodo: string, coluna?: string) =>
    c.filtros.some(([p, a]) => p === metodo && (coluna === undefined || a[0] === coluna));
  const compromisso = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    user_id: "u1",
    description: `Compromisso ${id}`,
    amount: "21.90",
    due_date: "2026-12-21",
    type: "payable",
    recurrence: "monthly",
    recurrence_day: 21,
    category_id: null,
    is_paid: false,
    paid_at: null,
    paid_amount: null,
    transaction_id: null,
    family_id: null,
    created_at: "2026-12-01T10:00:00Z",
    ...extra,
  });
  const responder = (c: Chamada) => {
    if (c.table === "scheduled_payments") {
      // O do mês e os em aberto até hoje + 7 se cruzam no "spotify".
      if (tem(c, "not")) return [compromisso("spotify"), compromisso("atrasado", { due_date: "2026-11-30" })];
      return [
        compromisso("spotify"),
        compromisso("internet", { is_paid: true, paid_amount: "119.90", paid_at: "2026-12-10T15:00:00+00:00", transaction_id: "tx-internet" }),
      ];
    }
    if (c.table === "transactions") {
      if (tem(c, "in", "id")) return [{ id: "tx-internet", account_id: "nubank" }];
      if (tem(c, "in", "card_id")) return tem(c, "gte", "date") ? [{ id: "k1", card_id: "nubank-card", amount: "2341.80", status: "pending", date: "2026-12-10" }] : [];
      return [{ id: "luz", description: "Conta de luz", amount: "214.37", date: "2026-12-10", type: "expense", transfer_direction: null, investment_id: null, account_id: "itau", repasse_id: null }];
    }
    if (c.table === "debts")
      return [{ id: "d1", user_id: "u1", name: "Empréstimo", original_amount: "5000", amount_paid: "0", start_date: "2026-08-05", status: "active", priority: "high", direction: "i_owe", type: "loan" }];
    if (c.table === "cards") return [{ id: "nubank-card", name: "Nubank", closing_day: 23, due_day: 30 }];
    if (c.table === "accounts") return [{ id: "nubank", name: "Nubank" }];
    if (c.table === "categories") return [{ id: "assinaturas", name: "Assinaturas", type: "expense" }];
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

import { useAgenda, paraCompromisso } from "@/modules/financas/hooks/useAgenda";
import {
  desfazerCompromisso,
  excluirCompromisso,
  marcarTransacaoPaga,
  pagarCompromisso,
  salvarCompromisso,
} from "@/modules/financas/lib/agendaBanco";

import { aporte, transacao } from "./agendaFixture";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 22, 30));
  db.calls.length = 0;
  db.erro = {};
  db.rpc.mockClear();
});

afterEach(() => vi.useRealTimers());

describe("funções do banco", () => {
  it("pagar manda os parâmetros e o hoje do app", async () => {
    const r = await pagarCompromisso({ id: "c1", amount: 21.9, date: "2026-12-21", accountId: "nubank", categoryId: "assinaturas", notes: "pix" });
    expect(db.rpc).toHaveBeenCalledWith("schedule_pay", {
      p_id: "c1",
      p_amount: 21.9,
      p_date: "2026-12-21",
      p_account_id: "nubank",
      p_category_id: "assinaturas",
      p_notes: "pix",
      p_hoje: "2026-12-21",
    });
    expect(r).toEqual({ transacaoId: "novo-id" });
  });

  it("pagar fora do app devolve transação nula", async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await pagarCompromisso({ id: "c1", amount: 21.9, date: "2026-12-21", accountId: null, categoryId: null, notes: null })).toEqual({ transacaoId: null });
  });

  it("desfazer e o erro do banco", async () => {
    expect(await desfazerCompromisso("c1")).toEqual({});
    expect(db.rpc).toHaveBeenCalledWith("schedule_undo", { p_id: "c1" });
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: "compromisso ja esta pago" } });
    expect(await pagarCompromisso({ id: "c1", amount: 1, date: "2026-12-21", accountId: null, categoryId: null, notes: null })).toEqual({
      error: "compromisso ja esta pago",
    });
  });
});

describe("salvar e excluir compromisso", () => {
  const campos = { description: "Academia", amount: 119.9, due_date: "2026-12-22", type: "payable", recurrence: "monthly", category_id: "saude" };

  it("novo: insert com o dono e só os campos do formulário", async () => {
    expect(await salvarCompromisso({ id: null, userId: "u1", description: "Academia", amount: 119.9, dueDate: "2026-12-22", type: "payable", recurrence: "monthly", categoryId: "saude" })).toEqual({});
    const c = db.calls.find((x) => x.table === "scheduled_payments")!;
    expect(c.op).toBe("insert");
    expect(c.args[0]).toEqual({ user_id: "u1", ...campos });
  });

  it("edição: update pelo id sem mexer no pagamento", async () => {
    await salvarCompromisso({ id: "c1", userId: "u1", description: "Academia", amount: 119.9, dueDate: "2026-12-22", type: "payable", recurrence: "monthly", categoryId: "saude" });
    const c = db.calls.find((x) => x.table === "scheduled_payments")!;
    expect(c.op).toBe("update");
    expect(c.args[0]).toEqual(campos);
    expect(c.filtros).toContainEqual(["eq", ["id", "c1"]]);
  });

  it("erro ao salvar volta como mensagem; excluir pelo id", async () => {
    db.erro.scheduled_payments = { message: "sem permissão" };
    expect(await salvarCompromisso({ id: null, userId: "u1", description: "X", amount: 1, dueDate: "2026-12-22", type: "payable", recurrence: "once", categoryId: null })).toEqual({
      error: "sem permissão",
    });
    db.erro = {};
    expect(await excluirCompromisso("c1")).toEqual({});
    const c = db.calls.at(-1)!;
    expect(c).toMatchObject({ table: "scheduled_payments", op: "delete" });
    expect(c.filtros).toContainEqual(["eq", ["id", "c1"]]);
  });
});

describe("transação pendente", () => {
  it("aporte confirma pela função de Investimentos (a trava do extrato recusa o update)", async () => {
    expect(await marcarTransacaoPaga(aporte, "2026-12-21")).toEqual({});
    expect(db.rpc).toHaveBeenCalledWith("invest_settle", expect.objectContaining({ p_transaction_id: "aporte" }));
    expect(db.calls.some((c) => c.op === "update")).toBe(false);
  });

  it("despesa futura paga hoje: a data passa para hoje", async () => {
    await marcarTransacaoPaga(transacao({ id: "t9", type: "expense", amount: 50, date: "2026-12-28" }), "2026-12-21");
    const c = db.calls.find((x) => x.op === "update")!;
    expect(c.table).toBe("transactions");
    expect(c.args[0]).toEqual({ status: "paid", date: "2026-12-21" });
    expect(c.filtros).toContainEqual(["eq", ["id", "t9"]]);
  });
});

describe("leitura", () => {
  it("paraCompromisso normaliza números, nulos e as colunas de antes da migration", () => {
    expect(
      paraCompromisso({ id: "a", description: "X", amount: "21.90", due_date: "2026-12-21", type: "payable", recurrence: null, is_paid: null, category_id: null, paid_at: null }),
    ).toEqual({
      id: "a",
      description: "X",
      amount: 21.9,
      due_date: "2026-12-21",
      type: "payable",
      recurrence: "once",
      recurrence_day: null,
      category_id: null,
      is_paid: false,
      paid_at: null,
      paid_amount: null,
      transaction_id: null,
      conta_id: null,
    });
  });

  const mes = { inicio: "2026-12-01", fim: "2026-12-31" };

  it("junta o que se repete, põe a conta no pago, monta as faturas e lê as dívidas ativas", async () => {
    const { result } = renderHook(() => useAgenda("u1", mes, "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    const { dados } = result.current;
    expect(result.current.erro).toBe(false);
    expect(dados.compromissos.map((c) => c.id).sort()).toEqual(["atrasado", "internet", "spotify"]);
    expect(dados.compromissos.find((c) => c.id === "internet")).toMatchObject({ conta_id: "nubank", paid_amount: 119.9, is_paid: true });
    expect(dados.transacoes).toEqual([expect.objectContaining({ id: "luz", amount: 214.37 })]);
    expect(dados.dividas.map((d) => d.id)).toEqual(["d1"]);
    expect(dados.cartoes[0].faturas.find((f) => f.situacao === "aberta")).toMatchObject({ pendente: 2341.8, vencimento: "2026-12-30" });
    expect(dados.contas).toEqual([{ id: "nubank", name: "Nubank" }]);
    expect(dados.categorias).toEqual([{ id: "assinaturas", name: "Assinaturas", type: "expense" }]);
    const abertos = db.calls.find((c) => c.table === "scheduled_payments" && c.filtros.some(([p]) => p === "not"))!;
    expect(abertos.filtros).toContainEqual(["not", ["is_paid", "is", true]]);
    expect(abertos.filtros).toContainEqual(["lte", ["due_date", "2026-12-28"]]);
    expect(db.calls.find((c) => c.table === "debts")!.filtros).toContainEqual(["eq", ["status", "active"]]);
  });

  it.each(["debts", "cards", "accounts", "categories"])("erro ao ler %s também é erro (a tela não diz 'nada atrasado' faltando conta)", async (tabela) => {
    db.erro[tabela] = { message: "falhou" };
    const { result } = renderHook(() => useAgenda("u1", mes, "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });

  it("erro na leitura dos compromissos", async () => {
    db.erro.scheduled_payments = { message: "falhou" };
    const { result } = renderHook(() => useAgenda("u1", mes, "2026-12-21"));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });
});
