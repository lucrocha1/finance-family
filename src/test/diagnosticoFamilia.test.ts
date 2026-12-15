// @vitest-environment node
import { readFileSync } from "node:fs";

// O diagnóstico roda no SQL Editor do Supabase, que só mostra o último resultado:
// tem de ser uma consulta só, e só de leitura (roda no banco de produção).
const sql = () => readFileSync("supabase/diagnostics/2026-12-15-familia.sql", "utf8").replace(/--.*$/gm, "");

it("o diagnóstico é uma consulta só", () => {
  expect(sql().split(";").filter((s) => s.trim()).length).toBe(1);
});

it("o diagnóstico só lê", () => {
  expect(sql()).not.toMatch(/^\s*(insert|update|delete|alter|drop|create|truncate|grant|revoke)\b/im);
  expect(sql()).not.toMatch(/\bdo\s+\$/i);
});

it.each(["coluna_family_id", "fk", "unicidade", "funcao", "gatilho", "politica", "orcamento_duplicado", "contagem", "restricao"])(
  "o diagnóstico tem a seção %s",
  (s) => expect(sql()).toContain(`'${s}'`),
);

it("o diagnóstico lista as funções de investimento (para ver quais existem no banco)", () => {
  expect(sql()).toMatch(/proname like 'invest_%'/);
});
