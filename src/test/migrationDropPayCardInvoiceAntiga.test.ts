// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// A pay_card_invoice antiga (6 parâmetros, o primeiro era a família) continuou no banco depois da
// etapa 1. Ela roda como dono e não confere se a conta é do usuário. O app chama só a nova, de 5
// parâmetros (migration 20261215120000). Esta migration apaga a antiga e mais nada.
const FILE = "supabase/migrations/20261216090000_drop_pay_card_invoice_antiga.sql";
const NOVA = "supabase/migrations/20261215120000_family_optional.sql";
const ANTIGA = "public.pay_card_invoice(uuid, text, numeric, date, uuid, uuid[])";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
});

it("não apaga linha, tabela nem coluna", () => {
  expect(sql()).not.toBe("");
  expect(sql()).not.toMatch(/delete\s+from|drop\s+table|drop\s+column|truncate/i);
});

it("apaga só a versão de 6 parâmetros", () => {
  const drops = sql().match(/drop function[^;]*;/gi) ?? [];
  expect(drops).toEqual([`drop function if exists ${ANTIGA};`]);
});

it("antes de apagar, confere que a nova existe com a assinatura da migration 20261215120000", () => {
  const grant = readFileSync(NOVA, "utf8").match(/grant execute on function (public\.pay_card_invoice\([^)]*\)) to authenticated;/i);
  expect(grant).not.toBeNull();
  const nova = grant![1];
  const check = sql().indexOf(`to_regprocedure('${nova}') is null`);
  expect(check).toBeGreaterThan(-1);
  expect(check).toBeLessThan(sql().indexOf("drop function"));
});

it("o app chama a nova, sem a família", () => {
  const src = readFileSync("src/modules/financas/components/cartoes/PagarFaturaDialog.tsx", "utf8");
  const call = src.match(/rpc\("pay_card_invoice",\s*\{([\s\S]*?)\}\);/);
  expect(call).not.toBeNull();
  const keys = [...call![1].matchAll(/(p_\w+)\s*:/g)].map((m) => m[1]);
  expect(keys).toEqual(["p_description", "p_amount", "p_date", "p_account_id", "p_pending_ids"]);
});

it("no fim confere que sobrou uma pay_card_invoice só", () => {
  expect(sql()).toMatch(/p\.proname = 'pay_card_invoice'/i);
  expect(sql()).toMatch(/if n <> 1 then raise exception/i);
  expect(sql().search(/if n <> 1/i)).toBeGreaterThan(sql().indexOf("drop function"));
});

it("o PostgREST recarrega antes do commit", () => {
  expect(sql()).toMatch(/notify pgrst, 'reload schema';\s*commit;/i);
});
