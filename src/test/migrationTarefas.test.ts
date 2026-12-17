// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Tarefas & Projetos: áreas, projetos, tarefas e checklist.
// Desenho: docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md (seção "O banco").
const FILE = "supabase/migrations/20261217150000_tarefas_projetos.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

const TABLES = ["areas", "projects", "tasks", "task_checklist_items"];

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
  expect(body).toContain("notify pgrst, 'reload schema';");
});

it("cria as quatro tabelas sem if not exists", () => {
  for (const t of TABLES) {
    expect(sql()).toMatch(new RegExp(`create table public\\.${t}\\b`, "i"));
  }
  expect(sql()).not.toMatch(/create table if not exists/i);
});

it("RLS por usuário nas quatro tabelas", () => {
  expect(sql().match(/enable row level security/gi)?.length).toBe(4);
  for (const t of TABLES) {
    for (const action of ["select", "insert", "update", "delete"]) {
      const policy = sql().match(
        new RegExp(`create policy ${t}_${action}_own\\s+on public\\.${t}\\s+for ${action}\\s+to authenticated([\\s\\S]*?);`, "i"),
      );
      expect(policy, `${t} ${action}`).not.toBeNull();
      expect(policy![1]).toMatch(/user_id = auth\.uid\(\)/);
    }
  }
  for (const action of ["insert", "update"]) {
    const policy = sql().match(
      new RegExp(`create policy task_checklist_items_${action}_own[\\s\\S]*?;`, "i"),
    );
    expect(policy).not.toBeNull();
    expect(policy![0]).toMatch(/exists \(select 1 from public\.tasks/i);
  }
});

it("checagens do desenho", () => {
  const body = sql();
  expect(body).toContain("'a_fazer','fazendo','feito','cancelado'");
  expect(body).toContain("'baixa','media','alta'");
  expect(body).toContain("'planejado','em_andamento','pausado','concluido'");
  expect(body).toContain("'dia','semana','mes','ano'");
  expect(body).toContain("(repeat_every is null) = (repeat_unit is null)");
  expect(body).toContain("jsonb_typeof(links) = 'array'");
});

it("uma próxima só por tarefa", () => {
  expect(sql()).toMatch(/create unique index[^;]*\(repeated_from_id\)\s+where repeated_from_id is not null/i);
});

it("a repetição roda no banco, no fuso de São Paulo", () => {
  expect(sql()).toContain("after update of status on public.tasks");
  expect(sql()).toContain("'America/Sao_Paulo'");
  expect(sql()).toContain("delete from public.tasks where repeated_from_id = new.id and status = 'a_fazer'");
});

it("a repetição: o apagar da próxima não depende de a tarefa ainda repetir", () => {
  const body = sql();
  const elsif = body.indexOf("elsif old.status = 'feito'");
  const del = body.indexOf("delete from public.tasks where repeated_from_id");
  expect(elsif).toBeGreaterThan(-1);
  expect(body.slice(elsif, del)).not.toContain("repeat_every");
  const feito = body.indexOf("if new.status = 'feito' and old.status <> 'feito'");
  const gate = body.indexOf("if new.repeat_every is null");
  expect(feito).toBeGreaterThan(-1);
  expect(gate).toBeGreaterThan(feito);
  expect(gate).toBeLessThan(elsif);
});

it("detalhes de segurança e integridade", () => {
  const body = sql();
  expect(body).not.toMatch(/security definer/i);
  expect(body).toMatch(/before insert or update on public\.tasks/i);
  expect(body).toMatch(/project_id uuid references public\.projects \(id\) on delete cascade/i);
  expect(body).toMatch(/repeated_from_id uuid references public\.tasks \(id\) on delete set null/i);
  expect(body).toMatch(/values \(new\.user_id, new\.title/i);
});

it("concluir projeto cancela as abertas", () => {
  expect(sql()).toContain("create function public.conclude_project(p_project_id uuid)");
  expect(sql()).toContain("grant execute on function public.conclude_project(uuid) to authenticated");
});

it("sem família", () => {
  expect(sql()).not.toBe("");
  expect(sql()).not.toContain("family_id");
});
