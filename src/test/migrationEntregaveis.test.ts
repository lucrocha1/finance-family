// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Entregáveis: camada opcional entre o projeto e as tarefas.
// Desenho: docs/superpowers/specs/2026-12-18-flow-entregaveis-design.md (seção "O banco").
const FILE = "supabase/migrations/20261218100000_entregaveis.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
  expect(body).toContain("notify pgrst, 'reload schema';");
});

it("cria a tabela sem if not exists", () => {
  expect(sql()).toMatch(/create table public\.deliverables\b/i);
  expect(sql()).not.toMatch(/create table if not exists/i);
});

it("RLS por usuário, com o projeto conferido no insert e no update", () => {
  expect(sql().match(/enable row level security/gi)?.length).toBe(1);
  for (const action of ["select", "insert", "update", "delete"]) {
    const policy = sql().match(
      new RegExp(`create policy deliverables_${action}_own\\s+on public\\.deliverables\\s+for ${action}\\s+to authenticated([\\s\\S]*?);`, "i"),
    );
    expect(policy, action).not.toBeNull();
    expect(policy![1]).toMatch(/user_id = auth\.uid\(\)/);
  }
  for (const action of ["insert", "update"]) {
    const policy = sql().match(new RegExp(`create policy deliverables_${action}_own[\\s\\S]*?;`, "i"));
    expect(policy![0]).toMatch(/exists \(select 1 from public\.projects/i);
  }
});

it("o entregável é do mesmo projeto da tarefa", () => {
  const body = sql();
  expect(body).toMatch(/references public\.projects \(id\) on delete cascade/i);
  expect(body).toMatch(/unique \(id, project_id\)/i);
  expect(body).toMatch(
    /foreign key \(deliverable_id, project_id\) references public\.deliverables \(id, project_id\)\s+on delete set null \(deliverable_id\)/i,
  );
  expect(body).toMatch(/deliverable_id is null or project_id is not null/i);
});

it("detalhes do desenho", () => {
  const body = sql();
  expect(body).toMatch(/char_length\(name\) between 1 and 120/i);
  expect(body).toContain("name = btrim(name)");
  expect(body).toMatch(/position int not null default 0/i);
  expect(body).toMatch(/create index[^;]*on public\.deliverables \(project_id\)/i);
  expect(body).toMatch(/create index[^;]*on public\.tasks \(deliverable_id\) where deliverable_id is not null/i);
  expect(body).toContain("set_updated_at_timestamp");
});

it("sem security definer e sem família", () => {
  expect(sql()).not.toBe("");
  expect(sql()).not.toMatch(/security definer/i);
  expect(sql()).not.toContain("family_id");
});
