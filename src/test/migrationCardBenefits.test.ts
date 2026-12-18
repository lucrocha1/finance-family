// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

// Benefícios do cartão: um bloco por tipo por cartão e os usos da sala VIP.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md (seção "Banco").
const FILE = "supabase/migrations/20261218090000_card_benefits.sql";

const sql = () => (existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/--.*$/gm, "") : "");
const table = (name: string) => sql().match(new RegExp(`create table public\\.${name}\\s*\\(([\\s\\S]*?)\\n\\);`, "i"))?.[1] ?? "";
const policy = (t: string, action: string) =>
  sql().match(new RegExp(`create policy ${t}_${action}_own\\s+on public\\.${t}\\s+for ${action}\\s+to authenticated([\\s\\S]*?);`, "i"))?.[1] ?? null;

it("roda numa transação só e recarrega o PostgREST no fim", () => {
  const body = sql().trim();
  expect(body).toMatch(/^begin;/i);
  expect(body).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
});

it("card_benefits: um bloco por tipo por cartão, apagado junto com o cartão", () => {
  const t = table("card_benefits");
  expect(t).toMatch(/card_id uuid not null references public\.cards \(id\) on delete cascade/i);
  expect(t).toMatch(/user_id uuid not null default auth\.uid\(\)/i);
  expect(t).toMatch(/check \(tipo in \('sala_vip','anuidade','pontos','seguros','outros'\)\)/i);
  expect(t).toMatch(/jsonb_typeof\(linhas\) = 'array'/i);
  expect(t).toMatch(/jsonb_typeof\(dados\) = 'object'/i);
  expect(t).toMatch(/char_length\(observacao\) <= 280/i);
  expect(t).toMatch(/unique \(card_id, tipo\)/i);
});

it("card_benefit_uses: os usos da sala VIP, apagados junto com o benefício", () => {
  const t = table("card_benefit_uses");
  expect(t).toMatch(/benefit_id uuid not null references public\.card_benefits \(id\) on delete cascade/i);
  expect(t).toMatch(/user_id uuid not null default auth\.uid\(\)/i);
  expect(t).toMatch(/usado_em date not null/i);
  expect(t).toMatch(/convidados int not null default 0 check \(convidados between 0 and 20\)/i);
  expect(t).toMatch(/char_length\(lugar\) <= 60/i);
});

it("RLS por usuário nas duas tabelas, conferindo o dono do cartão e do benefício", () => {
  expect(sql().match(/enable row level security/gi)?.length).toBe(2);
  for (const t of ["card_benefits", "card_benefit_uses"]) {
    for (const action of ["select", "insert", "update", "delete"]) {
      const p = policy(t, action);
      expect(p, `${t} ${action}`).not.toBeNull();
      expect(p!).toMatch(/user_id = auth\.uid\(\)/);
    }
  }
  for (const action of ["insert", "update"]) {
    expect(policy("card_benefits", action)!).toMatch(/exists \(select 1 from public\.cards c where c\.id = card_id and c\.user_id = auth\.uid\(\)\)/i);
    expect(policy("card_benefit_uses", action)!).toMatch(
      /exists \(select 1 from public\.card_benefits b where b\.id = benefit_id and b\.user_id = auth\.uid\(\)\)/i,
    );
  }
});

it("updated_at pelo gatilho que já existe e índices de leitura", () => {
  expect(sql()).toMatch(/before update on public\.card_benefits\s+for each row execute function public\.set_updated_at_timestamp\(\);/i);
  expect(sql()).toMatch(/create index \w+\s+on public\.card_benefits \(card_id\)/i);
  expect(sql()).toMatch(/create index \w+\s+on public\.card_benefit_uses \(benefit_id, usado_em\)/i);
});

it("sem família", () => expect(sql()).not.toMatch(/family/i));
