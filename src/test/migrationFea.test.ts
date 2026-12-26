// @vitest-environment node
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { bancoComSupabase, comoUsuario, MIGRATIONS } from "./pgliteSupabase";

// O banco da FEA USP (semestre, matérias, faltas e o que vale nota), no Postgres de verdade (PGlite), por
// cima das migrations de Tarefas e do Conhecimento.
// Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md (seção "O banco (entrega 1)").
const MIGRATION = "supabase/migrations/20261226120000_fea_semestre.sql";
const ANTES = [
  "supabase/migrations/20261217150000_tarefas_projetos.sql",
  "supabase/migrations/20261218100000_entregaveis.sql",
  "supabase/migrations/20261218110000_entregaveis_repeticao.sql",
  ...MIGRATIONS,
];
const TABELAS = ["college_terms", "college_courses", "college_absences", "college_assessments"];

const EU = "00000000-0000-4000-8000-000000000001";
const OUTRO = "00000000-0000-4000-8000-000000000002";

type Linha = Record<string, unknown>;

const TERMO = {
  number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07",
  days_off: [{ from: "2027-03-22", to: "2027-03-27", reason: "Semana Santa" }],
};
const bloco = (weekday: number, start: string, end: string) => ({ weekday, start, end });
const noite = (weekday: number) => [bloco(weekday, "19:30", "21:10"), bloco(weekday, "21:20", "23:00")];
const materia = (extra: Linha = {}): Linha => ({
  code: null, name: "Matéria", short_name: "Matéria", kind: "obrigatoria", class_credits: 4, work_credits: 0,
  class_code: null, slots: [], ...extra,
});
const MATERIAS = [
  materia({ code: "EAD0912", name: "Administração", short_name: "Administração", work_credits: 2, class_code: "21", slots: noite(5) }),
  materia({ code: "EAC0111", name: "Fundamentos de Contabilidade", short_name: "Contabilidade", class_code: "29", slots: noite(3) }),
  materia({ code: "EAE0110", name: "Fundamentos de Microeconomia", short_name: "Microeconomia", class_code: "29", slots: noite(1) }),
  materia({
    code: "MAC0113", name: "Introdução à Computação para Ciências Humanas", short_name: "Computação", class_code: "21",
    slots: [bloco(2, "19:30", "21:10"), bloco(4, "21:20", "23:00")],
  }),
  materia({
    code: "MAT0103", name: "Matemática para Administração e Contabilidade", short_name: "Matemática", class_code: "21",
    slots: [bloco(2, "21:20", "23:00"), bloco(4, "19:30", "21:10")],
  }),
];
const CURTOS = ["Administração", "Contabilidade", "Microeconomia", "Computação", "Matemática"];

let db: PGlite;

beforeAll(async () => {
  db = await bancoComSupabase(ANTES);
  await db.exec("create role anon nologin; grant usage on schema public to anon; alter default privileges in schema public grant all on tables to anon;");
  await db.exec(readFileSync(MIGRATION, "utf8"));
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec("delete from auth.users");
  await db.query("insert into auth.users (id) values ($1), ($2)", [EU, OUTRO]);
});

// ---------- ajudas ----------

const rodar = <T = Linha>(sql: string, v: unknown[] = [], quem = EU) =>
  comoUsuario(db, quem, async (tx) => (await tx.query<T>(sql, v)).rows);

