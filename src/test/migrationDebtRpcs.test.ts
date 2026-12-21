// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Funções de dívida no banco (pagar, desfazer, renegociar, excluir) e a trava das transações de pagamento.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md (seção "Banco").
const FILE = "supabase/migrations/20261221120000_debt_rpcs.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");
const fn = (name: string) => sql().match(new RegExp(`create or replace function public\\.${name}\\(([\\s\\S]*?)\\$fn\\$;`, "i"))?.[1] ?? "";

it("roda numa transação só, recarrega o PostgREST e não cita família", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
  expect(body).not.toMatch(/family/i);
});

it("a dívida nova aponta para a renegociada", () => {
  expect(sql()).toMatch(/alter table public\.debts add column if not exists renegotiated_from uuid references public\.debts \(id\) on delete set null/i);
});

it("as quatro funções rodam como dono, exigem login e ficam abertas ao app", () => {
  for (const [nome, assinatura] of [
    ["debt_pay", "uuid, numeric, date, uuid, int, text, date"],
    ["debt_undo_payment", "uuid"],
    ["debt_renegotiate", "uuid, numeric, int, date, numeric, date"],
    ["debt_delete", "uuid"],
  ]) {
    const f = fn(nome);
    expect(f, nome).toMatch(/security definer set search_path = public/i);
    expect(f, nome).toMatch(/auth\.uid\(\) is null/i);
    expect(sql(), nome).toMatch(new RegExp(`revoke execute on function public\\.${nome}\\(${assinatura}\\) from public, anon`, "i"));
    expect(sql(), nome).toMatch(new RegExp(`grant execute on function public\\.${nome}\\(${assinatura}\\) to authenticated`, "i"));
  }
});

it("pagar: posse, em aberto, até o restante, só a próxima parcela, conta do usuário", () => {
  const f = fn("debt_pay");
  expect(f).toMatch(/user_id = auth\.uid\(\)/i);
  expect(f).toMatch(/status <> 'active'/i);
  expect(f).toMatch(/valor maior que o restante/i);
  expect(f).toMatch(/p_installment <> coalesce\(d\.installments_paid, 0\) \+ 1/i);
  expect(f).toMatch(/from public\.accounts where id = p_account_id and user_id = auth\.uid\(\)/i);
});

it("pagar com conta: lança a transação como hoje e liga ao pagamento", () => {
  const f = fn("debt_pay");
  expect(f).toMatch(/set_config\('app\.debt_ctx', 'on', true\)/i);
  expect(f).toMatch(/'Recebimento de dívida — '/);
  expect(f).toMatch(/'Pagamento de dívida — '/);
  expect(f).toMatch(/'paid'/);
  expect(f).toMatch(/insert into public\.debt_payments \(debt_id, amount, date, installment_number, notes, user_id, transaction_id\)/i);
  expect(f.search(/insert into public\.transactions/i)).toBeLessThan(f.search(/insert into public\.debt_payments/i));
});

it("desfazer: a renegociada fica congelada; o pagamento sai antes da transação", () => {
  const f = fn("debt_undo_payment");
  expect(f).toMatch(/status = 'renegotiated'/i);
  expect(f).toMatch(/set_config\('app\.debt_ctx', 'on', true\)/i);
  expect(f.search(/delete from public\.debt_payments/i)).toBeGreaterThan(-1);
  expect(f.search(/delete from public\.debt_payments/i)).toBeLessThan(f.search(/delete from public\.transactions/i));
});

it("desfazer só apaga transação do próprio usuário (a função passa por cima da RLS)", () => {
  expect(fn("debt_undo_payment")).toMatch(/delete from public\.transactions where id = v_tx and user_id = auth\.uid\(\)/i);
});

it("renegociar parcelado recusa a primeira parcela num dia que o mês seguinte não tem (29 a 31)", () => {
  const f = fn("debt_renegotiate");
  expect(f).toMatch(/\(\(p_first_due - interval '1 month'\)::date \+ interval '1 month'\)::date <> p_first_due/i);
  expect(f).toMatch(/escolha um dia ate 28/i);
});

it("renegociar: só em aberto; nasce um empréstimo ligado; a antiga vira renegociada", () => {
  const f = fn("debt_renegotiate");
  expect(f).toMatch(/status <> 'active'/i);
  expect(f).toMatch(/insert into public\.debts/i);
  expect(f).toMatch(/'loan'/);
  expect(f).toMatch(/round\(p_total \/ p_installments, 2\)/i);
  expect(f).toMatch(/renegotiated_from/i);
  expect(f).toMatch(/update public\.debts set status = 'renegotiated' where id = d\.id/i);
});

it("excluir: só sem pagamentos; a renegociada não; excluir a nova desfaz a renegociação", () => {
  const f = fn("debt_delete");
  expect(f).toMatch(/exists \(select 1 from public\.debt_payments where debt_id = p_debt_id\)/i);
  expect(f).toMatch(/desfaca/i);
  expect(f).toMatch(/status = 'renegotiated'/i);
  expect(f.search(/delete from public\.debts where id = p_debt_id/i)).toBeLessThan(f.search(/set status = 'active'/i));
});

it("trava: transação de pagamento de dívida só muda pelas funções", () => {
  const g = fn("guard_debt_tx");
  expect(g).toMatch(/current_setting\('app\.debt_ctx', true\)/i);
  expect(g).toMatch(/from public\.debt_payments where transaction_id = old\.id/i);
  expect(g).toMatch(/tg_op = 'DELETE'/i);
  for (const c of ["amount", "type", "status", "date"]) expect(g, c).toMatch(new RegExp(`new\\.${c} is distinct from old\\.${c}`, "i"));
  expect(sql()).toMatch(/create trigger trg_guard_debt_tx\s+before update or delete on public\.transactions/i);
});
