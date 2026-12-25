// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Livros e Frases: dois tipos novos de página na tabela notes, por cima da entrega 1.
// Desenho: docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md (seção "O banco").
// O comportamento (regras, gatilhos, busca, RLS) é testado num Postgres de verdade em
// livrosFrasesBanco.test.ts.
const FILE = "supabase/migrations/20261222100000_livros_frases.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");

const COLUNAS = ["author", "pages", "rating", "started_on", "finished_on", "quote", "place", "source_note_id"];

it("roda numa transação só", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/commit;$/i);
  expect(body).toContain("notify pgrst, 'reload schema';");
});

it("acrescenta as oito colunas", () => {
  for (const coluna of COLUNAS) {
    expect(sql(), coluna).toMatch(new RegExp(`add column ${coluna}\\b`, "i"));
  }
});

it("apagar a origem não apaga a frase", () => {
  expect(sql()).toMatch(
    /add column source_note_id uuid references public\.notes \(id\) on delete set null/i,
  );
});

it("com os direitos de quem chama, sem família e sem apagar nada", () => {
  const body = sql();
  expect(body).not.toBe("");
  expect(body).not.toMatch(/security definer/i);
  expect(body).not.toContain("family_id");
  expect(body).not.toMatch(/drop table/i);
  expect(body).not.toMatch(/delete from/i);
});
