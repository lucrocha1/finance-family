// @vitest-environment node
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { bancoComSupabase, comoUsuario } from "./pgliteSupabase";

// A migration do Conhecimento num Postgres de verdade (PGlite): links, renomear, menções, busca, RLS e
// o armazenamento das capas. Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md.
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

let db: PGlite;

beforeAll(async () => {
  db = await bancoComSupabase();
  await db.query("insert into auth.users (id) values ($1), ($2)", [U1, U2]);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from public.notes; delete from public.knowledge_subjects; delete from storage.objects;");
});

type Pagina = { kind?: string; title: string; content?: string; status?: string; source?: string };

async function criar(tx: Transaction, p: Pagina): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    "insert into public.notes (kind, title, content, status, source) values ($1, $2, $3, $4, $5) returning id",
    [p.kind ?? "nota", p.title, p.content ?? "", p.status ?? null, p.source ?? null],
  );
  return rows[0].id;
}

const nova = (p: Pagina, userId = U1) => comoUsuario(db, userId, (tx) => criar(tx, p));

const linhas = <T>(userId: string, query: string, params: unknown[] = []) =>
  comoUsuario(db, userId, async (tx) => (await tx.query<T>(query, params)).rows);

const links = async (noteId: string) =>
  (
    await linhas<{ to_title: string }>(
      U1,
      "select to_title from public.note_links where from_note_id = $1 order by to_title",
      [noteId],
    )
  ).map((r) => r.to_title);

const pagina = async (noteId: string) =>
  (
    await linhas<{ title: string; content: string; completed_at: Date | null }>(
      U1,
      "select title, content, completed_at from public.notes where id = $1",
      [noteId],
    )
  )[0];

const renomear = async (noteId: string, title: string, userId = U1) =>
  (await linhas<{ title: string }>(userId, "select * from public.rename_note($1, $2)", [noteId, title]))[0];

it("extrai os links ao gravar", async () => {
  const a = await nova({ title: "A", content: "ver [[Discurso]], [[Rapport|o rapport]], [[Discurso#Parte]] e [[ A ]]" });
  expect(await links(a)).toEqual(["discurso", "rapport"]);
});

it("refaz os links ao mudar o texto", async () => {
  const a = await nova({ title: "A", content: "ver [[Discurso]], [[Rapport|o rapport]], [[Discurso#Parte]] e [[ A ]]" });
  await linhas(U1, "update public.notes set content = $2 where id = $1", [a, "só [[Rapport]]"]);
  expect(await links(a)).toEqual(["rapport"]);
});

it("título único sem diferença de maiúscula", async () => {
  await nova({ title: "Discurso" });
  await expect(nova({ title: "discurso" })).rejects.toMatchObject({ code: "23505" });
  // Único por usuário: outro usuário pode ter o mesmo título.
  await expect(nova({ title: "discurso" }, U2)).resolves.toEqual(expect.any(String));
});

it("título sem [ ] | # ^", async () => {
  for (const title of ["a|b", " a", "a ", "a[b", "a]b", "a#b", "a^b", "a\nb", ""]) {
    await expect(nova({ title }), JSON.stringify(title)).rejects.toMatchObject({ code: "23514" });
  }
});

it("conteúdo exige status e nota não tem status nem fonte", async () => {
  await expect(nova({ kind: "conteudo", title: "Curso" })).rejects.toMatchObject({ code: "23514" });
  await expect(nova({ title: "Nota", status: "quero" })).rejects.toMatchObject({ code: "23514" });
  await expect(nova({ title: "Nota", source: "curso" })).rejects.toMatchObject({ code: "23514" });
  await expect(nova({ kind: "conteudo", title: "Curso", status: "quero", source: "curso" })).resolves.toEqual(
    expect.any(String),
  );
});

