// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Conhecimento: páginas, links entre elas, assuntos, busca e o armazenamento das capas.
// Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md (seção "O banco").
// O comportamento (gatilhos, funções, RLS) é testado num Postgres de verdade em conhecimentoBanco.test.ts.
const FILE = "supabase/migrations/20261221150000_conhecimento.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

const TABLES = ["knowledge_subjects", "notes", "note_links"];
const ACTIONS = ["select", "insert", "update", "delete"];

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
    for (const action of ACTIONS) {
      const policy = sql().match(
        new RegExp(`create policy ${t}_${action}_own\\s+on public\\.${t}\\s+for ${action}\\s+to authenticated([\\s\\S]*?);`, "i"),
      );
      expect(policy, `${t} ${action}`).not.toBeNull();
      expect(policy![1]).toMatch(/user_id = auth\.uid\(\)/);
    }
  }
});

it("busca em português sem acento", () => {
  expect(sql()).toMatch(/create extension if not exists unaccent with schema extensions/i);
  expect(sql()).toMatch(/create text search configuration public\.portuguese_unaccent \(copy = pg_catalog\.portuguese\)/i);
  expect(sql()).toMatch(
    /alter text search configuration public\.portuguese_unaccent\s+alter mapping for hword, hword_part, word with extensions\.unaccent, pg_catalog\.portuguese_stem/i,
  );
  expect(sql()).toMatch(
    /alter text search configuration public\.portuguese_unaccent\s+alter mapping for numword, numhword, hword_numpart with extensions\.unaccent, pg_catalog\.simple/i,
  );
  const search = sql().match(/search tsvector generated always as([\s\S]*?) stored/i);
  expect(search).not.toBeNull();
  expect(search![1]).toContain("'public.portuguese_unaccent'");
  expect(search![1]).toContain("left(content, 200000)");
  const busca = sql().match(/create function public\.search_notes[\s\S]*?\$\$;/i);
  expect(busca).not.toBeNull();
  expect(busca![0].match(/'public\.portuguese_unaccent'/g)?.length).toBe(2);
  // O trecho sai do mesmo pedaço do texto que entra na busca.
  expect(busca![0]).toMatch(/ts_headline\('public\.portuguese_unaccent'::regconfig, left\(n\.content, 200000\)/);
});

it("bucket privado das capas, cada usuário na sua pasta", () => {
  const bucket = sql().match(/insert into storage\.buckets([\s\S]*?);/i);
  expect(bucket).not.toBeNull();
  expect(bucket![1]).toContain("'conhecimento'");
  expect(bucket![1]).toContain("false");
  for (const action of ACTIONS) {
    const policy = sql().match(
      new RegExp(`create policy conhecimento_${action}_own\\s+on storage\\.objects\\s+for ${action}\\s+to authenticated([\\s\\S]*?);`, "i"),
    );
    expect(policy, action).not.toBeNull();
    expect(policy![1]).toContain("bucket_id = 'conhecimento'");
    expect(policy![1]).toContain("(storage.foldername(name))[1] = auth.uid()::text");
  }
});

it("funções com os direitos de quem chama", () => {
  const body = sql();
  for (const fn of ["rename_note(uuid, text)", "note_unlinked_mentions(uuid)", "search_notes(text)"]) {
    expect(body).toContain(`grant execute on function public.${fn} to authenticated`);
  }
  expect(body).not.toMatch(/security definer/i);
  expect(body).not.toContain("family_id");
});
