// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Pontos de valor dos investimentos (o histórico do gráfico) e o recálculo do valor de hoje.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md (seção "Banco").
const FILE = "supabase/migrations/20261218120000_investment_values.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");
const table = (name: string) => sql().match(new RegExp(`create table public\\.${name}\\s*\\(([\\s\\S]*?)\\n\\);`, "i"))?.[1] ?? "";
// Corpo de uma função: do "create or replace function public.<nome>(" até o "$fn$;" que a fecha.
const fn = (name: string) => sql().match(new RegExp(`create or replace function public\\.${name}\\(([\\s\\S]*?)\\$fn\\$;`, "i"))?.[1] ?? "";

it("roda numa transação só e recarrega o PostgREST no fim", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
});

it("investment_values: um ponto de valor por linha, apagado junto com o investimento", () => {
  const t = table("investment_values");
  expect(t).toMatch(/investment_id uuid not null references public\.investments \(id\) on delete cascade/i);
  expect(t).toMatch(/user_id uuid not null default auth\.uid\(\)/i);
  expect(t).toMatch(/valor_em date not null/i);
  expect(t).toMatch(/valor numeric\(14,2\) not null check \(valor >= 0\)/i);
  expect(t).toMatch(/check \(origem in \('manual','abertura','resgate','legado'\)\)/i);
  expect(t).toMatch(/transaction_id uuid references public\.transactions \(id\) on delete cascade/i);
  expect(sql()).toMatch(/create unique index \w+\s+on public\.investment_values \(investment_id, valor_em\)\s+where origem <> 'resgate'/i);
  expect(sql()).toMatch(/before update on public\.investment_values\s+for each row execute function public\.set_updated_at_timestamp\(\)/i);
});

it("pontos só se leem pela RLS; gravar é só pelas funções", () => {
  expect(sql()).toMatch(/alter table public\.investment_values enable row level security/i);
  expect(sql()).toMatch(/create policy \w+\s+on public\.investment_values for select to authenticated\s+using \(user_id = auth\.uid\(\)\)/i);
  expect(sql()).not.toMatch(/on public\.investment_values for (insert|update|delete|all)/i);
});

it("movimentos ganham consolidado_em, preenchido nos antigos e gravado pelo gatilho ao consolidar", () => {
  expect(sql()).toMatch(/alter table public\.investment_movements add column if not exists consolidado_em timestamptz/i);
  expect(sql()).toMatch(/update public\.investment_movements set consolidado_em = created_at where consolidado_em is null/i);
  const g = fn("apply_investment_movement");
  expect(g).toMatch(/set consolidated = true, consolidado_em = now\(\)/i);
  expect(g).toMatch(/set consolidated = false, consolidado_em = null/i);
});

it("_invest_recompute: ponto mais recente, movimentos registrados depois dele, e é interna", () => {
  const r = fn("_invest_recompute");
  expect(r).toMatch(/order by valor_em desc, updated_at desc/i);
  expect(r).toMatch(/m\.date > p\.valor_em or \(m\.date = p\.valor_em and m\.consolidado_em > p\.updated_at\)/i);
  expect(r).toMatch(/set unrealized_pnl = p\.valor \+ v_depois - amount_invested/i);
  expect(sql()).toMatch(/revoke execute on function public\._invest_recompute\(uuid\) from public, anon, authenticated/i);
});

it("funções novas: rodam como dono, exigem login e ficam abertas ao app", () => {
  for (const [nome, assinatura] of [
    ["invest_set_values", "date, jsonb, date"],
    ["invest_delete_value", "uuid"],
    ["invest_create", "text, text, text, numeric, date, text, numeric, numeric, date, date"],
  ]) {
    const f = fn(nome);
    expect(f, nome).toMatch(/security definer set search_path = public/i);
    expect(f, nome).toMatch(/auth\.uid\(\) is null/i);
    expect(sql(), nome).toMatch(new RegExp(`grant execute on function public\\.${nome}\\(${assinatura.replace(/,/g, ",")}\\) to authenticated`, "i"));
  }
});

it("invest_set_values troca o ponto do dia e não aceita data antes do começo do investimento", () => {
  const f = fn("invest_set_values");
  expect(f).toMatch(/on conflict \(investment_id, valor_em\) where origem <> 'resgate' do update/i);
  // Salvar de novo o mesmo valor não mexe no ponto (nem na hora dele, que ordena os movimentos do dia).
  expect(f).toMatch(/where investment_values\.valor is distinct from excluded\.valor/i);
  expect(f).toMatch(/data antes do inicio do investimento/i);
  expect(f).toMatch(/p_data > current_date/i);
});

