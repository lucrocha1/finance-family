// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Aporte nas metas: a função que recalcula a meta a cada aporte gravava a situação como texto, e o banco
// recusa quando goals.status é do tipo goal_status (é assim na migration 20260429022000; a tabela real é
// anterior a ela). A correção tem que servir para os dois tipos de coluna. Roda num Postgres de verdade.
const ANTES = "supabase/migrations/20261215140000_goals_colunas_do_app.sql";
const CORRECAO = "supabase/migrations/20261222090000_goals_aporte_situacao.sql";
const U1 = "11111111-1111-4111-8111-111111111111";

async function banco(tipoDaSituacao: "goal_status" | "text") {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${U1}');
    create type public.goal_status as enum ('active', 'paused', 'completed');
    create table public.goals (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references auth.users (id) on delete cascade,
      name text not null, icon text, color text,
      target_amount numeric not null, current_amount numeric not null default 0,
      deadline date, description text,
      status ${tipoDaSituacao} not null default 'active',
      created_at timestamptz not null default now()
    );
    create table public.goal_contributions (
      id uuid primary key default gen_random_uuid(),
      goal_id uuid not null references public.goals (id) on delete cascade,
      user_id uuid not null references auth.users (id) on delete cascade,
      amount numeric not null, date date not null, notes text,
      created_at timestamptz not null default now()
    );
  `);
  await db.exec(readFileSync(ANTES, "utf8"));
  if (existsSync(CORRECAO)) await db.exec(readFileSync(CORRECAO, "utf8"));
  return db;
}

describe.each(["goal_status", "text"] as const)("aporte com a situação do tipo %s", (tipo) => {
  let db: PGlite;
  beforeAll(async () => {
    db = await banco(tipo);
  }, 60_000);
  afterAll(async () => {
    await db?.close();
  });

  const meta = async (status = "active") =>
    (await db.query<{ id: string }>(
      "insert into public.goals (user_id, name, target_amount, status) values ($1, 'Viagem', 1000, $2) returning id",
      [U1, status],
    )).rows[0].id;
  const aportar = async (id: string, valor: number) =>
    (await db.query<{ id: string }>(
      "insert into public.goal_contributions (goal_id, user_id, amount, date) values ($1, $2, $3, current_date) returning id",
      [id, U1, valor],
    )).rows[0].id;
  const ler = async (id: string) => {
    const { rows } = await db.query<{ guardado: number; status: string }>(
      "select current_amount::float8 as guardado, status::text as status from public.goals where id = $1",
      [id],
    );
    return rows[0];
  };

  it("a correção não deixa meta nem aporte de teste no banco", async () => {
    const { rows } = await db.query<{ n: number }>(
      "select ((select count(*) from public.goals) + (select count(*) from public.goal_contributions))::int as n",
    );
    expect(rows[0].n).toBe(0);
  });

  it("soma o aporte, conclui ao chegar no alvo e reabre se o aporte sai", async () => {
    const id = await meta();
    await aportar(id, 400);
    expect(await ler(id)).toEqual({ guardado: 400, status: "active" });
    const ultimo = await aportar(id, 600);
    expect(await ler(id)).toEqual({ guardado: 1000, status: "completed" });
    await db.query("delete from public.goal_contributions where id = $1", [ultimo]);
    expect(await ler(id)).toEqual({ guardado: 400, status: "active" });
    await db.query("update public.goal_contributions set amount = 1200 where goal_id = $1", [id]);
    expect(await ler(id)).toEqual({ guardado: 1200, status: "completed" });
  });

  it("meta pausada continua pausada, com o valor somado", async () => {
    const id = await meta("paused");
    await aportar(id, 1000);
    expect(await ler(id)).toEqual({ guardado: 1000, status: "paused" });
  });

  it("excluir a meta leva os aportes junto", async () => {
    const id = await meta();
    await aportar(id, 50);
    await db.query("delete from public.goals where id = $1", [id]);
    const { rows } = await db.query("select 1 from public.goal_contributions where goal_id = $1", [id]);
    expect(rows).toEqual([]);
  });
});
