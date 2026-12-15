// @vitest-environment node
import { readFileSync } from "node:fs";

// Migration da etapa 1 (spec docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md):
// afrouxa o banco sem apagar nada. Roda no banco de produção, pelo SQL Editor.
const sql = () =>
  readFileSync("supabase/migrations/20261215120000_family_optional.sql", "utf8").replace(/--.*$/gm, "");

const payCardInvoiceParams = () => {
  const m = sql().match(/create or replace function public\.pay_card_invoice\(([^)]*)\)/i);
  return m ? m[1] : "";
};

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
});

it("não apaga linha, tabela nem coluna", () => {
  expect(sql()).not.toMatch(/delete\s+from|drop\s+table|drop\s+column|truncate/i);
});

it("tira as chaves para families (menos a de family_members) e o not null de family_id", () => {
  expect(sql()).toMatch(/confrelid\s*=\s*'public\.families'::regclass/);
  expect(sql()).toMatch(/conrelid\s*<>\s*'public\.family_members'::regclass/);
  expect(sql()).toMatch(/drop not null/i);
});

it("orçamento passa a ser único por usuário e aborta se houver duplicata", () => {
  expect(sql()).toMatch(/unique\s*\(\s*user_id,\s*category_id,\s*month,\s*year\s*\)/i);
  expect(sql()).toMatch(/raise exception 'orcamento duplicado/i);
  expect(sql()).toMatch(/budgets_category_id_month_year_family_id_key/);
});

it("_invest_assert_owner confere posse pela linha, não pela família", () => {
  expect(sql()).toMatch(/if not found then raise exception 'investimento invalido ou nao e seu'/i);
  expect(sql()).not.toMatch(/v_fam is null/);
});

it("pay_card_invoice nova não recebe família", () => {
  const params = payCardInvoiceParams();
  expect(params).not.toBe("");
  expect(params).not.toMatch(/p_family_id/);
  for (const p of ["p_description", "p_amount", "p_date", "p_account_id", "p_pending_ids"]) expect(params).toContain(p);
});

const payCardInvoiceBody = () => {
  const m = sql().match(/create or replace function public\.pay_card_invoice\([^)]*\)[\s\S]*?end \$fn\$;/i);
  return m ? m[0] : "";
};

it("pay_card_invoice nova exige login e conta do próprio usuário", () => {
  const body = payCardInvoiceBody();
  expect(body).toMatch(/if auth\.uid\(\) is null then raise exception/i);
  expect(body).toMatch(/from accounts where id = p_account_id and user_id = auth\.uid\(\)/i);
  expect(sql()).toMatch(
    /revoke execute on function public\.pay_card_invoice\(text, numeric, date, uuid, uuid\[\]\) from public, anon;/i,
  );
});

it("confere que a unicidade antiga de orçamento saiu", () => {
  expect(sql()).toMatch(/raise exception 'unicidade antiga de orcamento ainda existe'/i);
});

it("avisa o PostgREST para ver a função nova", () => {
  expect(sql()).toMatch(/notify pgrst, 'reload schema';\s*commit;/i);
});
