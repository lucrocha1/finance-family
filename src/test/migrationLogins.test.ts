// @vitest-environment node
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { bancoComSupabase, comoUsuario } from "./pgliteSupabase";

// O banco do cofre de logins, no Postgres de verdade (PGlite).
// Desenho: docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md (seção "O banco").
const MIGRATION = "supabase/migrations/20261224120000_vida_logins.sql";

const EU = "00000000-0000-4000-8000-000000000001";
const OUTRO = "00000000-0000-4000-8000-000000000002";
const COFRE = "10000000-0000-4000-8000-000000000001";
const COFRE_DO_OUTRO = "10000000-0000-4000-8000-000000000002";
const LOGIN = "20000000-0000-4000-8000-000000000001";

// Base64 com o tamanho que cada coluna espera (o conteúdo é inventado).
const b64 = (bytes: number, letra = 7) => Buffer.alloc(bytes, letra).toString("base64");
const SAL = b64(16);
const IV = b64(12);
const IV2 = b64(12, 8);
const CHAVE = b64(48);
const TEXTO = b64(80);
const TEXTO2 = b64(80, 9);

let db: PGlite;

type Linha = Record<string, unknown>;
const cols = (l: Linha) => Object.keys(l).join(", ");
const marcas = (l: Linha) => Object.keys(l).map((_, i) => `$${i + 1}`).join(", ");
const inserir = (tabela: string, l: Linha) => ({ sql: `insert into public.${tabela} (${cols(l)}) values (${marcas(l)})`, v: Object.values(l) });

const cofre = (extra: Linha = {}): Linha => ({
  id: COFRE, kdf_iterations: 600000,
  password_salt: SAL, password_wrapped_key: CHAVE, password_iv: IV,
  recovery_salt: SAL, recovery_wrapped_key: CHAVE, recovery_iv: IV, ...extra,
});
const login = (extra: Linha = {}): Linha => ({
  id: LOGIN, vault_id: COFRE, name: "Netflix", site: "https://netflix.com", content: TEXTO, content_iv: IV, ...extra,
});

const criar = (quem: string, tabela: string, l: Linha) => {
  const { sql, v } = inserir(tabela, l);
  return comoUsuario(db, quem, (tx) => tx.query(sql, v));
};
const rodar = <T = Linha>(quem: string, sql: string, v: unknown[] = []) => comoUsuario(db, quem, (tx) => tx.query<T>(sql, v));
const codigo = async (p: Promise<unknown>) => {
  try {
    await p;
    return "passou";
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};
const umLogin = async () => (await rodar<{ version: number; name: string; updated_at: Date; favorite: boolean }>(EU, "select * from public.logins")).rows[0];

beforeAll(async () => {
  db = await bancoComSupabase();
  await db.exec("create role anon nologin; grant usage on schema public to anon; alter default privileges in schema public grant all on tables to anon;");
  await db.exec(readFileSync(MIGRATION, "utf8"));
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from auth.users");
  await db.query("insert into auth.users (id) values ($1), ($2)", [EU, OUTRO]);
  await criar(EU, "vaults", cofre());
  await criar(OUTRO, "vaults", cofre({ id: COFRE_DO_OUTRO }));
});

describe("quem vê o quê", () => {
  it("o outro usuário não vê, não muda e não apaga o meu cofre nem os meus logins", async () => {
    await criar(EU, "logins", login());
    expect((await rodar(OUTRO, "select * from public.logins")).rows).toHaveLength(0);
    expect((await rodar(OUTRO, "select id from public.vaults")).rows).toEqual([{ id: COFRE_DO_OUTRO }]);
    expect((await rodar(OUTRO, "update public.logins set favorite = true returning id")).rows).toHaveLength(0);
    expect((await rodar(OUTRO, "delete from public.logins returning id")).rows).toHaveLength(0);
    expect((await rodar(OUTRO, "delete from public.vaults where id = $1 returning id", [COFRE])).rows).toHaveLength(0);
    expect((await rodar(EU, "select * from public.logins")).rows).toHaveLength(1);
  });

  it("não dá para gravar em nome de outro", async () => {
    expect(await codigo(criar(EU, "logins", login({ user_id: OUTRO, vault_id: COFRE_DO_OUTRO })))).toBe("42501");
  });

  it("anon não lê nem grava", async () => {
    for (const t of ["vaults", "logins"]) {
      const erro = await codigo(db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query(`select * from public.${t}`);
      }));
      expect(erro, t).toBe("42501");
    }
  });
});