it("completed_at segue o status", async () => {
  const c = await nova({ kind: "conteudo", title: "Curso", status: "quero" });
  const mudar = (status: string) => linhas(U1, "update public.notes set status = $2 where id = $1", [c, status]);

  expect((await pagina(c)).completed_at).toBeNull();
  await mudar("concluido");
  expect((await pagina(c)).completed_at).toBeInstanceOf(Date);
  await mudar("em_andamento");
  expect((await pagina(c)).completed_at).toBeNull();
});

it("renomear reescreve os links", async () => {
  const a = await nova({ title: "Discurso" });
  const b = await nova({ title: "B", content: "Sobre [[discurso]], [[Discurso|o discurso]] e [[Discurso#Parte]]." });

  expect((await renomear(a, "Discurso persuasivo")).title).toBe("Discurso persuasivo");
  expect((await pagina(b)).content).toBe(
    "Sobre [[Discurso persuasivo]], [[Discurso persuasivo|o discurso]] e [[Discurso persuasivo#Parte]].",
  );
  expect(await links(b)).toEqual(["discurso persuasivo"]);
});

it("renomear título com caracteres de regex", async () => {
  const a = await nova({ title: "Séries A, B, C (2025)" });
  const b = await nova({ title: "B", content: "[[Séries A, B, C (2025)]] e [[Séries A, B, C 2025]]" });

  await renomear(a, "Séries (v2)");
  expect((await pagina(b)).content).toBe("[[Séries (v2)]] e [[Séries A, B, C 2025]]");
});

it("renomear para título com & e barra invertida grava os dois como estão", async () => {
  const a = await nova({ title: "P e D" });
  const b = await nova({ title: "B", content: "ver [[P e D]]" });

  await renomear(a, "P&D \\1");
  expect((await pagina(b)).content).toBe("ver [[P&D \\1]]");
});

it("renomear para um título que existe dá erro e não muda nada", async () => {
  const a = await nova({ title: "Discurso" });
  await nova({ title: "Rapport" });
  const b = await nova({ title: "B", content: "ver [[Discurso]]" });

  await expect(renomear(a, "rapport")).rejects.toMatchObject({ code: "23505" });
  expect((await pagina(a)).title).toBe("Discurso");
  expect((await pagina(b)).content).toBe("ver [[Discurso]]");
});

it("menções sem link", async () => {
  const p = await nova({ title: "Comunicação" });
  const c = await nova({ title: "C", content: "comunicacao eficaz começa aqui" });
  await nova({ title: "D", content: "[[Comunicação]] e comunicação" });
  await nova({ title: "E", content: "comunicações" });
  // Contêm o título, mas não como palavra inteira.
  await nova({ title: "F", content: "a telecomunicação mudou" });
  await nova({ title: "G", content: "uma comunicaçãozinha" });

  const rows = await linhas<{ id: string; title: string; kind: string; trecho: string }>(
    U1,
    "select * from public.note_unlinked_mentions($1)",
    [p],
  );
  expect(rows.map((r) => r.id)).toEqual([c]);
  expect(rows[0]).toMatchObject({ title: "C", kind: "nota" });
  expect(rows[0].trecho).toContain("comunicacao eficaz");
});

it("menção só dentro de endereço, link ou código não conta", async () => {
  const p = await nova({ title: "YouTube" });
  await nova({ title: "Endereço no link", content: "Veja [o vídeo](https://www.youtube.com/watch?v=abc)" });
  await nova({ title: "Texto do link", content: "Veja [o YouTube](https://exemplo.com)" });
  await nova({ title: "Endereço solto", content: "Anotei em https://youtube.com/x e www.youtube.com/y" });
  await nova({ title: "Endereço entre sinais", content: "Leia <https://youtube.com/post>" });
  await nova({ title: "Código", content: "rode `youtube-dl` e\n\n```\nyoutube\n```" });
  await nova({ title: "Outro link", content: "ver [[YouTube Music]]" });
  const real = await nova({ title: "De verdade", content: "O YouTube mudou: https://youtube.com/novo" });

  const rows = await linhas<{ id: string; trecho: string }>(U1, "select * from public.note_unlinked_mentions($1)", [p]);
  expect(rows.map((r) => r.id)).toEqual([real]);
  expect(rows[0].trecho).toContain("O YouTube mudou");
});

