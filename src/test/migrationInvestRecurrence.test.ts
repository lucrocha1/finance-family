// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Aporte recorrente: as RPCs invest_create_recurrence e invest_run_recurrences nunca entraram no banco
// (a migration 20260826100000 não foi aplicada), e o app chama as duas (src/modules/financas/lib/invest.ts).
// Esta migration cria as duas sem família, para sobreviver à etapa 2 (que apaga family_id).
const FILE = "supabase/migrations/20261215130000_invest_recurrence_sem_familia.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

const fnBody = (name: string) => {
  const m = sql().match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?end \\$fn\\$;`, "i"));
  return m ? m[0] : "";
};

const sqlParams = (name: string) => {
  const m = sql().match(new RegExp(`create or replace function public\\.${name}\\(([^)]*)\\)`, "i"));
  return m ? m[1].split(",").map((p) => p.trim().split(/\s+/)[0]).filter(Boolean) : [];
};

const clientParams = (name: string) => {
  const src = readFileSync("src/modules/financas/lib/invest.ts", "utf8");
  const m = src.match(new RegExp(`rpc\\("${name}",\\s*\\{([\\s\\S]*?)\\}\\)`));
  return m ? [...m[1].matchAll(/(p_\w+)\s*:/g)].map((x) => x[1]) : [];
};

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
});

it("não apaga linha, tabela nem coluna", () => {
  expect(sql()).not.toBe("");
  expect(sql()).not.toMatch(/delete\s+from|drop\s+table|drop\s+column|truncate/i);
});

it("não cita família", () => {
  expect(sql()).not.toBe("");
  expect(sql()).not.toMatch(/family/i);
});

it("invest_create_recurrence recebe os mesmos parâmetros que o app manda", () => {
  const params = sqlParams("invest_create_recurrence");
  expect(params).toEqual(["p_investment_id", "p_account_id", "p_amount", "p_day"]);
  expect(clientParams("invest_create_recurrence")).toEqual(params);
});

it("invest_run_recurrences não recebe parâmetro, como o app chama", () => {
  expect(sql()).toMatch(/create or replace function public\.invest_run_recurrences\(\)/i);
  expect(readFileSync("src/modules/financas/lib/invest.ts", "utf8")).toMatch(/rpc\("invest_run_recurrences"\)/);
});

it("as duas rodam como dono, com search_path fixo e exigem login", () => {
  for (const name of ["invest_create_recurrence", "invest_run_recurrences"]) {
    const body = fnBody(name);
    expect(body).toMatch(/security definer/i);
    expect(body).toMatch(/set search_path = public/i);
    expect(body).toMatch(/auth\.uid\(\) is null/i);
  }
});

it("invest_create_recurrence valida valor, dia, conta e posse antes de gravar", () => {
  const body = fnBody("invest_create_recurrence");
  expect(body).toMatch(/raise exception 'valor invalido'/i);
  expect(body).toMatch(/p_day < 1 or p_day > 31/i);
  expect(body).toMatch(/p_account_id is null/i);
  expect(body).toMatch(/_invest_assert_owner\(p_investment_id, p_account_id\)/i);
  expect(body.indexOf("_invest_assert_owner")).toBeLessThan(body.search(/insert into public\.investment_recurrences/i));
  expect(body).toMatch(/insert into public\.investment_recurrences \(investment_id, account_id, user_id, amount, day\)/i);
});

it("invest_run_recurrences só pega regras do próprio usuário e roda uma vez por mês", () => {
  const body = fnBody("invest_run_recurrences");
  expect(body).toMatch(/where user_id = auth\.uid\(\) and active/i);
  expect(body).toMatch(/last_run < date_trunc\('month', current_date\)::date/i);
  expect(body).toMatch(/perform public\.invest_contribute\(/i);
});

it("só usuário logado executa, e o PostgREST recarrega antes do commit", () => {
  expect(sql()).toMatch(
    /revoke execute on function public\.invest_create_recurrence\(uuid, uuid, numeric, int\) from public, anon;/i,
  );
  expect(sql()).toMatch(/grant execute on function public\.invest_create_recurrence\(uuid, uuid, numeric, int\) to authenticated;/i);
  expect(sql()).toMatch(/revoke execute on function public\.invest_run_recurrences\(\) from public, anon;/i);
  expect(sql()).toMatch(/grant execute on function public\.invest_run_recurrences\(\) to authenticated;/i);
  expect(sql()).toMatch(/notify pgrst, 'reload schema';\s*commit;/i);
});
