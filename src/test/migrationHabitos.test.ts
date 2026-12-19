// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Hábitos, marcações por dia e registros de Métricas.
// Desenho: docs/superpowers/specs/2026-12-18-flow-habitos-metricas-design.md (seção "O banco").
const FILE = "supabase/migrations/20261218150000_habitos_metricas.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

const TABLES = ["habits", "habit_days", "metric_entries"];

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
  expect(body).toContain("notify pgrst, 'reload schema';");
});

it("cria as três tabelas sem if not exists", () => {
  for (const t of TABLES) {
    expect(sql()).toMatch(new RegExp(`create table public\\.${t}\\b`, "i"));
  }
  expect(sql()).not.toMatch(/create table if not exists/i);
});

it("RLS por usuário", () => {
  expect(sql().match(/enable row level security/gi)?.length).toBe(3);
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
    const policy = sql().match(new RegExp(`create policy habit_days_${action}_own[\\s\\S]*?;`, "i"));
    expect(policy).not.toBeNull();
    expect(policy![0]).toMatch(/exists \(select 1 from public\.habits/i);
  }
});

it("checagens do desenho", () => {
  const body = sql();
  expect(body).toContain("'manha','tarde','noite'");
  expect(body).toContain("'fazendo','feito'");
  expect(body).toContain("'trabalho','estudo','meditacao'");
  expect(body).toContain("weekdays <@ '{1,2,3,4,5,6,7}'");
  expect(body).toContain("planned_minutes between 1 and 180");
  expect(body).toContain("planned_minutes is null or");
  expect(body).toContain("started_at is not null or value is not null");
  expect(body).toContain("ended_at > started_at");
});

it("um rodando por usuário e um hábito por métrica", () => {
  expect(sql()).toMatch(
    /create unique index[^;]*on public\.metric_entries \(user_id\)\s+where started_at is not null and ended_at is null/i,
  );
  expect(sql()).toMatch(
    /create unique index[^;]*on public\.habits \(user_id, metric\)\s+where metric is not null and archived_at is null/i,
  );
  expect(sql()).toMatch(/unique \(habit_id, day\)|create unique index[^;]*on public\.habit_days \(habit_id, day\)/i);
});

it("o dia da sessão é o de São Paulo", () => {
  expect(sql()).toContain("'America/Sao_Paulo'");
  expect(sql()).toMatch(/before insert or update of started_at on public\.metric_entries/i);
});

it("a meditação marca o hábito", () => {
  expect(sql()).toMatch(/after insert or update or delete on public\.metric_entries/i);
  expect(sql()).toContain("on conflict (habit_id, day)");
  expect(sql()).toMatch(/on conflict \(habit_id, day\) do nothing/);
  expect(sql()).toContain("where habit_days.status <> 'feito'");
  expect(sql()).toMatch(/delete from public\.habit_days where habit_id = h and day = r\.day and status = 'fazendo'/);
});

it("ligar é uma função só", () => {
  const body = sql();
  expect(body).toContain(
    "create function public.start_metric_timer(p_metric text, p_planned_minutes integer default null)",
  );
  expect(body).toContain("grant execute on function public.start_metric_timer(text, integer) to authenticated");
  expect(body).not.toMatch(/security definer/i);
  expect(body).not.toContain("family_id");
});