const codigo = async (p: Promise<unknown>) => {
  try {
    await p;
    return "passou";
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};

const inserir = async (tabela: string, l: Linha, quem = EU): Promise<string> => {
  const chaves = Object.keys(l);
  const valores = Object.values(l).map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : x));
  const [{ id }] = await rodar<{ id: string }>(
    `insert into public.${tabela} (${chaves.join(", ")}) values (${chaves.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    valores,
    quem,
  );
  return id;
};
const mudar = (tabela: string, id: string, l: Linha, quem = EU) =>
  rodar(
    `update public.${tabela} set ${Object.keys(l).map((c, i) => `${c} = $${i + 2}`).join(", ")} where id = $1 returning id`,
    [id, ...Object.values(l)],
    quem,
  );
const apagar = (tabela: string, id: string, quem = EU) => rodar(`delete from public.${tabela} where id = $1 returning id`, [id], quem);
// Conta sem RLS: é o que existe de verdade.
const contar = async (tabela: string) => (await db.query<{ n: number }>(`select count(*)::int as n from public.${tabela}`)).rows[0].n;

const comecar = async (termo: Linha = {}, materias: Linha[] = MATERIAS, quem = EU) =>
  (
    await rodar<{ id: string }>(
      "select public.college_start_term($1::jsonb, $2::jsonb) as id",
      [JSON.stringify({ ...TERMO, ...termo }), JSON.stringify(materias)],
      quem,
    )
  )[0].id;
const ligar = async (termo: string, quem = EU) =>
  (await rodar<{ id: string }>("select public.college_link_term($1) as id", [termo], quem))[0].id;

type Materia = { id: string; term_id: string; short_name: string; deliverable_id: string | null; position: number };
const materias = () => rodar<Materia>("select * from public.college_courses order by position, created_at, id");
const aMateria = async (curto = "Contabilidade") => (await materias()).find((m) => m.short_name === curto)!;

type Avaliacao = {
  id: string; course_id: string; name: string; kind: string; weight: string; grade: string | null;
  task_id: string | null; due_date: string | null; position: number;
};
const COLUNAS_AVALIACAO = "id, course_id, name, kind, weight::text, grade::text, task_id, due_date::text, position";
const avaliacao = async (id: string) =>
  (await rodar<Avaliacao>(`select ${COLUNAS_AVALIACAO} from public.college_assessments where id = $1`, [id]))[0];
type Dados = { id?: string; curso: string; nome?: string; tipo?: string; peso?: number; data?: string | null; tarefa?: string };
const salvar = async (d: Dados, quem = EU) =>
  (
    await rodar<Avaliacao>(
      `select ${COLUNAS_AVALIACAO} from public.college_save_assessment($1, $2, $3, $4, $5, $6, $7)`,
      [d.id ?? null, d.curso, d.nome ?? "P1", d.tipo ?? "prova", d.peso ?? 40, d.data ?? null, d.tarefa ?? null],
      quem,
    )
  )[0];
const excluirAvaliacao = (id: string, comTarefa: boolean, quem = EU) =>
  rodar("select public.college_delete_assessment($1, $2)", [id, comTarefa], quem);
const excluirSemestre = (id: string, comProjeto: boolean, quem = EU) =>
  rodar("select public.college_delete_term($1, $2)", [id, comProjeto], quem);

type Tarefa = {
  id: string; title: string; status: string; due_date: string | null; project_id: string | null;
  deliverable_id: string | null; completed_at: Date | null;
};
const tarefas = () =>
  rodar<Tarefa>("select id, title, status, due_date::text, project_id, deliverable_id, completed_at from public.tasks order by created_at, title");
const tarefa = async (id: string | null) => (await tarefas()).find((t) => t.id === id);
const entregaveis = () =>
  rodar<{ id: string; name: string; project_id: string }>("select id, name, project_id from public.deliverables order by position, created_at");
const projeto = async (id: string) =>
  (await rodar<{ name: string; status: string; due_date: string | null; area_id: string }>(
    "select name, status, due_date::text, area_id from public.projects where id = $1", [id],
  ))[0];
const semestre = async (id: string) =>
  (await rodar<{ project_id: string | null }>("select project_id from public.college_terms where id = $1", [id]))[0];

// ---------- começar e ligar ----------

describe("começar o semestre", () => {
  it("cria o semestre, as matérias na ordem, a área, o projeto e um entregável por matéria", async () => {
    const id = await comecar();

    const [termo] = await rodar("select number, name, starts_on::text, ends_on::text, days_off, project_id, closed_at from public.college_terms");
    expect(termo).toMatchObject({ ...TERMO, closed_at: null });

    const minhas = await rodar("select * from public.college_courses order by position");
    expect(minhas).toHaveLength(5);
    minhas.forEach((m, i) => expect(m).toMatchObject({
      ...MATERIAS[i], term_id: id, position: i, result: "cursando", links: [],
      professor: null, room: null, absence_limit: null, final_grade: null,
    }));

    const areas = await rodar<{ id: string; name: string }>("select id, name from public.areas");
    expect(areas).toEqual([{ id: expect.any(String), name: "Faculdade" }]);
    expect(await projeto(termo.project_id as string)).toEqual({
      name: "FEA · 1º semestre de 2027", status: "em_andamento", due_date: "2027-07-07", area_id: areas[0].id,
    });
    const feitos = await entregaveis();
    expect(feitos.map((e) => e.name)).toEqual(CURTOS);
    expect(minhas.map((m) => m.deliverable_id)).toEqual(feitos.map((e) => e.id));
    expect(await contar("projects")).toBe(1);
    expect(await contar("tasks")).toBe(0);
  });

  it("com uma matéria inválida na lista, nada fica", async () => {
    const ruim = materia({ short_name: "Longa", slots: [bloco(1, "19:30", "23:00")] });
    expect(await codigo(comecar({}, [...MATERIAS, ruim]))).toBe("23514");
    for (const t of [...TABELAS, "projects", "areas", "deliverables", "tasks"]) expect(await contar(t), t).toBe(0);
  });

  it("usa a área que já existe, sem diferença de maiúscula, e recusa número repetido", async () => {
    const area = await inserir("areas", { name: "faculdade" });
    const id = await comecar();
    expect(await contar("areas")).toBe(1);
    expect((await projeto((await semestre(id)).project_id!)).area_id).toBe(area);

    expect(await codigo(comecar({ name: "Outro" }))).toBe("23505");
    expect(await contar("college_terms")).toBe(1);
    expect(await contar("projects")).toBe(1);
    expect(await codigo(comecar({}, MATERIAS, OUTRO)), "o número é de cada usuário").toBe("passou");
  });

  it("matérias que não vêm em lista são recusadas; lista vazia vale", async () => {
    for (const ruim of [null, "null", "{}", '"x"']) {
      expect(await codigo(rodar("select public.college_start_term($1::jsonb, $2::jsonb)", [JSON.stringify(TERMO), ruim])), String(ruim)).toBe("23514");
    }
    expect(await contar("college_terms")).toBe(0);
    expect(await codigo(comecar({}, []))).toBe("passou");
    expect([await contar("college_terms"), await contar("college_courses"), await contar("projects")]).toEqual([1, 0, 1]);
  });

  it("código e turma em branco ficam nulos, e espaço na ponta do nome sai", async () => {
    await comecar({ name: " 1º semestre " }, [materia({ code: "", class_code: " ", name: " Extra ", short_name: " Extra " })]);
    expect((await rodar("select code, class_code, name, short_name from public.college_courses"))).toEqual([
      { code: null, class_code: null, name: "Extra", short_name: "Extra" },
    ]);
    expect((await rodar("select name from public.college_terms"))).toEqual([{ name: "1º semestre" }]);
  });
});

describe("ligar a Tarefas", () => {
  it("rodar de novo não duplica nada", async () => {
    const id = await comecar();
    await salvar({ curso: (await aMateria()).id, data: "2027-04-14" });
    const antes = [await semestre(id), await materias(), await entregaveis(), await tarefas()];
    const primeiro = await ligar(id);
    expect(await ligar(id)).toBe(primeiro);
    expect([await semestre(id), await materias(), await entregaveis(), await tarefas()]).toEqual(antes);
    expect(await contar("areas")).toBe(1);
  });

  it("matéria trancada não ganha entregável", async () => {
    const id = await comecar();
    const { id: curso, deliverable_id } = await aMateria();
    await salvar({ curso, data: "2027-04-14" });
    await mudar("college_courses", curso, { result: "trancada" });
    await apagar("deliverables", deliverable_id!);
    await apagar("tasks", (await tarefas())[0].id);
    await ligar(id);
    expect((await aMateria()).deliverable_id).toBeNull();
    expect((await entregaveis()).map((e) => e.name)).toEqual(CURTOS.filter((n) => n !== "Contabilidade"));
    expect(await contar("tasks")).toBe(0);
  });

  it("matéria nova num semestre com projeto ganha só o dela", async () => {
    const id = await comecar();
    await apagar("deliverables", (await aMateria("Computação")).deliverable_id!);
    const nova = await inserir("college_courses", { ...materia({ name: "Jiu-jitsu", short_name: "Jiu-jitsu", kind: "extra" }), term_id: id, position: 5 });
    await inserir("college_courses", { ...materia({ short_name: "Trancada" }), term_id: id, position: 6, result: "trancada" });
    const depois = await entregaveis();
    expect(depois.map((e) => e.name)).toEqual(["Administração", "Contabilidade", "Microeconomia", "Matemática", "Jiu-jitsu"]);
    expect((await materias()).find((m) => m.id === nova)!.deliverable_id).toBe(depois[4].id);
    expect(depois[4].project_id).toBe((await semestre(id)).project_id);
  });

  it("matéria nova num semestre sem projeto entra sem entregável", async () => {
    const id = await comecar();
    await apagar("projects", (await semestre(id)).project_id!);
    await inserir("college_courses", { ...materia({ short_name: "Nova" }), term_id: id });
    expect((await aMateria("Nova")).deliverable_id).toBeNull();
    expect(await contar("deliverables")).toBe(0);
  });

  it("apagar o projeto solta tudo sem perder peso, nota e data; ligar de novo traz de volta", async () => {
    const id = await comecar();
    const curso = (await aMateria()).id;
    const p1 = await salvar({ curso, nome: "P1", peso: 40, data: "2027-04-14" });
    const p2 = await salvar({ curso, nome: "P2", peso: 60, data: "2027-06-30" });
    const listas = await salvar({ curso, nome: "Listas (média)", tipo: "trabalho", peso: 10 });
    await mudar("college_assessments", p1.id, { grade: 6.5 });

    await apagar("projects", (await semestre(id)).project_id!);
    expect(await semestre(id)).toEqual({ project_id: null });
    expect((await materias()).map((m) => m.deliverable_id)).toEqual([null, null, null, null, null]);
    expect(await avaliacao(p1.id)).toMatchObject({ task_id: null, weight: "40.00", grade: "6.5", due_date: "2027-04-14" });
    expect(await avaliacao(p2.id)).toMatchObject({ task_id: null, weight: "60.00", grade: null, due_date: "2027-06-30" });
    expect(await contar("tasks")).toBe(0);

    const novo = await ligar(id);
    expect(await semestre(id)).toEqual({ project_id: novo });
    expect(await projeto(novo)).toMatchObject({ name: "FEA · 1º semestre de 2027", status: "em_andamento", due_date: "2027-07-07" });
    expect((await entregaveis()).map((e) => e.name)).toEqual(CURTOS);
    expect(await contar("areas")).toBe(1);
    expect(await tarefas()).toEqual([
      expect.objectContaining({ title: "P2", status: "a_fazer", due_date: "2027-06-30", project_id: novo, deliverable_id: (await aMateria()).deliverable_id }),
    ]);
    expect((await avaliacao(p2.id)).task_id).toBe((await tarefas())[0].id);
    expect((await avaliacao(p1.id)).task_id, "já tem nota").toBeNull();
    expect((await avaliacao(listas.id)).task_id, "sem data").toBeNull();
  });

  it("apagar só um entregável e ligar de novo devolve a ele as tarefas de avaliação", async () => {
    const id = await comecar();
    const { id: curso, deliverable_id: antigo } = await aMateria();
    const { project_id } = await semestre(id);
    const p1 = await salvar({ curso, data: "2027-04-14" });
    const comum = await inserir("tasks", { title: "Ler o capítulo 2", project_id, deliverable_id: antigo });
    await apagar("deliverables", antigo!);
    expect(await tarefa(p1.task_id)).toMatchObject({ project_id, deliverable_id: null });

    expect(await ligar(id)).toBe(project_id);
    const { deliverable_id: novo } = await aMateria();
    expect(novo).not.toBe(antigo);
    expect((await entregaveis()).find((e) => e.id === novo)?.name).toBe("Contabilidade");
    expect(await tarefa(p1.task_id)).toMatchObject({ project_id, deliverable_id: novo });
    expect(await tarefa(comum), "a que não vale nota fica onde está").toMatchObject({ project_id, deliverable_id: null });
    expect(await contar("tasks")).toBe(2);
    expect(await contar("deliverables")).toBe(5);
  });

  it("semestre que não existe, ou que é de outro, não liga", async () => {
    const id = await comecar();
    expect(await codigo(ligar(OUTRO))).toBe("P0002");
    expect(await codigo(ligar(id, OUTRO))).toBe("P0002");
  });
});

// ---------- o que vale nota ----------

describe("salvar uma avaliação", () => {
  let termo: string;
  let curso: string;
  let entregavel: string;
  let projetoId: string;

  beforeEach(async () => {
    termo = await comecar();
    const m = await aMateria();
    curso = m.id;
    entregavel = m.deliverable_id!;
    projetoId = (await semestre(termo)).project_id!;
  });

  it("com data cria a tarefa no entregável, com o prazo; sem data não cria", async () => {
    const p1 = await salvar({ curso, nome: "P1", tipo: "prova", peso: 33.33, data: "2027-04-14" });
    expect(p1).toMatchObject({ course_id: curso, name: "P1", kind: "prova", weight: "33.33", grade: null, due_date: "2027-04-14", position: 0 });
    expect(await tarefas()).toEqual([
      { id: p1.task_id, title: "P1", status: "a_fazer", due_date: "2027-04-14", project_id: projetoId, deliverable_id: entregavel, completed_at: null },
    ]);

    const listas = await salvar({ curso, nome: "Listas (média)", tipo: "trabalho", peso: 10 });
    expect(listas).toMatchObject({ kind: "trabalho", task_id: null, due_date: null, position: 1 });
    expect(await contar("tasks")).toBe(1);
  });

  it("p_task_id aproveita a tarefa que já existe, com o nome e a data da janela", async () => {
    const id = await inserir("tasks", { title: "P1", project_id: projetoId, deliverable_id: entregavel, due_date: "2027-04-14" });
    const p1 = await salvar({ curso, nome: "Prova 1", data: "2027-04-21", tarefa: id });
    expect(p1).toMatchObject({ task_id: id, due_date: "2027-04-21" });
    expect(await tarefas()).toEqual([
      expect.objectContaining({ id, title: "Prova 1", due_date: "2027-04-21", project_id: projetoId, deliverable_id: entregavel }),
    ]);
  });

  it("a mesma tarefa em duas avaliações é recusada", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    expect(await codigo(salvar({ curso, nome: "P1 de novo", data: "2027-04-14", tarefa: p1.task_id! }))).toBe("23505");
    expect(await contar("college_assessments")).toBe(1);
  });

  it("tarefa de fora do entregável da matéria é recusada", async () => {
    const outra = (await aMateria("Matemática")).deliverable_id;
    const alheio = await comecar({}, MATERIAS, OUTRO);
    const [doOutro] = await rodar<Materia>("select * from public.college_courses where term_id = $1 order by position", [alheio], OUTRO);
    const fora = {
      "avulsa": await inserir("tasks", { title: "P1" }),
      "do projeto, sem entregável": await inserir("tasks", { title: "P1", project_id: projetoId }),
      "de outra matéria": await inserir("tasks", { title: "P1", project_id: projetoId, deliverable_id: outra }),
      "de outro usuário": (await salvar({ curso: doOutro.id, data: "2027-04-14" }, OUTRO)).task_id!,
      "que não existe": OUTRO,
    };
    for (const [caso, id] of Object.entries(fora)) expect(await codigo(salvar({ curso, tarefa: id })), caso).toBe("23514");

    await apagar("deliverables", entregavel);
    expect(await codigo(salvar({ curso, tarefa: fora["do projeto, sem entregável"] })), "matéria sem entregável").toBe("23514");
  });

  it("editar o peso de uma tarefa que foi para outro projeto não a puxa de volta", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    const fora = await inserir("projects", { name: "Outro projeto" });
    await mudar("tasks", p1.task_id!, { project_id: fora, deliverable_id: null });
    const depois = await salvar({ id: p1.id, curso, peso: 50, data: "2027-04-14" });
    expect(depois).toMatchObject({ id: p1.id, weight: "50.00", task_id: p1.task_id, due_date: "2027-04-14" });
    expect(await tarefa(p1.task_id)).toMatchObject({ project_id: fora, deliverable_id: null });

    await salvar({ id: p1.id, curso, peso: 50, data: "2027-04-28" });
    await ligar(termo);
    expect(await tarefa(p1.task_id)).toMatchObject({ project_id: fora, deliverable_id: null, due_date: "2027-04-28" });
    expect(await contar("tasks")).toBe(1);
  });

  it("ganhar data cria a tarefa; perder a data deixa a tarefa sem prazo", async () => {
    const p1 = await salvar({ curso });
    const comData = await salvar({ id: p1.id, curso, data: "2027-04-14" });
    expect(await tarefas()).toEqual([
      expect.objectContaining({ id: comData.task_id, title: "P1", due_date: "2027-04-14", project_id: projetoId, deliverable_id: entregavel }),
    ]);
    const semData = await salvar({ id: p1.id, curso });
    expect(semData).toMatchObject({ task_id: comData.task_id, due_date: null });
    expect(await tarefas()).toEqual([expect.objectContaining({ id: comData.task_id, due_date: null })]);
  });

  it("ganhar data já com nota cria a tarefa feita, para não aparecer como pendente", async () => {
    const p1 = await salvar({ curso });
    await mudar("college_assessments", p1.id, { grade: 8 });
    await salvar({ id: p1.id, curso, data: "2027-04-14" });
    expect(await tarefas()).toEqual([expect.objectContaining({ status: "feito", completed_at: expect.any(Date) })]);
  });

  it("com o projeto apagado, refaz a ligação antes de criar a tarefa, sem duplicar", async () => {
    const p1 = await salvar({ curso, nome: "P1", data: "2027-04-14" });
    await apagar("projects", projetoId);

    const p2 = await salvar({ curso, nome: "P2", data: "2027-06-30" });
    const { project_id } = await semestre(termo);
    expect(project_id).not.toBeNull();
    const { deliverable_id } = await aMateria();
    expect(p2.task_id).not.toBeNull();
    expect((await tarefas()).map((t) => [t.title, t.due_date, t.project_id, t.deliverable_id]).sort()).toEqual([
      ["P1", "2027-04-14", project_id, deliverable_id],
      ["P2", "2027-06-30", project_id, deliverable_id],
    ]);

    // Editando a própria P1, que perdeu a tarefa: a nova já nasce com o nome e a data de agora.
    await apagar("projects", project_id!);
    const editada = await salvar({ id: p1.id, curso, nome: "Prova 1", data: "2027-04-28" });
    expect(await tarefa(editada.task_id)).toMatchObject({ title: "Prova 1", due_date: "2027-04-28" });
    expect(await contar("tasks")).toBe(2);
    expect(await contar("deliverables")).toBe(5);
  });

  it("com só o entregável apagado, refaz o entregável antes de criar", async () => {
    await apagar("deliverables", entregavel);
    const p1 = await salvar({ curso, data: "2027-04-14" });
    const { deliverable_id } = await aMateria();
    expect(deliverable_id).not.toBeNull();
    expect(await tarefa(p1.task_id)).toMatchObject({ project_id: projetoId, deliverable_id });
  });

  it("editar só o peso não recria a tarefa que ele apagou", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    await apagar("tasks", p1.task_id!);
    expect(await salvar({ id: p1.id, curso, peso: 50, data: "2027-04-14" })).toMatchObject({ weight: "50.00", task_id: null, due_date: "2027-04-14" });
    expect(await contar("tasks")).toBe(0);
  });

  it("em matéria trancada sem entregável, guarda a data e não mexe em Tarefas", async () => {
    await mudar("college_courses", curso, { result: "trancada" });
    await apagar("projects", projetoId);
    expect(await salvar({ curso, data: "2027-04-14" })).toMatchObject({ due_date: "2027-04-14", task_id: null });
    expect(await contar("projects")).toBe(0);
  });

  it("matéria trancada nunca ganha tarefa nova, mesmo com entregável; a que já existe acompanha", async () => {
    const p1 = await salvar({ curso, nome: "P1", data: "2027-04-14" });
    const semData = await salvar({ curso, nome: "Listas" });
    await mudar("college_courses", curso, { result: "trancada" });

    expect(await salvar({ curso, nome: "P2", data: "2027-06-30" }), "nova").toMatchObject({ due_date: "2027-06-30", task_id: null });
    expect(await salvar({ id: semData.id, curso, nome: "Listas", data: "2027-05-05" }), "ganhou data").toMatchObject({ due_date: "2027-05-05", task_id: null });
    await ligar(termo);
    expect((await aMateria()).deliverable_id).toBe(entregavel);
    expect((await tarefas()).map((t) => t.id)).toEqual([p1.task_id]);

    await salvar({ id: p1.id, curso, nome: "Prova 1", data: "2027-04-28" });
    expect(await tarefas()).toEqual([expect.objectContaining({ id: p1.task_id, title: "Prova 1", due_date: "2027-04-28" })]);
  });

  it("na edição a matéria não muda: recusa, e a avaliação e a tarefa ficam como estavam", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    const antes = [await avaliacao(p1.id), await tarefas()];
    const outra = (await aMateria("Matemática")).id;
    await expect(salvar({ id: p1.id, curso: outra, nome: "Prova 1", peso: 50, data: "2027-04-28" })).rejects.toMatchObject({
      code: "23514",
      message: "A matéria de uma avaliação não muda.",
    });
    expect([await avaliacao(p1.id), await tarefas()]).toEqual(antes);
  });

  it("matéria ou avaliação que não existe, ou de outro, é recusada", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    expect(await codigo(salvar({ curso: OUTRO }))).toBe("P0002");
    expect(await codigo(salvar({ id: OUTRO, curso }))).toBe("P0002");
    expect(await codigo(salvar({ curso }, OUTRO))).toBe("P0002");
    expect(await codigo(salvar({ id: p1.id, curso, peso: 1 }, OUTRO))).toBe("P0002");
  });

  it("excluir mantém a tarefa como entrega comum, ou apaga junto", async () => {
    const p1 = await salvar({ curso, nome: "P1", data: "2027-04-14" });
    const p2 = await salvar({ curso, nome: "P2", data: "2027-06-30" });
    await excluirAvaliacao(p1.id, false);
    expect((await tarefas()).map((t) => t.title).sort()).toEqual(["P1", "P2"]);
    expect(await tarefa(p1.task_id)).toMatchObject({ status: "a_fazer", due_date: "2027-04-14", deliverable_id: entregavel });
    await excluirAvaliacao(p2.id, true);
    expect((await tarefas()).map((t) => t.title)).toEqual(["P1"]);
    expect(await contar("college_assessments")).toBe(0);
    expect(await codigo(excluirAvaliacao(p1.id, false))).toBe("P0002");

    // Voltar a valer nota usa a mesma tarefa.
    expect(await salvar({ curso, nome: "P1", data: "2027-04-14", tarefa: p1.task_id! })).toMatchObject({ task_id: p1.task_id });
    expect(await contar("tasks")).toBe(1);
  });

  it("mudar o prazo em Tarefas copia para a avaliação", async () => {
    const p1 = await salvar({ curso, nome: "P1", data: "2027-04-14" });
    const p2 = await salvar({ curso, nome: "P2", data: "2027-06-30" });
    await mudar("tasks", p1.task_id!, { due_date: "2027-04-28" });
    expect((await avaliacao(p1.id)).due_date).toBe("2027-04-28");
    expect((await avaliacao(p2.id)).due_date).toBe("2027-06-30");
    await apagar("tasks", p1.task_id!);
    expect(await avaliacao(p1.id)).toMatchObject({ task_id: null, due_date: "2027-04-28" });
    await mudar("tasks", p2.task_id!, { due_date: null });
    expect((await avaliacao(p2.id)).due_date).toBeNull();
  });
});

describe("lançar a nota", () => {
  let curso: string;
  beforeEach(async () => {
    await comecar();
    curso = (await aMateria()).id;
  });
  const lancar = (id: string, grade: number | null) => mudar("college_assessments", id, { grade });

  it("põe a tarefa aberta em feito; apagar ou corrigir a nota não mexe mais nela", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    await mudar("tasks", p1.task_id!, { status: "fazendo" });
    await lancar(p1.id, 6.5);
    expect(await tarefa(p1.task_id)).toMatchObject({ status: "feito", completed_at: expect.any(Date) });
    await lancar(p1.id, null);
    expect(await tarefa(p1.task_id)).toMatchObject({ status: "feito" });

    await lancar(p1.id, 6.5);
    await mudar("tasks", p1.task_id!, { status: "a_fazer" });
    await lancar(p1.id, 7);
    expect(await tarefa(p1.task_id), "ele reabriu à mão").toMatchObject({ status: "a_fazer" });
  });

  it("tarefa cancelada continua cancelada, e sem tarefa só guarda a nota", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    await mudar("tasks", p1.task_id!, { status: "cancelado" });
    await lancar(p1.id, 6.5);
    expect(await tarefa(p1.task_id)).toMatchObject({ status: "cancelado" });
    const listas = await salvar({ curso, nome: "Listas" });
    await lancar(listas.id, 9);
    expect((await avaliacao(listas.id)).grade).toBe("9.0");
  });

  it("tarefa que se repete gera a próxima uma vez, como entrega comum", async () => {
    const p1 = await salvar({ curso, data: "2027-04-14" });
    await mudar("tasks", p1.task_id!, { repeat_every: 1, repeat_unit: "semana" });
    await lancar(p1.id, 6.5);
    const todas = await tarefas();
    expect(todas).toHaveLength(2);
    const proxima = todas.find((t) => t.id !== p1.task_id)!;
    expect(proxima).toMatchObject({ title: "P1", status: "a_fazer", deliverable_id: (await aMateria()).deliverable_id });
    expect(await avaliacao(p1.id)).toMatchObject({ task_id: p1.task_id, due_date: "2027-04-14" });
    expect(await contar("college_assessments")).toBe(1);
  });
});

// ---------- os nomes e o prazo que acompanham ----------

describe("o que acompanha em Tarefas", () => {
  it("nome curto, nome da avaliação e último dia mudam lá enquanto estavam iguais", async () => {
    const id = await comecar();
    const m = await aMateria();
    const p1 = await salvar({ curso: m.id, data: "2027-04-14" });
    await mudar("college_courses", m.id, { short_name: "Contábil" });
    await salvar({ id: p1.id, curso: m.id, nome: "Prova 1", data: "2027-04-14" });
    await mudar("college_terms", id, { ends_on: "2027-07-10" });
    expect((await entregaveis()).find((e) => e.id === m.deliverable_id)?.name).toBe("Contábil");
    expect((await tarefa(p1.task_id))?.title).toBe("Prova 1");
    expect((await projeto((await semestre(id)).project_id!)).due_date).toBe("2027-07-10");
    expect((await entregaveis()).filter((e) => CURTOS.includes(e.name)), "as outras ficam").toHaveLength(4);
  });

  it("o que ele já trocou à mão fica", async () => {
    const id = await comecar();
    const m = await aMateria();
    const p1 = await salvar({ curso: m.id, data: "2027-04-14" });
    const { project_id } = await semestre(id);
    await mudar("deliverables", m.deliverable_id!, { name: "Conta" });
    await mudar("tasks", p1.task_id!, { title: "Prova de contas" });
    await mudar("projects", project_id!, { due_date: "2027-12-31" });

    await mudar("college_courses", m.id, { short_name: "Contábil" });
    await salvar({ id: p1.id, curso: m.id, nome: "Prova 1", data: "2027-04-14" });
    await mudar("college_terms", id, { ends_on: "2027-07-10" });
    expect((await entregaveis()).find((e) => e.id === m.deliverable_id)?.name).toBe("Conta");
    expect((await tarefa(p1.task_id))?.title).toBe("Prova de contas");
    expect((await projeto(project_id!)).due_date).toBe("2027-12-31");
  });
});

// ---------- apagar ----------

describe("apagar", () => {
  let termo: string;
  let nota: string;
  const semear = async () => {
    termo = await comecar();
    const { id: curso } = await aMateria();
    await salvar({ curso, data: "2027-04-14" });
    await inserir("college_absences", { course_id: curso, day: "2027-04-14", starts_at: "19:30" });
    nota = await inserir("notes", { kind: "nota", title: "Contabilidade 14/04/2027", college_course_id: curso, class_day: "2027-04-14" });
  };
  const aNota = async () =>
    (await rodar("select title, college_course_id, class_day::text from public.notes where id = $1", [nota]))[0];
  const SOLTA = { title: "Contabilidade 14/04/2027", college_course_id: null, class_day: "2027-04-14" };

  beforeEach(semear);

  it("o semestre, mantendo o projeto e as tarefas", async () => {
    await excluirSemestre(termo, false);
    for (const t of TABELAS) expect(await contar(t), t).toBe(0);
    expect([await contar("projects"), await contar("deliverables"), await contar("tasks")]).toEqual([1, 5, 1]);
    expect(await aNota()).toEqual(SOLTA);
    expect(await codigo(excluirSemestre(termo, false))).toBe("P0002");
  });

  it("o semestre com o projeto e as tarefas dele, e só dele", async () => {
    const outro = await inserir("projects", { name: "Outro projeto" });
    await inserir("tasks", { title: "De outro projeto", project_id: outro });
    await excluirSemestre(termo, true);
    for (const t of [...TABELAS, "deliverables"]) expect(await contar(t), t).toBe(0);
    expect((await tarefas()).map((t) => t.title)).toEqual(["De outro projeto"]);
    expect(await contar("projects")).toBe(1);
    expect(await contar("areas")).toBe(1);
    expect(await aNota()).toEqual(SOLTA);
  });

  it("o semestre com o projeto já apagado em Tarefas", async () => {
    await apagar("projects", (await semestre(termo)).project_id!);
    expect(await codigo(excluirSemestre(termo, true))).toBe("passou");
    expect(await contar("college_terms")).toBe(0);
  });

  it("uma matéria leva faltas e avaliações, e deixa tarefas e páginas", async () => {
    await apagar("college_courses", (await aMateria()).id);
    expect([await contar("college_courses"), await contar("college_absences"), await contar("college_assessments")]).toEqual([4, 0, 0]);
    expect([await contar("deliverables"), await contar("tasks")]).toEqual([5, 1]);
    expect(await aNota()).toEqual(SOLTA);
  });

  it("a conta leva tudo", async () => {
    await db.query("delete from auth.users where id = $1", [EU]);
    for (const t of [...TABELAS, "projects", "tasks", "notes"]) expect(await contar(t), t).toBe(0);
  });
});

// ---------- faltas, páginas e checagens ----------

it("falta repetida é recusada, e com on conflict do nothing continua uma", async () => {
  await comecar();
  const falta = { course_id: (await aMateria()).id, day: "2027-04-14", starts_at: "19:30" };
  await inserir("college_absences", falta);
  expect(await codigo(inserir("college_absences", falta))).toBe("23505");
  const deNovo = await rodar(
    `insert into public.college_absences (course_id, day, starts_at) values ($1, $2, $3)
     on conflict (course_id, day, starts_at) do nothing returning id`,
    Object.values(falta),
  );
  expect(deNovo).toEqual([]);
  expect(await contar("college_absences")).toBe(1);
  await inserir("college_absences", { ...falta, starts_at: "21:20" });
  expect(await contar("college_absences")).toBe(2);
});

describe("a matéria nas páginas", () => {
  it("vale em nota, conteúdo e livro; em frase é recusada", async () => {
    await comecar();
    const da = { college_course_id: (await aMateria()).id, class_day: "2027-04-14" };
    await inserir("notes", { kind: "nota", title: "Nota", ...da });
    await inserir("notes", { kind: "conteudo", title: "Conteúdo", status: "quero", ...da });
    await inserir("notes", { kind: "livro", title: "Livro", status: "quero", ...da });
    const frase = { kind: "frase", title: "Frase", quote: "Frase" };
    expect(await codigo(inserir("notes", { ...frase, college_course_id: da.college_course_id }))).toBe("23514");
    expect(await codigo(inserir("notes", { ...frase, class_day: da.class_day }))).toBe("23514");
    const id = await inserir("notes", frase);
    expect(await codigo(mudar("notes", id, { college_course_id: da.college_course_id }))).toBe("23514");
  });

  it("matéria de outro usuário, ou que não existe, é recusada", async () => {
    await comecar({}, MATERIAS, OUTRO);
    const [alheia] = await rodar<Materia>("select * from public.college_courses", [], OUTRO);
    const id = await inserir("notes", { kind: "nota", title: "Minha" });
    for (const curso of [alheia.id, EU]) {
      expect(await codigo(inserir("notes", { kind: "nota", title: "Nasce", college_course_id: curso }))).toBe("23514");
      expect(await codigo(mudar("notes", id, { college_course_id: curso }))).toBe("23514");
    }
  });
});

describe("checagens", () => {
  const TERMO_2 = { ...TERMO, number: 2 };

  it("do semestre", async () => {
    for (const ruim of [
      { ends_on: "2027-02-28" }, { ends_on: "2027-03-01" }, { number: 0 }, { number: 21 },
      { name: "" }, { name: "N".repeat(61) }, { name: " 2º" },
      { days_off: {} }, { days_off: ["2027-03-22"] },
      ...[
        { from: "2027-03-27", to: "2027-03-22" }, { from: "2027-02-30", to: "2027-03-01" }, { from: "22/03/2027", to: "27/03/2027" },
        { from: "2027-03-22", to: null }, { to: "2027-03-22" }, { from: "2027-03-22", to: "2027-03-22", reason: 1 },
      ].map((d) => ({ days_off: [{ reason: "Feriado", ...d }] })),
      { days_off: [{ from: "2027-03-22", to: "2027-03-22" }] },
    ]) {
      expect(await codigo(inserir("college_terms", { ...TERMO_2, ...ruim })), JSON.stringify(ruim)).toBe("23514");
    }
    for (const bom of [
      { number: 1, name: "N".repeat(60), days_off: [] },
      { number: 20, days_off: [{ from: "2028-02-29", to: "2028-02-29", reason: "" }, TERMO.days_off[0]] },
    ]) {
      expect(await codigo(inserir("college_terms", { ...TERMO_2, ...bom })), JSON.stringify(bom)).toBe("passou");
    }
  });

  it("da matéria", async () => {
    const term_id = await comecar({}, []);
    const blocos = (n: number) => Array.from({ length: n }, (_, i) => bloco((i % 7) + 1, "08:00", "10:00"));
    for (const ruim of [
      { name: "" }, { name: "N".repeat(121) }, { short_name: "" }, { short_name: "N".repeat(41) }, { short_name: "Direito " },
      { code: "C".repeat(13) }, { class_code: "C".repeat(11) }, { professor: "P".repeat(81) }, { room: "S".repeat(81) },
      { code: "" }, { class_code: "" }, { professor: "" }, { room: "" },
      { kind: "optativa" }, { result: "passou" }, { class_credits: -1 }, { class_credits: 21 }, { work_credits: 21 },
      { absence_limit: -1 }, { final_grade: 10.1 }, { final_grade: -1 },
      { slots: {} }, { slots: '"19:30"' }, { slots: blocos(11) }, { slots: [1] },
      ...[
        bloco(8, "19:30", "21:10"), bloco(0, "19:30", "21:10"), bloco(1.5, "19:30", "21:10"), { ...bloco(1, "19:30", "21:10"), weekday: "1" },
        bloco(1, "21:10", "19:30"), bloco(1, "19:30", "19:30"), bloco(1, "19:30", "21:31"), bloco(1, "7:30", "9:00"),
        bloco(1, "23:00", "24:00"), bloco(1, "23:00", "25:00"), bloco(1, "ab:cd", "21:10"), { weekday: 1, start: "19:30" }, {},
      ].map((b) => ({ slots: [b] })),
      { links: {} }, { links: ["https://exemplo.com"] }, { links: [{ url: "https://exemplo.com" }] }, { links: [{ label: "Site" }] },
      ...["javascript:alert(1)", " https://exemplo.com", "ftp://exemplo.com", "exemplo.com"].map((url) => ({ links: [{ label: "Site", url }] })),
    ]) {
      expect(await codigo(inserir("college_courses", { ...materia(), term_id, ...ruim })), JSON.stringify(ruim).slice(0, 80)).toBe("23514");
    }
    for (const bom of [
      { code: "C", class_code: "T", professor: "P", room: "S" }, { code: null, class_code: null, professor: null, room: null },
      { slots: blocos(10), class_credits: 0, work_credits: 20, code: "C".repeat(12), class_code: "T".repeat(10), absence_limit: 0 },
      { slots: [bloco(7, "19:30", "21:30")], class_credits: 20, professor: "Prof. Exemplo", room: "S".repeat(80), final_grade: 10 },
      { links: [{ label: "e-Disciplinas", url: "https://exemplo.com" }, { label: "Site", url: "HTTP://exemplo.com" }], result: "trancada" },
    ]) {
      expect(await codigo(inserir("college_courses", { ...materia(), term_id, ...bom })), JSON.stringify(bom).slice(0, 80)).toBe("passou");
    }
  });

  it("da avaliação", async () => {
    await comecar();
    const curso = (await aMateria()).id;
    for (const ruim of [{ peso: 0 }, { peso: 100.01 }, { peso: -1 }, { nome: "" }, { nome: "N".repeat(121) }, { tipo: "lista" }]) {
      expect(await codigo(salvar({ curso, data: "2027-04-14", ...ruim })), JSON.stringify(ruim)).toBe("23514");
    }
    expect(await contar("tasks"), "a recusa não deixa tarefa").toBe(0);
    const { id } = await salvar({ curso, peso: 100, nome: "N".repeat(120), data: "2027-04-14" });
    for (const grade of [10.1, -0.1]) expect(await codigo(mudar("college_assessments", id, { grade })), String(grade)).toBe("23514");
    for (const grade of [0, 10]) expect(await codigo(mudar("college_assessments", id, { grade })), String(grade)).toBe("passou");
  });

  it("os validadores nunca dão erro nem nulo, só verdadeiro ou falso", async () => {
    for (const f of ["college_slots_valid", "college_days_off_valid", "college_links_valid"]) {
      const { rows } = await db.query<{ v: string; r: boolean | null }>(
        `select v::text as v, public.${f}(v) as r from unnest(array[null, 'null', '1', '"x"', '{}', '[null]', '[[]]', '[1]', '[{}]', '[]']::jsonb[]) as v`,
      );
      expect(rows.map((l) => l.r), f).toEqual([...Array(9).fill(false), true]);
    }
  });
});

// ---------- quem vê o quê ----------

describe("quem vê o quê", () => {
  type Meus = { termo: string; curso: string; avaliacao: string; tarefa: string; projeto: string; entregavel: string };
  let meus: Meus;
  let dele: Meus;
  const semear = async (quem: string): Promise<Meus> => {
    const termo = await comecar({}, MATERIAS, quem);
    const [m] = await rodar<Materia>("select * from public.college_courses order by position", [], quem);
    const a = await salvar({ curso: m.id, data: "2027-04-14" }, quem);
    await inserir("college_absences", { course_id: m.id, day: "2027-04-14", starts_at: "19:30" }, quem);
    const [{ project_id }] = await rodar<{ project_id: string }>("select project_id from public.college_terms", [], quem);
    return { termo, curso: m.id, avaliacao: a.id, tarefa: a.task_id!, projeto: project_id, entregavel: m.deliverable_id! };
  };

  beforeEach(async () => {
    meus = await semear(EU);
    dele = await semear(OUTRO);
  });

  it("um não vê, não muda e não apaga o que é do outro", async () => {
    for (const t of TABELAS) {
      const total = await contar(t);
      expect(await rodar(`select id from public.${t} where user_id = $1`, [EU], OUTRO), t).toEqual([]);
      expect(await rodar(`update public.${t} set updated_at = now() where user_id = $1 returning id`, [EU], OUTRO), t).toEqual([]);
      expect(await rodar(`delete from public.${t} where user_id = $1 returning id`, [EU], OUTRO), t).toEqual([]);
      expect(await contar(t), t).toBe(total);
    }
    expect(await codigo(excluirSemestre(meus.termo, true, OUTRO))).toBe("P0002");
    expect(await codigo(excluirAvaliacao(meus.avaliacao, true, OUTRO))).toBe("P0002");
    expect(await tarefa(meus.tarefa)).toBeDefined();
  });

  it("não grava em nome do outro", async () => {
    const doOutro = { user_id: OUTRO };
    expect(await codigo(inserir("college_terms", { ...TERMO, number: 2, ...doOutro }))).toBe("42501");
    expect(await codigo(inserir("college_courses", { ...materia(), term_id: dele.termo, ...doOutro }))).toBe("42501");
    expect(await codigo(inserir("college_absences", { course_id: dele.curso, day: "2027-05-05", starts_at: "19:30", ...doOutro }))).toBe("42501");
    expect(await codigo(inserir("college_assessments", { course_id: dele.curso, name: "P2", kind: "prova", weight: 10, ...doOutro }))).toBe("42501");
    // A política barra antes de a chave estrangeira ser conferida.
    for (const t of TABELAS) {
      expect(await codigo(rodar(`update public.${t} set user_id = $1 where user_id = $2`, [OUTRO, EU])), t).toBe("42501");
    }
  });

  it("não aponta para semestre, matéria, projeto, entregável ou tarefa do outro", async () => {
    const avaliacaoNova = { name: "P2", kind: "prova", weight: 10 };
    const casos: [string, () => Promise<unknown>, string][] = [
      ["term_id novo", () => inserir("college_courses", { ...materia(), term_id: dele.termo }), "23503"],
      ["term_id mudado", () => mudar("college_courses", meus.curso, { term_id: dele.termo }), "23503"],
      ["falta nova", () => inserir("college_absences", { course_id: dele.curso, day: "2027-05-05", starts_at: "19:30" }), "23503"],
      ["falta mudada", () => rodar("update public.college_absences set course_id = $1, day = '2027-05-05'", [dele.curso]), "23503"],
      ["avaliação nova", () => inserir("college_assessments", { ...avaliacaoNova, course_id: dele.curso }), "23503"],
      ["avaliação mudada", () => mudar("college_assessments", meus.avaliacao, { course_id: dele.curso }), "23503"],
      ["project_id novo", () => inserir("college_terms", { ...TERMO, number: 2, project_id: dele.projeto }), "42501"],
      ["project_id mudado", () => mudar("college_terms", meus.termo, { project_id: dele.projeto }), "42501"],
      ["deliverable_id novo", () => inserir("college_courses", { ...materia(), term_id: meus.termo, deliverable_id: dele.entregavel }), "42501"],
      ["deliverable_id mudado", () => mudar("college_courses", meus.curso, { deliverable_id: dele.entregavel }), "42501"],
      ["task_id novo", () => inserir("college_assessments", { ...avaliacaoNova, course_id: meus.curso, task_id: dele.tarefa }), "42501"],
      ["task_id mudado", () => mudar("college_assessments", meus.avaliacao, { task_id: dele.tarefa }), "42501"],
    ];
    for (const [caso, tentar, esperado] of casos) expect(await codigo(tentar()), caso).toBe(esperado);
  });

  it("anon não tem permissão em nenhuma tabela nem nas funções", async () => {
    for (const t of TABELAS) {
      const { rows } = await db.query(
        `select p from unnest(array['select','insert','update','delete','truncate','references','trigger']) as p where has_table_privilege('anon', 'public.${t}', p)`,
      );
      expect(rows, t).toEqual([]);
    }
    const { rows } = await db.query<{ nome: string; anon: boolean; logado: boolean }>(
      `select proname as nome, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as logado
         from pg_proc where proname ~ '^_?college_(start_term|link_term|save_assessment|delete_assessment|delete_term|add_deliverable|add_task)$'`,
    );
    expect(rows).toHaveLength(7);
    for (const f of rows) expect(f, f.nome).toMatchObject({ anon: false, logado: true });
  });
});

// ---------- a migration ----------

describe("a migration", () => {
  const semComentario = () => readFileSync(MIGRATION, "utf8").replace(/--.*$/gm, "").trim();

  it("roda numa transação só, recarrega o PostgREST, e nada roda com direitos a mais", () => {
    const sql = semComentario();
    expect(sql).toMatch(/^begin;/i);
    expect(sql).toMatch(/notify pgrst, 'reload schema';\s*commit;$/i);
    expect(sql).not.toMatch(/family|security definer|temp(orary)? table|if not exists|or replace/i);
    expect(sql.match(/create function/gi)?.length).toBe(sql.match(/set search_path = public\b/gi)?.length);
  });

  it("diz no cabeçalho quando aplicar e como conferir antes", () => {
    const cabecalho = readFileSync(MIGRATION, "utf8").split("begin;")[0];
    expect(cabecalho).toContain("Aplicar ANTES de publicar o app novo");
    for (const t of [...TABELAS, "projects", "deliverables", "notes"]) expect(cabecalho).toContain(`to_regclass('public.${t}')`);
  });

  it("cada tabela tem as quatro políticas, e toda chave estrangeira e user_id têm índice", async () => {
    const { rows: politicas } = await db.query<{ t: string; n: number }>(
      "select tablename as t, count(distinct cmd)::int as n from pg_policies where tablename like 'college_%' group by 1 order by 1",
    );
    expect(politicas).toEqual([...TABELAS].sort().map((t) => ({ t, n: 4 })));
    const { rows: abertas } = await db.query("select relname from pg_class where relname = any($1) and not relrowsecurity", [TABELAS]);
    expect(abertas).toEqual([]);
    const { rows: semIndice } = await db.query(
      `select c.conrelid::regclass::text as tabela, c.conname from pg_constraint c
        where c.contype = 'f' and (c.conrelid::regclass::text = any($1) or c.conname like 'notes_college%')
          and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`,
      [TABELAS],
    );
    expect(semIndice).toEqual([]);
  });

  it("rodada de novo por engano, dá erro e não muda nada", async () => {
    await comecar();
    await salvar({ curso: (await aMateria()).id, data: "2027-04-14" });
    const retrato = async () => [await materias(), await entregaveis(), await tarefas()];
    const antes = await retrato();
    expect(await codigo(db.exec(readFileSync(MIGRATION, "utf8")))).toBe("42723");
    await db.exec("rollback");
    expect(await retrato()).toEqual(antes);
  });

  // O Supabase está deixando de dar permissão sozinho às tabelas e funções novas, e o app de hoje segue em cima dela.
  it("entra por cima de dados gravados, num banco que não dá permissão automática", async () => {
    const outro = await bancoComSupabase(ANTES);
    try {
      await outro.exec("create role anon nologin; grant usage on schema public to anon; alter default privileges in schema public revoke all on tables from authenticated; alter default privileges revoke execute on functions from public;");
      await outro.query("insert into auth.users (id) values ($1)", [EU]);
      const como = <T = Linha>(sql: string, v: unknown[] = []) => comoUsuario(outro, EU, async (tx) => (await tx.query<T>(sql, v)).rows);
      await como("insert into public.notes (kind, title) values ('nota', 'Antiga')");
      await como("insert into public.notes (kind, title, quote) values ('frase', 'Frase', 'Frase')");
      await como("insert into public.tasks (title, due_date) values ('Antiga', '2027-01-01')");
      const gravadas = () => como("select id, title, updated_at::text from public.notes order by title");
      const antes = await gravadas();

      await outro.exec(readFileSync(MIGRATION, "utf8"));
      expect(await gravadas()).toEqual(antes);
      await como("update public.tasks set due_date = '2027-01-02', status = 'feito'");
      await como("update public.notes set content = 'texto' where title = 'Antiga'");

      const [{ id }] = await como<{ id: string }>("select public.college_start_term($1::jsonb, $2::jsonb) as id", [JSON.stringify(TERMO), JSON.stringify(MATERIAS)]);
      const [{ curso }] = await como<{ curso: string }>("select id as curso from public.college_courses limit 1");
      await como("select public.college_save_assessment(null, $1, 'P1', 'prova', 40, '2027-04-14', null)", [curso]);
      await como("insert into public.college_absences (course_id, day, starts_at) values ($1, '2027-04-14', '19:30')", [curso]);
      await como("select public.college_delete_term($1, true)", [id]);
      const { rows } = await outro.query(
        "select t from unnest($1::text[]) as t where has_table_privilege('authenticated', 'public.' || t, 'truncate') or has_table_privilege('anon', 'public.' || t, 'select')",
        [TABELAS],
      );
      expect(rows).toEqual([]);
    } finally {
      await outro.close();
    }
  }, 60_000);
});