describe("o cofre", () => {
  it("é um por usuário", async () => {
    expect(await codigo(criar(EU, "vaults", cofre({ id: "10000000-0000-4000-8000-000000000009" })))).toBe("23505");
  });

  it("muda só subindo a versão em um", async () => {
    const nova = (v: number) => rodar(EU, "update public.vaults set password_iv = $1, version = $2 returning version", [IV2, v]);
    expect(await codigo(nova(1))).toBe("23514");
    expect(await codigo(nova(3))).toBe("23514");
    expect((await nova(2)).rows).toEqual([{ version: 2 }]);
    expect(await codigo(rodar(EU, "update public.vaults set id = gen_random_uuid(), version = 3"))).toBe("23514");
  });

  it("recusa proteção mais fraca e campos fora do formato", async () => {
    await rodar(EU, "delete from public.vaults");
    for (const ruim of [
      { kdf_iterations: 599999 }, { kdf_iterations: 5000001 },
      { password_salt: SAL.slice(1) }, { recovery_iv: "@".repeat(16) }, { password_wrapped_key: b64(32) },
    ]) {
      expect(await codigo(criar(EU, "vaults", cofre(ruim))), JSON.stringify(ruim)).toBe("23514");
    }
    expect(await codigo(criar(EU, "vaults", cofre()))).toBe("passou");
  });
});

describe("os logins", () => {
  it("não entram no cofre de outro nem num cofre apagado", async () => {
    expect(await codigo(criar(EU, "logins", login({ vault_id: COFRE_DO_OUTRO })))).toBe("23503");
    await rodar(EU, "delete from public.vaults");
    expect(await codigo(criar(EU, "logins", login()))).toBe("23503");
  });

  it("mudar o conteúdo pede versão seguinte e IV novo, e anda o updated_at", async () => {
    await criar(EU, "logins", login());
    const antes = await umLogin();
    const mudar = (v: number, iv: string) =>
      rodar(EU, "update public.logins set content = $1, content_iv = $2, version = $3 returning id", [TEXTO2, iv, v]);
    expect(await codigo(mudar(1, IV2))).toBe("23514");
    expect(await codigo(mudar(3, IV2))).toBe("23514");
    expect(await codigo(mudar(2, IV))).toBe("23514");
    expect((await mudar(2, IV2)).rows).toHaveLength(1);
    const depois = await umLogin();
    expect(depois.version).toBe(2);
    expect(depois.updated_at.getTime()).toBeGreaterThan(antes.updated_at.getTime());
  });

  it("nome e site só mudam junto com o conteúdo", async () => {
    await criar(EU, "logins", login());
    expect(await codigo(rodar(EU, "update public.logins set name = 'Outro'"))).toBe("23514");
    expect(await codigo(rodar(EU, "update public.logins set site = 'https://falso.com', version = 2"))).toBe("23514");
    expect(await codigo(rodar(EU, "update public.logins set name = 'Outro', content = $1, content_iv = $2, version = 2", [TEXTO2, IV2]))).toBe("passou");
  });

  it("favoritar e copiar não contam como mudança", async () => {
    await criar(EU, "logins", login());
    const antes = await umLogin();
    await rodar(EU, "update public.logins set favorite = true, last_copied_at = now()");
    const depois = await umLogin();
    expect(depois).toMatchObject({ favorite: true, version: 1 });
    expect(depois.updated_at).toEqual(antes.updated_at);
    expect(await codigo(rodar(EU, "update public.logins set version = 2"))).toBe("23514");
    expect(await codigo(rodar(EU, "update public.logins set updated_at = now() + interval '1 day'"))).toBe("passou");
    expect((await umLogin()).updated_at).toEqual(antes.updated_at);
  });

  it("id, dono, cofre e criação não mudam", async () => {
    await criar(EU, "logins", login());
    for (const troca of ["id = gen_random_uuid()", "vault_id = gen_random_uuid()", "created_at = now() - interval '1 day'"]) {
      expect(await codigo(rodar(EU, `update public.logins set ${troca}`)), troca).toBe("23514");
    }
    expect(await codigo(rodar(EU, "update public.logins set user_id = $1", [OUTRO]))).not.toBe("passou");
  });

  it("recusa nome, site e texto fora do formato", async () => {
    for (const ruim of [
      { name: "" }, { name: " Netflix" }, { name: "N".repeat(81) },
      { site: "javascript:alert(1)" }, { site: "netflix.com" }, { site: `https://${"a".repeat(293)}` }, { site: "https://a.com\nhttps://b.com" },
      { content: b64(78) }, { content: b64(8211) }, { content: `${TEXTO.slice(0, -4)}@@@@` }, { content_iv: b64(16) }, { version: 0 },
    ]) {
      expect(await codigo(criar(EU, "logins", login(ruim))), JSON.stringify(ruim).slice(0, 60)).toBe("23514");
    }
    expect(await codigo(criar(EU, "logins", login({ site: null, content: b64(8208), name: "N".repeat(80) })))).toBe("passou");
  });
});

