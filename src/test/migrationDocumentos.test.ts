// @vitest-environment node
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { bancoComSupabase, comoUsuario } from "./pgliteSupabase";

// O banco dos documentos, no Postgres de verdade (PGlite), por cima do cofre dos logins.
// Desenho: docs/superpowers/specs/2026-12-25-flow-vida-documentos-design.md (seção "O banco").
const COFRES = "supabase/migrations/20261224120000_vida_logins.sql";
const MIGRATION = "supabase/migrations/20261226120000_vida_documentos.sql";

const EU = "00000000-0000-4000-8000-000000000001";
const OUTRO = "00000000-0000-4000-8000-000000000002";
const COFRE = "10000000-0000-4000-8000-000000000001";
const COFRE_DO_OUTRO = "10000000-0000-4000-8000-000000000002";
const DOC = "20000000-0000-4000-8000-000000000001";
const arq = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// Base64 com o tamanho que cada coluna espera (o conteúdo é inventado).
const b64 = (bytes: number, letra = 7) => Buffer.alloc(bytes, letra).toString("base64");
const IV = b64(12);
const TEXTO = b64(80);

let db: PGlite;

type Linha = Record<string, unknown>;
const cols = (l: Linha) => Object.keys(l).join(", ");
const marcas = (l: Linha) => Object.keys(l).map((_, i) => `$${i + 1}`).join(", ");
const inserir = (tabela: string, l: Linha) => ({ sql: `insert into public.${tabela} (${cols(l)}) values (${marcas(l)})`, v: Object.values(l) });

const cofre = (id = COFRE): Linha => ({
  id, kdf_iterations: 600000,
  password_salt: b64(16), password_wrapped_key: b64(48), password_iv: IV,
  recovery_salt: b64(16), recovery_wrapped_key: b64(48), recovery_iv: IV,
});
const doc = (extra: Linha = {}): Linha => ({
  id: DOC, vault_id: COFRE, kind: "cnh", name: "CNH", expires_on: "2027-01-18", remind_before: ["30d", "60d"],
  place: "Carteira", files: [arq(1), arq(2)], content: TEXTO, content_iv: IV, ...extra,
});