it("o trecho da menção fica em volta dela, no texto original", async () => {
  const p = await nova({ title: "Comunicação" });
  await nova({ title: "Longa", content: `${"antes ".repeat(100)}A COMUNICAÇÃO clara${" depois".repeat(100)}` });

  const [mencao] = await linhas<{ trecho: string }>(U1, "select trecho from public.note_unlinked_mentions($1)", [p]);
  expect(mencao.trecho).toContain("COMUNICAÇÃO clara");
  expect(mencao.trecho.length).toBeLessThanOrEqual(160);
});

it("busca em português sem acento", async () => {
  const comunicacao = await nova({ title: "Conversas", content: "A Comunicação é a base de tudo." });
  const discurso = await nova({ title: "Falar bem", content: "Um bom discurso convence." });
  const busca = (q: string) => linhas<{ id: string; trecho: string }>(U1, "select * from public.search_notes($1)", [q]);

  expect((await busca("comunicacao")).map((r) => r.id)).toEqual([comunicacao]);
  const [achado, ...resto] = await busca("discur");
  expect(resto).toEqual([]);
  expect(achado.id).toBe(discurso);
  expect(achado.trecho).toContain("discurso");
  expect(await busca("")).toEqual([]);
  expect(await busca(" & ! ")).toEqual([]);
});

it("busca sem acento acha palavra com letra e número", async () => {
  const id = await nova({ title: "Planos", content: "O projeto Ação2026 começa em março." });
  const [achado, ...resto] = await linhas<{ id: string; trecho: string }>(U1, "select * from public.search_notes('acao2026')");
  expect(resto).toEqual([]);
  expect(achado.id).toBe(id);
  expect(achado.trecho).toContain("Ação2026");
});

it("o trecho da busca fica em volta da palavra achada, mesmo com acento", async () => {
  const id = await nova({
    title: "Longa",
    content: `${"Um texto qualquer sobre outro assunto. ".repeat(40)}… a Comunicação eficaz começa aqui.`,
  });

  const [achado] = await linhas<{ id: string; trecho: string }>(U1, "select * from public.search_notes('comunicacao')");
  expect(achado.id).toBe(id);
  expect(achado.trecho).toContain("Comunicação eficaz");
});

it("texto grande grava", async () => {
  const content = "Uma frase qualquer sobre o estudo de hoje. ".repeat(7_000).slice(0, 300_000);
  expect(content).toHaveLength(300_000);

  const id = await nova({ title: "Grande", content });
  expect((await pagina(id)).content).toHaveLength(300_000);
});

it("RLS por usuário", async () => {
  await linhas(U1, "insert into public.knowledge_subjects (name) values ('Gestão')");
  const a = await nova({ title: "Discurso", content: "ver [[Rapport]]" });

  for (const tabela of ["notes", "note_links", "knowledge_subjects"]) {
    expect(await linhas(U2, `select 1 from public.${tabela}`), tabela).toEqual([]);
  }
  expect(await linhas(U2, "select * from public.search_notes('discurso')")).toEqual([]);
  await expect(
    linhas(U2, "insert into public.note_links (from_note_id, to_title, user_id) values ($1, 'x', $2)", [a, U2]),
  ).rejects.toMatchObject({ code: "42501" });

  await expect(renomear(a, "Outro", U2)).rejects.toMatchObject({ code: "P0002" });
  expect((await pagina(a)).title).toBe("Discurso");
});

it("capas só na própria pasta", async () => {
  const gravar = (name: string) =>
    linhas(U1, "insert into storage.objects (bucket_id, name, owner) values ('conhecimento', $1, $2)", [name, U1]);

  await expect(gravar(`${U1}/a.png`)).resolves.toEqual([]);
  await expect(gravar(`${U2}/a.png`)).rejects.toMatchObject({ code: "42501" });
  expect((await db.query("select public from storage.buckets where id = 'conhecimento'")).rows).toEqual([
    { public: false },
  ]);
});