describe("apagar", () => {
  it("o cofre leva os logins; a conta leva os dois", async () => {
    await criar(EU, "logins", login());
    await rodar(EU, "delete from public.vaults");
    expect((await db.query("select 1 from public.logins")).rows).toHaveLength(0);

    await criar(OUTRO, "logins", login({ vault_id: COFRE_DO_OUTRO }));
    await db.query("delete from auth.users where id = $1", [OUTRO]);
    expect((await db.query("select 1 from public.logins")).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.vaults")).rows).toHaveLength(0);
  });
});

it("roda numa transação só, recarrega o PostgREST e não usa family_id", () => {
  const sql = readFileSync(MIGRATION, "utf8").replace(/--.*$/gm, "").trim();
  expect(sql).toMatch(/^begin;/i);
  expect(sql).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
  expect(sql).not.toMatch(/family/i);
});

// O Supabase está deixando de dar permissão sozinho às tabelas novas: a migration não pode depender disso.
it("funciona num banco que não dá permissão automática, e o dono não recebe mais do que usa", async () => {
  const outro = await bancoComSupabase();
  await outro.exec("create role anon nologin; grant usage on schema public to anon; alter default privileges in schema public revoke all on tables from authenticated;");
  await outro.query("insert into auth.users (id) values ($1) on conflict do nothing", [EU]);
  await outro.exec(readFileSync(MIGRATION, "utf8"));
  for (const [tabela, linha] of [["vaults", cofre()], ["logins", login()]] as const) {
    const { sql, v } = inserir(tabela, linha);
    await comoUsuario(outro, EU, (tx) => tx.query(sql, v));
  }
  await comoUsuario(outro, EU, (tx) => tx.query("update public.logins set favorite = true"));
  expect((await comoUsuario(outro, EU, (tx) => tx.query("select favorite from public.logins"))).rows).toEqual([{ favorite: true }]);
  await comoUsuario(outro, EU, (tx) => tx.query("delete from public.vaults"));
  const { rows } = await outro.query("select has_table_privilege('authenticated', 'public.vaults', 'truncate') as t, has_table_privilege('anon', 'public.logins', 'select') as a");
  expect(rows).toEqual([{ t: false, a: false }]);
});
