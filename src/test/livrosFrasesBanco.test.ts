// @vitest-environment node
import { readFileSync } from "node:fs";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { bancoComSupabase, comoUsuario, MIGRATIONS } from "./pgliteSupabase";

// Livros e Frases num Postgres de verdade (PGlite): regras por tipo, origem da frase, datas do livro,
// busca, ![[ ]] e RLS. Desenho: docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md.
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

let db: PGlite;

beforeAll(async () => {
  db = await bancoComSupabase();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.query("insert into auth.users (id) values ($1), ($2) on conflict do nothing", [U1, U2]);
  await db.exec("delete from public.notes; delete from public.knowledge_subjects;");
});

type Valores = Record<string, unknown>;

// As colunas vêm das chaves: só o que o teste manda entra no insert, como no app.
async function inserir(tx: Transaction, valores: Valores): Promise<string> {
  const colunas = Object.keys(valores);
  const { rows } = await tx.query<{ id: string }>(
    `insert into public.notes (${colunas.join(", ")})
     values (${colunas.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(valores),
  );
  return rows[0].id;
}

const criar = (valores: Valores, userId = U1) => comoUsuario(db, userId, (tx) => inserir(tx, valores));

const nota = (title: string, extra: Valores = {}) => criar({ kind: "nota", title, ...extra });
const conteudo = (title: string, extra: Valores = {}) => criar({ kind: "conteudo", title, status: "quero", ...extra });
const livro = (title: string, extra: Valores = {}) => criar({ kind: "livro", title, status: "quero", ...extra });
const frase = (title: string, extra: Valores = {}) => criar({ kind: "frase", title, quote: title, ...extra });

const linhas = <T>(userId: string, query: string, params: unknown[] = []) =>
  comoUsuario(db, userId, async (tx) => (await tx.query<T>(query, params)).rows);

const mudar = (id: string, valores: Valores, userId = U1) => {
  const sets = Object.keys(valores).map((coluna, i) => `${coluna} = $${i + 2}`);
  return linhas<{ id: string }>(userId, `update public.notes set ${sets.join(", ")} where id = $1 returning id`, [
    id,
    ...Object.values(valores),
  ]);
};

const pagina = async <T = Valores>(id: string, colunas = "*") =>
  (await linhas<T>(U1, `select ${colunas} from public.notes where id = $1`, [id]))[0];

const busca = (q: string, userId = U1) =>
  linhas<{ id: string; trecho: string }>(userId, "select * from public.search_notes($1)", [q]);

it("entra por cima da entrega 1 com páginas gravadas", async () => {
  const antigo = await bancoComSupabase([MIGRATIONS[0]]);
  try {
    await antigo.query("insert into auth.users (id) values ($1)", [U1]);
    const como = <T>(query: string, params: unknown[] = []) =>
      comoUsuario(antigo, U1, async (tx) => (await tx.query<T>(query, params)).rows);
    // O insert que o app publicado hoje faz.
    const inserirDeHoje = async (kind: string, title: string, content: string, status: string | null) =>
      (
        await como<{ id: string }>(
          "insert into public.notes (kind, title, content, status) values ($1, $2, $3, $4) returning id",
          [kind, title, content, status],
        )
      )[0].id;
    const gravadas = () =>
      como("select id, title, content, status, updated_at::text from public.notes order by title");

    const a = await inserirDeHoje("nota", "Discurso", "Sobre persuasão: ver [[Curso]].", null);
    const b = await inserirDeHoje("conteudo", "Curso", "Persuasão na prática, ver [[Discurso]].", "em_andamento");
    const antes = await gravadas();

    await antigo.exec(readFileSync(MIGRATIONS[1], "utf8"));

    expect(await gravadas()).toEqual(antes);
    const achadas = await como<{ id: string }>("select id from public.search_notes('persuasao')");
    expect(achadas.map((r) => r.id).sort()).toEqual([a, b].sort());

    const nova = await inserirDeHoje("nota", "Depois", "texto", null);
    await inserirDeHoje("conteudo", "Outro curso", "", "quero");
    await como("update public.notes set title = $2, content = $3 where id = $1", [nova, "Depois 2", "outro"]);
    await como("update public.notes set kind = 'conteudo', status = 'quero' where id = $1", [nova]);
    await como("update public.notes set kind = 'nota', status = null, source = null where id = $1", [nova]);
    expect(await como("select kind, title, status from public.notes where id = $1", [nova])).toEqual([
      { kind: "nota", title: "Depois 2", status: null },
    ]);
  } finally {
    await antigo.close();
  }
}, 60_000);

it("regras por tipo", async () => {
  const origem = await conteudo("Curso");
  const recusadas: [string, Valores][] = [
    ["nota com pages", { kind: "nota", pages: 10 }],
    ["nota com author de 201", { kind: "nota", author: "a".repeat(201) }],
    ["nota com author com espaço na ponta", { kind: "nota", author: "Sêneca " }],
    ["conteúdo com pages", { kind: "conteudo", status: "quero", pages: 10 }],
    ["livro sem status", { kind: "livro" }],
    ["livro com quote", { kind: "livro", status: "quero", quote: "x" }],
    ["livro com place", { kind: "livro", status: "quero", place: "14" }],
    ["livro com source", { kind: "livro", status: "quero", source: "curso" }],
    ["livro com source_note_id", { kind: "livro", status: "quero", source_note_id: origem }],
    ["frase sem quote", { kind: "frase" }],
    ["frase com status", { kind: "frase", quote: "x", status: "quero" }],
    ["frase com cover", { kind: "frase", quote: "x", cover: "https://exemplo.com/a.png" }],
    ["frase com rating", { kind: "frase", quote: "x", rating: 3 }],
    ["frase com started_on", { kind: "frase", quote: "x", started_on: "2025-12-01" }],
    ["rating 0", { kind: "livro", status: "quero", rating: 0 }],
    ["rating 6", { kind: "livro", status: "quero", rating: 6 }],
    ["pages 0", { kind: "livro", status: "quero", pages: 0 }],
    ["pages 20001", { kind: "livro", status: "quero", pages: 20001 }],
    ["quote vazia", { kind: "frase", quote: "" }],
    ["quote com espaço no começo", { kind: "frase", quote: " x" }],
    ["quote com espaço no fim", { kind: "frase", quote: "x " }],
    ["quote com quebra de linha no começo", { kind: "frase", quote: "\nx" }],
    ["quote com quebra de linha no fim", { kind: "frase", quote: "x\r\n" }],
    ["quote com 2.001", { kind: "frase", quote: "a".repeat(2001) }],
    ["place com 41", { kind: "frase", quote: "x", place: "a".repeat(41) }],
    ["place com espaço na ponta", { kind: "frase", quote: "x", place: "14 " }],
    ["author com 201", { kind: "livro", status: "quero", author: "a".repeat(201) }],
    ["author com espaço na ponta", { kind: "livro", status: "quero", author: " Sêneca" }],
  ];
  for (const [caso, valores] of recusadas) {
    await expect(criar({ title: caso.replace(".", ""), ...valores }), caso).rejects.toMatchObject({ code: "23514" });
  }

  await expect(
    livro("Meditações", {
      status: "concluido",
      author: "a".repeat(200),
      pages: 20000,
      rating: 5,
      started_on: "2025-11-01",
      finished_on: "2025-11-05",
      cover: "https://exemplo.com/capa.jpg",
    }),
  ).resolves.toEqual(expect.any(String));
  await expect(
    frase("Frase completa", {
      quote: `Primeira linha\n${"a".repeat(1985)}`,
      author: "Sêneca",
      place: "a".repeat(40),
      source_note_id: origem,
    }),
  ).resolves.toEqual(expect.any(String));
});

it("autor em nota e conteúdo", async () => {
  const n = await nota("Ideia solta", { author: "Nassim Taleb" });
  const c = await conteudo("Como ficar rico", { author: "Antônio Ermírio" });
  expect(await pagina(n, "author")).toEqual({ author: "Nassim Taleb" });
  expect(await pagina(c, "author")).toEqual({ author: "Antônio Ermírio" });
  expect((await busca("ermirio")).map((r) => r.id)).toEqual([c]);
  expect((await busca("taleb")).map((r) => r.id)).toEqual([n]);

  await mudar(c, { kind: "nota", status: null });
  expect(await pagina(c, "kind, author")).toEqual({ kind: "nota", author: "Antônio Ermírio" });
});

it("origem", async () => {
  const doLivro = await livro("Meditações");
  const doConteudo = await conteudo("Curso");
  const outra = await frase("Outra frase");
  const alheio = await criar({ kind: "livro", title: "Livro do outro", status: "quero" }, U2);
  const f = await frase("Frase");
  const ligar = (source_note_id: string) => mudar(f, { source_note_id });

  await ligar(doLivro);
  await ligar(doConteudo);
  const recusadas = {
    "outra frase": outra,
    "a própria página": f,
    "id que não existe": "99999999-9999-4999-8999-999999999999",
    "página de outro usuário": alheio,
  };
  for (const [caso, id] of Object.entries(recusadas)) {
    await expect(ligar(id), caso).rejects.toMatchObject({
      code: "23514",
      message: "A origem tem que ser um livro ou um conteúdo seu.",
    });
  }
  await expect(frase("Nasce com origem alheia", { source_note_id: alheio })).rejects.toMatchObject({ code: "23514" });

  await mudar(doConteudo, { kind: "nota", status: null });
  await mudar(f, { place: "12:40" });
  expect(await pagina(f, "source_note_id, place")).toEqual({ source_note_id: doConteudo, place: "12:40" });

  await linhas(U1, "delete from public.notes where id = $1", [doConteudo]);
  expect(await pagina(f, "title, source_note_id")).toEqual({ title: "Frase", source_note_id: null });
});

it("apaga tudo de uma vez", async () => {
  const semear = async () => {
    const [{ id: assunto }] = await linhas<{ id: string }>(
      U1,
      "insert into public.knowledge_subjects (name) values ('Filosofia') returning id",
    );
    // A frase A passa para um livro criado depois dela, para a ordem das linhas não decidir o resultado.
    const l = await livro("Meditações", { subject_id: assunto });
    const f = await frase("Frase A", { source_note_id: l, subject_id: assunto });
    const l2 = await livro("Cartas");
    await mudar(f, { source_note_id: l2 });
    await frase("Frase B", { source_note_id: l2 });
    await nota("Ideias", { content: "![[Frase A]] e [[Meditações]]", subject_id: assunto });
  };
  const sobraram = async () => (await db.query("select 1 from public.notes")).rows;

  await semear();
  await linhas(U1, "delete from public.notes");
  expect(await sobraram()).toEqual([]);

  await db.exec("delete from public.knowledge_subjects");
  await semear();
  await db.query("delete from auth.users where id = $1", [U1]);
  expect(await sobraram()).toEqual([]);
});

// "hoje" é o dia de São Paulo, o mesmo que o gatilho usa.
type Datas = [comecou: string | null, terminou: string | null];
type Passo = { status: string; started_on?: string; finished_on?: string };

// Cada caso: o nome, como o livro entra, as mudanças depois e as datas no fim.
const CASOS: [string, Passo, Passo[], Datas][] = [
  ["inserido como quero", { status: "quero" }, [], [null, null]],
  ["inserido como em_andamento", { status: "em_andamento" }, [], ["hoje", null]],
  [
    "inserido como em_andamento com Começou",
    { status: "em_andamento", started_on: "2025-12-01" },
    [],
    ["2025-12-01", null],
  ],
  ["inserido como concluido", { status: "concluido" }, [], [null, null]],
  ["quero → em_andamento", { status: "quero" }, [{ status: "em_andamento" }], ["hoje", null]],
  [
    "quero → em_andamento com Terminou",
    { status: "quero", finished_on: "2025-11-05" },
    [{ status: "em_andamento" }],
    [null, "2025-11-05"],
  ],
  [
    "em_andamento → concluido",
    { status: "em_andamento", started_on: "2025-12-01" },
    [{ status: "concluido" }],
    ["2025-12-01", "hoje"],
  ],
  [
    "em_andamento → concluido com Terminou antes de Começou",
    { status: "em_andamento", started_on: "2025-12-10", finished_on: "2025-12-05" },
    [{ status: "concluido" }],
    ["2025-12-10", "hoje"],
  ],
  [
    "em_andamento → concluido com as duas datas",
    { status: "em_andamento", started_on: "2025-11-01", finished_on: "2025-11-05" },
    [{ status: "concluido" }],
    ["2025-11-01", "2025-11-05"],
  ],
  [
    "concluido → em_andamento → concluido",
    { status: "concluido", started_on: "2025-11-01", finished_on: "2025-11-05" },
    [{ status: "em_andamento" }, { status: "concluido" }],
    ["2025-11-01", "2025-11-05"],
  ],
  ["concluido → em_andamento", { status: "concluido" }, [{ status: "em_andamento" }], ["hoje", null]],
  [
    "concluido → quero",
    { status: "concluido", started_on: "2025-11-01", finished_on: "2025-11-05" },
    [{ status: "quero" }],
    ["2025-11-01", "2025-11-05"],
  ],
  [
    "quero → concluido com Terminou junto",
    { status: "quero" },
    [{ status: "concluido", finished_on: "2025-11-05" }],
    [null, "2025-11-05"],
  ],
  ["concluido → concluido", { status: "concluido" }, [{ status: "concluido" }], [null, null]],
];

it.each(CASOS)("datas do livro: %s", async (_caso, entrada, passos, esperado) => {
  const [{ hoje }] = (await db.query<{ hoje: string }>(
    "select (now() at time zone 'America/Sao_Paulo')::date::text as hoje",
  )).rows;
  const id = await livro("Meditações", entrada);
  for (const passo of passos) await mudar(id, passo);

  const [comecou, terminou] = esperado.map((d) => (d === "hoje" ? hoje : d));
  expect(await pagina(id, "started_on::text, finished_on::text")).toEqual({
    started_on: comecou,
    finished_on: terminou,
  });
});

it("busca pela frase e pelo autor", async () => {
  const f = await frase("Sobre o tempo", { quote: "Não é curta a vida, nós é que a desperdiçamos." });
  const l = await livro("Meditações", { author: "Marco Aurélio" });

  const [achada, ...resto] = await busca("desperdicamos");
  expect(resto).toEqual([]);
  expect(achada.id).toBe(f);
  expect(achada.trecho).toContain("desperdiçamos");
  expect((await busca("aurelio")).map((r) => r.id)).toEqual([l]);
});

it("![[ ]] vira ligação e é renomeado", async () => {
  const f = await frase("Frase A");
  const n = await nota("Ideias", { content: "antes\n\n![[Frase A]]" });
  const links = () =>
    linhas<{ to_title: string }>(U1, "select to_title from public.note_links where from_note_id = $1", [n]);

  expect(await links()).toEqual([{ to_title: "frase a" }]);
  await linhas(U1, "select * from public.rename_note($1, $2)", [f, "Frase B"]);
  expect(await pagina(n, "content")).toEqual({ content: "antes\n\n![[Frase B]]" });
  expect(await links()).toEqual([{ to_title: "frase b" }]);
});

it("RLS", async () => {
  const l = await livro("Meditações", { author: "Marco Aurélio" });
  const f = await frase("Frase", { source_note_id: l });

  expect(await linhas(U2, "select 1 from public.notes")).toEqual([]);
  expect(await busca("aurelio", U2)).toEqual([]);
  expect(await mudar(l, { rating: 1 }, U2)).toEqual([]);
  expect(await mudar(f, { quote: "outra" }, U2)).toEqual([]);
  expect(await pagina(l, "rating")).toEqual({ rating: null });
  expect(await pagina(f, "quote")).toEqual({ quote: "Frase" });
});

it("texto enorme", async () => {
  const content = "Uma frase qualquer sobre o estudo de hoje. ".repeat(7_000).slice(0, 300_000);
  const quote = "palavra ".repeat(250).slice(0, 1999) + "a";

  const id = await frase("Grande", { content, quote });
  expect(await pagina(id, "char_length(content) as texto, char_length(quote) as frase")).toEqual({
    texto: 300_000,
    frase: 2_000,
  });
});