it("invest_delete_value não apaga o ponto do resgate", () => {
  expect(fn("invest_delete_value")).toMatch(/desfaca o resgate para tirar este valor/i);
});

it("invest_create grava a abertura e o primeiro ponto", () => {
  const f = fn("invest_create");
  expect(f).toMatch(/'abertura'/);
  expect(f).toMatch(/insert into public\.investment_values/i);
  // O "vale hoje" é de hoje (a data do app), não do "desde".
  expect(f).toMatch(/values \(auth\.uid\(\), v_id, v_hoje_em, v_hoje, 'abertura'\)/i);
  expect(f).toMatch(/v_hoje_em date := coalesce\(p_hoje, current_date\)/i);
});

it("tudo o que muda dinheiro ou ponto recalcula o valor de hoje", () => {
  for (const nome of ["invest_contribute", "invest_redeem", "invest_settle", "invest_delete_movement", "invest_set_values", "invest_delete_value"]) {
    expect(fn(nome), nome).toMatch(/perform public\._invest_recompute\(/i);
  }
});

it("aporte continua nascendo pendente e só depois vira pago (o conserto de agosto)", () => {
  const f = fn("invest_contribute");
  expect(f).toMatch(/'pending', p_investment_id/i);
  expect(f.indexOf("insert into public.investment_movements")).toBeLessThan(f.search(/set status = 'paid'/i));
});

it("resgate vira ponto; confirmar leva o movimento para hoje; desfazer tira o ponto do resgate", () => {
  expect(fn("invest_redeem")).toMatch(/insert into public\.investment_values[\s\S]*'resgate', v_tx/i);
  expect(fn("invest_settle")).toMatch(/update public\.investment_movements set date = v_hoje_em/i);
  const d = fn("invest_delete_movement");
  expect(d.search(/delete from public\.investment_values where transaction_id = p_transaction_id/i)).toBeGreaterThan(-1);
  expect(d.search(/delete from public\.investment_values/i)).toBeLessThan(d.search(/delete from public\.transactions/i));
});

it("excluir investimento só trava com aporte ou resgate", () => {
  const f = fn("invest_delete");
  expect(f).toMatch(/kind in \('aporte','resgate'\)/i);
  expect(f).toMatch(/delete from public\.investment_movements where investment_id = p_investment_id and kind = 'abertura'/i);
});

it("os dois reparos estão lá, o de agosto antes do da abertura", () => {
  const agosto = sql().search(/where m\.consolidated = false and t\.status = 'paid'/i);
  const abertura = sql().search(/insert into public\.investment_movements[\s\S]{0,400}'abertura'[\s\S]{0,400}from public\.investments i/i);
  expect(agosto).toBeGreaterThan(-1);
  expect(abertura).toBeGreaterThan(agosto);
});

it("não cita família", () => {
  expect(sql()).not.toMatch(/family/i);
});

describe("pequenos acertos (19/12)", () => {
  it("o primeiro ponto com data passada guarda antes o valor que o app tinha (legado), na data de hoje", () => {
    const f = fn("invest_set_values");
    expect(f).toMatch(/p_hoje date default null/i);
    expect(f).toMatch(/v_hoje_em date := coalesce\(p_hoje, current_date\)/i);
    expect(f).toMatch(/'legado'/);
    expect(f.search(/'legado'/)).toBeLessThan(f.search(/'manual'\)/));
  });
  it("o limite do valor cabe no numeric(14,2)", () => expect(fn("invest_set_values")).toMatch(/v_valor > 999999999999\.99/i));
  it("resgate e confirmação usam a data de hoje do app (o banco está em UTC); as versões antigas saem", () => {
    expect(sql()).toMatch(/drop function if exists public\.invest_redeem\(uuid, uuid, numeric, numeric, text\);/i);
    expect(sql()).toMatch(/drop function if exists public\.invest_settle\(uuid\);/i);
    const r = fn("invest_redeem");
    expect(r).toMatch(/p_description text default null, p_hoje date default null/i);
    expect(r).not.toMatch(/current_date,/i);
    expect(r).toMatch(/v_hoje_em, p_account_id/i);
    expect(fn("invest_settle")).toMatch(/set status = 'paid', date = v_hoje_em/i);
    expect(sql()).toMatch(/grant execute on function public\.invest_redeem\(uuid, uuid, numeric, numeric, text, date\) to authenticated/i);
    expect(sql()).toMatch(/grant execute on function public\.invest_settle\(uuid, date\) to authenticated/i);
  });
});