const rodar = <T = Linha>(quem: string, sql: string, v: unknown[] = [], banco = db) => comoUsuario(banco, quem, (tx) => tx.query<T>(sql, v));
const criar = (quem: string, tabela: string, l: Linha, banco = db) => {
  const { sql, v } = inserir(tabela, l);
  return rodar(quem, sql, v, banco);
};
/** Muda o documento como o app: cifra e IV novos, versão seguinte. */
const mudar = (campos: Linha, versao = 2, quem = EU) => {
  const l = { content: b64(80, versao + 20), content_iv: b64(12, versao + 20), version: versao, ...campos };
  const sets = Object.keys(l).map((k, i) => `${k} = $${i + 1}`).join(", ");
  return rodar(quem, `update public.documents set ${sets} returning id, version, updated_at`, Object.values(l));
};
const codigo = async (p: Promise<unknown>) => {
  try {
    await p;
    return "passou";
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};
const lixo = async (quem = EU) =>
  (await rodar<{ file_id: string }>(quem, "select file_id from public.document_trash order by file_id")).rows.map((l) => l.file_id);
const PAPEIS = `
  create role anon nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, service_role;
  create table public.notification_preferences (user_id uuid primary key);
`;

beforeAll(async () => {
  db = await bancoComSupabase([]);
  await db.exec(`${PAPEIS} alter default privileges in schema public grant all on tables to anon, service_role;`);
  await db.exec(readFileSync(COFRES, "utf8"));
  await db.exec(readFileSync(MIGRATION, "utf8"));
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from auth.users; delete from public.document_trash; delete from storage.objects;");
  await db.query("insert into auth.users (id) values ($1), ($2)", [EU, OUTRO]);
  await criar(EU, "vaults", cofre());
  await criar(OUTRO, "vaults", cofre(COFRE_DO_OUTRO));
});

describe("quem vê o quê", () => {
  it("o outro usuário não vê, não muda e não apaga os meus documentos nem o meu lixo", async () => {
    await criar(EU, "documents", doc());
    await mudar({ files: [arq(1)] });
    expect((await rodar(OUTRO, "select * from public.documents")).rows).toHaveLength(0);
    expect((await mudar({ name: "Trocado" }, 3, OUTRO)).rows).toHaveLength(0);
    expect((await rodar(OUTRO, "delete from public.documents returning id")).rows).toHaveLength(0);
    expect(await lixo(OUTRO)).toEqual([]);
    expect((await rodar(OUTRO, "update public.document_trash set erased_at = now() returning file_id")).rows).toHaveLength(0);
    expect(await lixo()).toEqual([arq(2)]);
  });

  it("não dá para gravar em nome de outro", async () => {
    expect(await codigo(criar(EU, "documents", doc({ user_id: OUTRO, vault_id: COFRE_DO_OUTRO })))).toBe("42501");
  });

  it("anon não lê nada; a rotina dos avisos lê os documentos", async () => {
    await criar(EU, "documents", doc());
    const como = (papel: string, sql: string) =>
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${papel}`);
        return tx.query(sql);
      });
    for (const t of ["documents", "document_trash"]) expect(await codigo(como("anon", `select * from public.${t}`)), t).toBe("42501");
    expect((await como("service_role", "select id, name, expires_on, remind_before from public.documents")).rows).toHaveLength(1);
  });

  it("no armazenamento, cada um só na própria pasta, e ninguém substitui", async () => {
    const meu = `${EU}/${COFRE}/${arq(1)}`;
    const por = (quem: string, nome: string, bucket = "documentos") =>
      rodar(quem, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, nome]);
    expect(await codigo(por(EU, meu))).toBe("passou");
    expect(await codigo(por(OUTRO, `${EU}/${COFRE}/${arq(2)}`))).toBe("42501");
    expect(await codigo(por(EU, meu, "outro-bucket"))).toBe("42501");
    expect((await rodar(OUTRO, "select * from storage.objects")).rows).toHaveLength(0);
    expect((await rodar(OUTRO, "delete from storage.objects returning name")).rows).toHaveLength(0);
    expect((await rodar(EU, "update storage.objects set name = name returning name")).rows).toHaveLength(0);
    expect((await rodar(EU, "delete from storage.objects returning name")).rows).toEqual([{ name: meu }]);
  });

  it("o bucket é privado, só recebe texto cifrado e tem limite de tamanho", async () => {
    const { rows } = await db.query("select public, file_size_limit::int as limite, allowed_mime_types as tipos from storage.buckets where id = 'documentos'");
    expect(rows).toEqual([{ public: false, limite: 11_534_336, tipos: ["application/octet-stream"] }]);
  });
});

describe("os documentos", () => {
  it("não entram no cofre de outro nem num cofre apagado", async () => {
    expect(await codigo(criar(EU, "documents", doc({ vault_id: COFRE_DO_OUTRO })))).toBe("23503");
    await rodar(EU, "delete from public.vaults");
    expect(await codigo(criar(EU, "documents", doc()))).toBe("23503");
  });

  it("toda mudança pede a versão seguinte e a cifra nova, e anda o updated_at", async () => {
    await criar(EU, "documents", doc());
    const antes = (await rodar<{ updated_at: Date }>(EU, "select updated_at from public.documents")).rows[0];
    expect(await codigo(rodar(EU, "update public.documents set name = 'Outra'"))).toBe("23514");
    expect(await codigo(rodar(EU, "update public.documents set expires_on = '2030-01-01', version = 2"))).toBe("23514");
    expect(await codigo(mudar({}, 1))).toBe("23514");
    expect(await codigo(mudar({}, 3))).toBe("23514");
    expect(await codigo(mudar({ content_iv: IV }))).toBe("23514");
    expect(await codigo(mudar({ content: TEXTO }))).toBe("23514");
    const { rows } = await mudar({ name: "CNH nova", expires_on: "2030-01-01" });
    expect(rows).toMatchObject([{ id: DOC, version: 2 }]);
    expect((rows[0].updated_at as Date).getTime()).toBeGreaterThan(antes.updated_at.getTime());
  });

  it("id, dono, cofre e criação não mudam", async () => {
    await criar(EU, "documents", doc());
    expect(await codigo(mudar({ id: arq(99) }))).toBe("23514");
    expect(await codigo(mudar({ vault_id: arq(99) }))).toBe("23514");
    expect(await codigo(mudar({ created_at: "2020-01-01T00:00:00Z" }))).toBe("23514");
    expect(await codigo(mudar({ user_id: OUTRO }))).not.toBe("passou");
  });

  it("recusa o que está fora do formato", async () => {
    const onze = Array.from({ length: 11 }, (_, i) => arq(i));
    for (const ruim of [
      { kind: "rg" }, { name: "" }, { name: " CNH" }, { name: "N".repeat(81) },
      { place: "" }, { place: "Gaveta " }, { place: "G".repeat(121) },
      { files: onze }, { files: [arq(1), arq(1)] }, { files: [arq(1), null] }, { files: null },
      { remind_before: ["45d"] }, { remind_before: ["30d", "30d"] }, { remind_before: ["30d", null] }, { remind_before: null },
      { expires_on: null },
      { content: b64(78) }, { content: b64(8211) }, { content: `${TEXTO.slice(0, -4)}@@@@` }, { content_iv: b64(16) }, { version: 0 },
    ]) {
      expect(["23514", "23502"], JSON.stringify(ruim).slice(0, 60)).toContain(await codigo(criar(EU, "documents", doc(ruim))));
    }
  });

  it("aceita o que é opcional: sem lugar, sem vencimento, sem arquivo; e os dez", async () => {
    expect(await codigo(criar(EU, "documents", doc({ place: null, expires_on: null, remind_before: [], files: [] })))).toBe("passou");
    const dez = Array.from({ length: 10 }, (_, i) => arq(i));
    expect(await codigo(criar(EU, "documents", doc({ id: arq(50), files: dez, remind_before: ["8m", "90d", "60d", "30d"], content: b64(8208) })))).toBe("passou");
  });

  it("as mudanças passam pelas mesmas checagens", async () => {
    await criar(EU, "documents", doc());
    expect(await codigo(mudar({ files: [arq(1), arq(1)] }))).toBe("23514");
    expect(await codigo(mudar({ remind_before: ["30d", "30d"] }))).toBe("23514");
  });
});

describe("os arquivos que saíram", () => {
  it("trocar um arquivo guarda o que saiu, e só ele", async () => {
    await criar(EU, "documents", doc());
    await mudar({ files: [arq(3), arq(1)] });
    expect(await lixo()).toEqual([arq(2)]);
    const { rows } = await rodar(EU, "select user_id, vault_id, erased_at from public.document_trash");
    expect(rows).toEqual([{ user_id: EU, vault_id: COFRE, erased_at: null }]);
  });

  it("excluir o documento guarda todos; apagar o cofre também", async () => {
    await criar(EU, "documents", doc());
    await rodar(EU, "delete from public.documents");
    expect(await lixo()).toEqual([arq(1), arq(2)]);
    await criar(EU, "documents", doc({ files: [arq(5)] }));
    await rodar(EU, "delete from public.vaults");
    expect(await lixo()).toEqual([arq(1), arq(2), arq(5)]);
  });

  it("excluir a conta com documentos passa", async () => {
    await criar(EU, "documents", doc());
    expect(await codigo(db.query("delete from auth.users where id = $1", [EU]))).toBe("passou");
    expect((await db.query("select 1 from public.documents")).rows).toHaveLength(0);
  });

  it("um arquivo que saiu não volta, nem antes nem depois de apagado", async () => {
    await criar(EU, "documents", doc());
    await mudar({ files: [arq(1)] });
    expect(await codigo(mudar({ files: [arq(1), arq(2)] }, 3))).toBe("DOC01");
    await rodar(EU, "update public.document_trash set erased_at = now()");
    expect(await codigo(mudar({ files: [arq(1), arq(2)] }, 3))).toBe("DOC01");
    expect(await codigo(criar(EU, "documents", doc({ id: arq(50), files: [arq(2)] })))).toBe("DOC01");
    expect(await codigo(mudar({ files: [arq(1), arq(4)] }, 3))).toBe("passou");
  });

  it("o app só preenche a data em que apagou, uma vez", async () => {
    await criar(EU, "documents", doc());
    await rodar(EU, "delete from public.documents");
    expect(await codigo(rodar(EU, "insert into public.document_trash (file_id, user_id, vault_id) values ($1, $2, $3)", [arq(9), EU, COFRE]))).toBe("42501");
    expect(await codigo(rodar(EU, "delete from public.document_trash"))).toBe("42501");
    expect(await codigo(rodar(EU, "update public.document_trash set vault_id = $1", [arq(9)]))).toBe("42501");
    expect((await rodar(EU, "update public.document_trash set erased_at = now() where file_id = $1 returning file_id", [arq(1)])).rows).toHaveLength(1);
    expect((await rodar(EU, "update public.document_trash set erased_at = null where file_id = $1 returning file_id", [arq(1)])).rows).toHaveLength(0);
    expect(await codigo(rodar(EU, "update public.document_trash set erased_at = null where file_id = $1", [arq(2)]))).toBe("42501");
  });
});

it("os avisos de documento nascem ligados", async () => {
  await db.query("insert into public.notification_preferences (user_id) values ($1)", [EU]);
  expect((await db.query("select cat_documentos from public.notification_preferences")).rows).toEqual([{ cat_documentos: true }]);
});

it("roda numa transação só, recarrega o PostgREST e não usa family_id", () => {
  const sql = readFileSync(MIGRATION, "utf8").replace(/--.*$/gm, "").trim();
  expect(sql).toMatch(/^begin;/i);
  expect(sql).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
  expect(sql).not.toMatch(/family/i);
});

// O Supabase está deixando de dar permissão sozinho às tabelas novas: a migration não pode depender disso.
it("funciona num banco que não dá permissão automática, e ninguém recebe mais do que usa", async () => {
  const outro = await bancoComSupabase([]);
  await outro.exec(`${PAPEIS} alter default privileges in schema public revoke all on tables from authenticated;`);
  await outro.query("insert into auth.users (id) values ($1)", [EU]);
  await outro.exec(readFileSync(COFRES, "utf8"));
  await outro.exec(readFileSync(MIGRATION, "utf8"));
  await criar(EU, "vaults", cofre(), outro);
  await criar(EU, "documents", doc(), outro);
  await rodar(EU, "delete from public.documents", [], outro);
  expect((await rodar(EU, "update public.document_trash set erased_at = now() returning file_id", [], outro)).rows).toHaveLength(2);
  const pode = async (papel: string, tabela: string, oque: string) =>
    (await outro.query<{ p: boolean }>("select has_table_privilege($1, $2, $3) as p", [papel, `public.${tabela}`, oque])).rows[0].p;
  expect(await pode("authenticated", "documents", "truncate")).toBe(false);
  expect(await pode("authenticated", "document_trash", "insert")).toBe(false);
  expect(await pode("anon", "documents", "select")).toBe(false);
  expect(await pode("anon", "document_trash", "select")).toBe(false);
  expect(await pode("service_role", "documents", "select")).toBe(true);
  expect(await pode("service_role", "documents", "update")).toBe(false);
}, 60_000);
