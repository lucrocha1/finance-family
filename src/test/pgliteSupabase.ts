import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";

// Um Postgres de verdade (PGlite, Postgres 17) com o mínimo do Supabase, para rodar as migrations do
// Conhecimento como elas rodam no SQL Editor e testar gatilhos, funções e RLS.
export const MIGRATIONS = [
  "supabase/migrations/20261221150000_conhecimento.sql",
  "supabase/migrations/20261222100000_livros_frases.sql",
];

const SUPABASE = `
create schema auth;
create schema extensions;
create schema storage;

create role authenticated nologin;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

-- O mesmo da migration 20260429022000.
create function public.set_updated_at_timestamp() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table storage.buckets (
  id text primary key,
  name text,
  public boolean,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
alter table storage.objects enable row level security;
-- As pastas do caminho, sem o nome do arquivo (como a do Supabase).
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1]
$$;

-- O que o Supabase faz sozinho.
grant usage on schema public, auth, extensions, storage to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
grant all on storage.objects to authenticated;
`;

// Com uma lista menor o banco para no meio do caminho, para testar uma migration sobre dados já gravados.
export async function bancoComSupabase(migrations: string[] = MIGRATIONS): Promise<PGlite> {
  const db = new PGlite({ extensions: { unaccent } });
  await db.exec(SUPABASE);
  for (const migration of migrations) await db.exec(readFileSync(migration, "utf8"));
  return db;
}

// Roda fn numa transação como o usuário logado (papel authenticated e auth.uid() = userId).
// Se fn falhar, a transação volta e o erro sobe.
export function comoUsuario<T>(db: PGlite, userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    return fn(tx);
  });
}
