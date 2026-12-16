// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Metas: a tabela goals do banco é anterior à migration 20260429022000 (o "create table if not exists"
// não a recriou) e ficou com outros nomes de coluna. Criar meta falhava com PGRST204 ("emoji").
// Esta migration alinha a tabela ao que o app grava.
const FILE = "supabase/migrations/20261215140000_goals_colunas_do_app.sql";

// O que a tabela goals tinha no banco em 15/12/2026, lido pela API (as duas tabelas vazias).
const GOALS_NO_BANCO = [
  "id",
  "user_id",
  "family_id",
  "name",
  "icon",
  "color",
  "target_amount",
  "current_amount",
  "deadline",
  "description",
  "status",
  "created_at",
];

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");
const goalsPage = () => readFileSync("src/modules/financas/pages/Goals.tsx", "utf8");

const keysOf = (objectBody: string) => [...objectBody.matchAll(/(\w+)\s*:/g)].map((m) => m[1]);

// Colunas que o app grava ao criar uma meta: basePayload + o que o insert acrescenta.
const appInsertColumns = () => {
  const src = goalsPage();
  const base = src.match(/const basePayload = \{([\s\S]*?)\};/);
  const extra = src.match(/\.insert\(\{ \.\.\.basePayload, ([^}]*)\}\)/);
  return [...keysOf(base ? base[1] : ""), ...keysOf(extra ? extra[1] : "")];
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

it("renomeia icon para emoji e deadline para target_date só quando a coluna antiga existe e a nova não", () => {
  expect(sql()).toMatch(/alter table public\.goals rename column icon to emoji;/i);
  expect(sql()).toMatch(/alter table public\.goals rename column deadline to target_date;/i);
  expect(sql()).toMatch(/column_name = 'icon'[\s\S]*?not exists[\s\S]*?column_name = 'emoji'/i);
  expect(sql()).toMatch(/column_name = 'deadline'[\s\S]*?not exists[\s\S]*?column_name = 'target_date'/i);
});

it("depois dela, a tabela tem toda coluna que o app grava ao criar meta", () => {
  const cols = appInsertColumns();
  expect(cols).toEqual(
    expect.arrayContaining(["name", "emoji", "target_amount", "target_date", "description", "user_id", "color", "status", "current_amount"]),
  );
  const renamed = [...sql().matchAll(/rename column \w+ to (\w+);/gi)].map((m) => m[1]);
  const added = [...sql().matchAll(/add column (\w+)/gi)].map((m) => m[1]);
  const depois = new Set([...GOALS_NO_BANCO, ...renamed, ...added]);
  expect(cols.filter((c) => !depois.has(c))).toEqual([]);
});

it("emoji é texto obrigatório com 🎯 de padrão, e target_date é data", () => {
  expect(sql()).toMatch(/alter column emoji type text using emoji::text;/i);
  expect(sql()).toMatch(/alter column emoji set default '🎯';/i);
  expect(sql()).toMatch(/alter column emoji set not null;/i);
  expect(sql()).toMatch(/alter column target_date type date using target_date::date;/i);
});

it("cria updated_at e religa o gatilho que o preenche", () => {
  expect(sql()).toMatch(/add column updated_at timestamptz not null default now\(\)/i);
  expect(sql()).toMatch(/drop trigger if exists trg_goals_updated_at on public\.goals;/i);
  expect(sql()).toMatch(
    /create trigger trg_goals_updated_at\s+before update on public\.goals\s+for each row execute function public\.set_updated_at_timestamp\(\);/i,
  );
});

it("status aceita os mesmos valores que o app usa", () => {
  const type = goalsPage().match(/type GoalStatus = ([^;]+);/);
  const appValues = type ? [...type[1].matchAll(/"(\w+)"/g)].map((m) => m[1]).sort() : [];
  expect(appValues).toEqual(["active", "completed", "paused"]);
  const check = sql().match(/add constraint goals_status_check check \(status::text in \(([^)]*)\)\)/i);
  const dbValues = check ? [...check[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort() : [];
  expect(dbValues).toEqual(appValues);
  expect(sql()).toMatch(/alter column status set default 'active';/i);
});

it("para sem mudar nada se sobrar coluna obrigatória que o app não manda", () => {
  for (const table of ["goals", "goal_contributions"]) {
    expect(sql()).toMatch(new RegExp(`table_name = '${table}' and is_nullable = 'NO' and column_default is null`, "i"));
  }
  expect(sql()).toMatch(/raise exception 'goals tem coluna obrigatoria que o app nao manda: %'/i);
  expect(sql()).toMatch(/raise exception 'goal_contributions tem coluna obrigatoria que o app nao manda: %'/i);
});

it("o saldo da meta segue a soma dos aportes", () => {
  expect(sql()).toMatch(/create or replace function public\.goals_recompute_current\(\)/i);
  expect(sql()).toMatch(/drop trigger if exists goal_contributions_recompute on public\.goal_contributions;/i);
  expect(sql()).toMatch(
    /create trigger goal_contributions_recompute\s+after insert or update or delete on public\.goal_contributions/i,
  );
});

it("o PostgREST recarrega as colunas antes do commit", () => {
  expect(sql()).toMatch(/notify pgrst, 'reload schema';\s*commit;/i);
});
