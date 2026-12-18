// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// A tarefa repetida mantém o entregável; deliverables ganha o índice de user_id.
const FILE = "supabase/migrations/20261218110000_entregaveis_repeticao.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
  expect(body).toContain("notify pgrst, 'reload schema';");
});

it("recria a função da repetição copiando o entregável", () => {
  const body = sql();
  expect(body).toMatch(/create or replace function public\.tasks_repeat_on_status\(\)/i);
  expect(body).toMatch(/insert into public\.tasks \([^)]*deliverable_id/i);
  expect(body).toMatch(/new\.deliverable_id/);
  expect(body).toMatch(/language plpgsql set search_path = public/i);
});

it("não usa security definer nem family_id", () => {
  expect(sql()).not.toMatch(/security definer/i);
  expect(sql()).not.toMatch(/family_id/i);
});

it("indexa deliverables.user_id", () => {
  expect(sql()).toMatch(/create index idx_deliverables_user on public\.deliverables \(user_id\);/i);
});
