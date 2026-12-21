// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Agenda: pagar e desfazer um compromisso por funções do banco, e as travas da transação e do compromisso.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md (seção "Banco").
const FILE = "supabase/migrations/20261221130000_schedule_pay.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");
const fn = (name: string) => sql().match(new RegExp(`create or replace function public\\.${name}\\(([\\s\\S]*?)\\$fn\\$;`, "i"))?.[1] ?? "";

it("roda numa transação só, recarrega o PostgREST e não cita família", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
  expect(body).not.toMatch(/family/i);
});

it("não grava status no compromisso (a coluna não existe no banco)", () => {
  expect(sql()).toMatch(/update public\.scheduled_payments/i);
  for (const update of sql().match(/update public\.scheduled_payments[^;]*;/gi) ?? []) {
    expect(update).not.toMatch(/\bstatus\b/i);
  }
});

it("as três colunas novas do compromisso", () => {
  const s = sql();
  expect(s).toMatch(/add column if not exists transaction_id uuid references public\.transactions \(id\) on delete set null/i);
  expect(s).toMatch(/add column if not exists paid_amount numeric/i);
  expect(s).toMatch(/add column if not exists recurrence_day smallint/i);
  expect(s).toMatch(/recurrence_day between 1 and 31/i);
});

it("as duas funções rodam como dono, exigem login e ficam abertas ao app", () => {
  for (const [nome, assinatura] of [
    ["schedule_pay", "uuid, numeric, date, uuid, uuid, text, date"],
    ["schedule_undo", "uuid"],
  ]) {
    const f = fn(nome);
    expect(f, nome).toMatch(/security definer set search_path = public/i);
    expect(f, nome).toMatch(/auth\.uid\(\) is null/i);
    expect(sql(), nome).toMatch(new RegExp(`revoke execute on function public\\.${nome}\\(${assinatura}\\) from public, anon`, "i"));
    expect(sql(), nome).toMatch(new RegExp(`grant execute on function public\\.${nome}\\(${assinatura}\\) to authenticated`, "i"));
  }
});

it("pagar: posse, ainda não pago, categoria com conta, transação no sentido certo e o próximo", () => {
  const f = fn("schedule_pay");
  expect(f).toMatch(/from public\.scheduled_payments where id = p_id and user_id = auth\.uid\(\)/i);
  expect(f).toMatch(/from public\.accounts where id = p_account_id and user_id = auth\.uid\(\)/i);
  expect(f).toMatch(/from public\.categories where id = p_category_id and user_id = auth\.uid\(\)/i);
  expect(f).toMatch(/ja esta pago/i);
  expect(f).toMatch(/categoria obrigatoria/i);
  expect(f).toMatch(/set_config\('app\.schedule_ctx', 'on', true\)/i);
  expect(f).toMatch(/insert into public\.transactions/i);
  expect(f).toMatch(/case when \w+\.type = 'receivable' then 'income' else 'expense' end/i);
  expect(f).toMatch(/'paid'/i);
  expect(f).toMatch(/at time zone 'America\/Sao_Paulo'/i);
  expect(f).toMatch(/insert into public\.scheduled_payments[\s\S]*recurrence_day/i);
});

it("desfazer: zera o pagamento e apaga só a transação do próprio usuário", () => {
  const f = fn("schedule_undo");
  expect(f).toMatch(/set_config\('app\.schedule_ctx', 'on', true\)/i);
  expect(f).toMatch(/paid_amount = null/i);
  expect(f).toMatch(/transaction_id = null/i);
  expect(f).toMatch(/delete from public\.transactions where id = \w+ and user_id = auth\.uid\(\)/i);
});

it("trava da transação: fora das funções não apaga nem muda valor, tipo, situação ou data", () => {
  const f = fn("guard_schedule_tx");
  expect(f).toMatch(/current_setting\('app\.schedule_ctx', true\)/i);
  expect(f).toMatch(/from public\.scheduled_payments where transaction_id = old\.id/i);
  for (const campo of ["amount", "type", "status", "date"]) expect(f, campo).toMatch(new RegExp(`new\\.${campo} is distinct from old\\.${campo}`, "i"));
  expect(f).toMatch(/tg_op = 'DELETE'/i);
  expect(sql()).toMatch(/create trigger trg_guard_schedule_tx\s+before update or delete on public\.transactions/i);
});

it("trava do compromisso: pagamento só pelas funções e o dia da repetição", () => {
  const f = fn("guard_scheduled_payment");
  expect(f).toMatch(/current_setting\('app\.schedule_ctx', true\)/i);
  for (const campo of ["is_paid", "paid_at", "paid_amount", "transaction_id"]) expect(f, campo).toMatch(new RegExp(`new\\.${campo}`, "i"));
  expect(f).toMatch(/new\.recurrence_day := extract\(day from new\.due_date\)/i);
  expect(f).toMatch(/new\.due_date is distinct from old\.due_date/i);
  expect(sql()).toMatch(/create trigger trg_guard_scheduled_payment\s+before insert or update on public\.scheduled_payments/i);
});
