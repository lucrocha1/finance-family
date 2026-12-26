// @vitest-environment node
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

import * as fea from "@/modules/faculdade/lib/faculdadeBanco";
import type { MateriaNova } from "@/modules/faculdade/lib/montar";
import { banco, supabaseFalso, type Linha } from "./faculdadeBancoFalso";
import { bancoComSupabase, comoUsuario, MIGRATIONS } from "./pgliteSupabase";

// O banco falso responde como o de verdade? Cada cenário roda as funções do app nos dois, no falso e na migration
// (PGlite), e compara cada resposta e o que ficou nas tabelas. É o que deixa os outros testes da FEA confiarem nele.

type Resposta = { data: unknown; error: { code: string; message: string } | null };
type Consulta = PromiseLike<Resposta> & { [metodo: string]: (...args: unknown[]) => Consulta };
type Cliente = { from: (tabela: string) => Consulta; rpc: (nome: string, args: Linha) => PromiseLike<Resposta> };

const atual = vi.hoisted(() => ({ cliente: null as unknown }));
const cliente = () => atual.cliente as Cliente;
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (tabela: string) => cliente().from(tabela), rpc: (nome: string, args: Linha) => cliente().rpc(nome, args) },
}));

const EU = "00000000-0000-4000-8000-000000000001";
const NAO_EXISTE = "00000000-0000-4000-8000-0000000000ff";
// Com a máquina ocupada, o Postgres passa dos 5 s de costume.
const PRAZO = 60_000;

// ---------- O supabase-js por cima do PGlite, só com o que o app usa ----------

let db: PGlite;
const sql = (consulta: string, valores: unknown[]) => comoUsuario(db, EU, async (tx) => (await tx.query<{ j: unknown }>(consulta, valores)).rows);
const responder = async (pedido: () => Promise<unknown>): Promise<Resposta> => {
  try {
    return { data: await pedido(), error: null };
  } catch (e) {
    return { data: null, error: { code: String((e as { code?: string }).code), message: String(e) } };
  }
};

function consultaDeVerdade(tabela: string): Consulta {
  let op = "select";
  let corpo: Linha[] = [];
  let colunas = "";
  let uma = false;
  let faixa = "";
  const filtros: [coluna: string, sinal: string, valor: unknown][] = [];
  const ordem: string[] = [];

  const executar = () =>
    responder(async () => {
      const valores: unknown[] = [];
      const param = (v: unknown) => `$${valores.push(v)}`;
      // Tudo comparado como texto, e a hora como o app a escreve ("19:30").
      const texto = (coluna: string) => (coluna === "starts_at" ? "to_char(t.starts_at, 'HH24:MI')" : `t.${coluna}::text`);
      const onde = () =>
        filtros
          .map(([c, sinal, v]) => (sinal === "in" ? `${texto(c)} = any(${param((v as unknown[]).map(String))}::text[])` : `${texto(c)} ${sinal} ${param(String(v))}`))
          .reduce((tudo, um) => `${tudo} and ${um}`, " where true");
      const chaves = Object.keys(corpo[0] ?? {}).join(", ");
      const linhas = () => `jsonb_populate_recordset(null::public.${tabela}, ${param(JSON.stringify(corpo))}::jsonb)`;
      const volta = (colunas || "1 as um").split(",").map((c) => (colunas ? `t.${c.trim()}` : c)).join(", ");
      const pedidos: Record<string, () => string> = {
        select: () => `select ${volta} from public.${tabela} t${onde()}${ordem.length ? ` order by ${ordem.join(", ")}` : ""}${faixa}`,
        insert: () => `insert into public.${tabela} as t (${chaves}) select ${chaves} from ${linhas()} returning ${volta}`,
        upsert: () =>
          `insert into public.${tabela} as t (${chaves}) select ${chaves} from ${linhas()} on conflict (course_id, day, starts_at) do nothing returning ${volta}`,
        update: () => `update public.${tabela} t set (${chaves}) = (select ${chaves} from ${linhas()})${onde()} returning ${volta}`,
        delete: () => `delete from public.${tabela} t${onde()} returning ${volta}`,
      };
      const pedido = pedidos[op]();
      const fonte = op === "select" ? `select coalesce(jsonb_agg(x), '[]') as j from (${pedido}) x` : `with x as (${pedido}) select coalesce(jsonb_agg(x), '[]') as j from x`;
      const [{ j }] = await sql(fonte, valores);
      if (!colunas) return null;
      return uma ? ((j as unknown[])[0] ?? null) : j;
    });

  const consulta: Record<string, unknown> = {
    then: (ok: (r: Resposta) => unknown, no?: (e: unknown) => unknown) => executar().then(ok, no),
  };
  const metodo = (nome: string, fazer: (...args: never[]) => void) => {
    consulta[nome] = (...args: never[]) => {
      fazer(...args);
      return consulta;
    };
  };
  for (const gravacao of ["insert", "upsert", "update"]) metodo(gravacao, (c: Linha | Linha[]) => ((op = gravacao), (corpo = [c].flat())));
  metodo("delete", () => (op = "delete"));
  metodo("select", (c: string) => (colunas = c));
  metodo("eq", (c: string, v: unknown) => filtros.push([c, "=", v]));
  metodo("neq", (c: string, v: unknown) => filtros.push([c, "<>", v]));
  metodo("in", (c: string, v: unknown[]) => filtros.push([c, "in", v]));
  metodo("order", (c: string) => ordem.push(c));
  metodo("range", (de: number, ate: number) => (faixa = ` limit ${ate - de + 1} offset ${de}`));
  metodo("limit", (n: number) => (faixa = ` limit ${n}`));
  metodo("single", () => (uma = true));
  metodo("maybeSingle", () => (uma = true));
  return consulta as Consulta;
}

const deVerdade: Cliente = {
  from: consultaDeVerdade,
  rpc: (nome, args) =>
    responder(async () => {
      const valores = Object.values(args).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v));
      const lista = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ");
      const [{ j }] = await sql(`select to_jsonb(public.${nome}(${lista})) as j`, valores);
      return j === "" ? null : j; // função sem retorno
    }),
};

beforeAll(async () => {
  db = await bancoComSupabase([
    "supabase/migrations/20261217150000_tarefas_projetos.sql",
    "supabase/migrations/20261218100000_entregaveis.sql",
    "supabase/migrations/20261218110000_entregaveis_repeticao.sql",
    ...MIGRATIONS,
  ]);
  await db.exec("create role anon nologin");
  await db.exec(readFileSync("supabase/migrations/20261226120000_fea_semestre.sql", "utf8"));
}, PRAZO);
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  banco.zerar();
  await db.exec("delete from auth.users");
  await db.query("insert into auth.users (id) values ($1)", [EU]);
}, PRAZO);

// ---------- O que se compara ----------

const TABELAS: Record<string, string> = {
  college_terms: "id, number, name, starts_on, ends_on, days_off, project_id",
  college_courses:
    "id, term_id, code, name, short_name, kind, class_credits, work_credits, class_code, slots, professor, room, links, absence_limit, deliverable_id, result, position",
  college_absences: "course_id, day, starts_at",
  college_assessments: "id, course_id, name, kind, weight, grade, task_id, due_date, position",
  projects: "id, name, status, due_date",
  deliverables: "id, project_id, name, position",
  tasks: "id, title, status, due_date, project_id, deliverable_id",
  notes: "id, kind, title, college_course_id, class_day",
};
const linhasDe = async (tabela: string) => (await cliente().from(tabela).select(TABELAS[tabela])).data as Linha[];
/** O banco inteiro, com as linhas numa ordem que não depende dos ids. */
const retrato = async () => {
  const chave = (l: Linha) => JSON.stringify([l.position, l.name, l.title, l.day, l.starts_at, l.due_date, l.status]);
  const tabelas = await Promise.all(Object.keys(TABELAS).map(async (t) => [t, (await linhasDe(t)).sort((a, b) => chave(a).localeCompare(chave(b)))]));
  return Object.fromEntries(tabelas) as Record<string, Linha[]>;
};
const idDe = async (tabela: string, nome: string) =>
  String((await linhasDe(tabela)).find((l) => [l.short_name, l.name, l.title].includes(nome))!.id);
// O jsonb devolve as chaves em outra ordem, e a numeração dos ids não pode depender dela.
const emOrdem = (_chave: string, v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v;
/** Os ids viram #1, #2... na ordem em que aparecem. */
const semIds = (v: unknown) => {
  const vistos = new Map<string, string>();
  const trocado = JSON.stringify(v ?? null, emOrdem).replace(/"([0-9a-f]{8}-[0-9a-f-]{27}|[a-z_]+-\d+)"/g, (_tudo, id: string) => {
    if (!vistos.has(id)) vistos.set(id, `#${vistos.size + 1}`);
    return `"${vistos.get(id)}"`;
  });
  return JSON.parse(trocado) as unknown;
};

// ---------- Os cenários ----------

const bloco = (weekday: unknown, start: unknown, end: unknown) => ({ weekday, start, end });
const materia = (short_name: string, extra: Linha = {}) =>
  ({
    code: "EAC0111", name: short_name, short_name, kind: "obrigatoria", class_credits: 4, work_credits: 0, class_code: "29",
    slots: [bloco(3, "19:30", "21:10")], ...extra,
  }) as MateriaNova;
const RASCUNHO = {
  number: 1, name: " 1º semestre ", starts_on: "2027-03-01", ends_on: "2027-07-07",
  days_off: [{ from: "2027-03-22", to: "2027-03-27", reason: "Semana Santa" }],
  materias: [materia("Contabilidade"), materia(" Computação ", { code: "", class_code: "" })],
};
const comecar = async () => String(await fea.comecarSemestre(RASCUNHO));
const novoId = () => crypto.randomUUID();

type Anotar = (resposta: unknown) => void;
const CENARIOS: Record<string, (anota: Anotar) => Promise<void>> = {
  "o semestre": async (anota) => {
    anota(await fea.comecarSemestre(RASCUNHO));
    anota(await retrato());
    anota(await fea.comecarSemestre(RASCUNHO));
    const lido = (await fea.lerFaculdade()) as fea.Faculdade;
    anota(fea.semestreDoRascunho(lido, RASCUNHO));
    anota(fea.semestreDoRascunho(lido, { ...RASCUNHO, materias: RASCUNHO.materias.slice(1) }));
    anota(await fea.comecarSemestre({ ...RASCUNHO, number: 2, ends_on: "2027-01-01" }));
    anota(await fea.comecarSemestre({ ...RASCUNHO, number: 2, materias: [materia("")] }));
    anota(await fea.comecarSemestre({ ...RASCUNHO, number: 2, materias: [materia("Torta", { slots: [bloco(8, "19:30", "21:10")] })] }));
    const termo = await idDe("college_terms", "1º semestre");
    const dia = (from: unknown, to: unknown, reason: unknown = "Feriado") => ({ days_off: [{ from, to, reason }] });
    for (const campos of [
      dia("2027-04-21", "2027-04-21"), dia("2027-04-21", "2027-04-20"), dia("2027-02-30", "2027-03-01"), dia("21/04/2027", "21/04/2027"),
      dia("2027-04-21", null), dia("2027-04-21", "2027-04-21", null), dia("2027-04-21", "2027-04-21", 3), { days_off: {} }, { days_off: null },
    ]) {
      anota(await fea.atualizar("college_terms", termo, campos));
    }
    anota(await retrato());
  },

  "as matérias": async (anota) => {
    const termo = await comecar();
    const jiu = novoId();
    anota(await fea.inserirMateria(jiu, termo, 2, { ...materia(" Jiu "), professor: "", room: " " }));
    anota(await fea.inserirMateria(jiu, termo, 2, { ...materia("Jiu"), room: "Sala 3" })); // o mesmo id: já gravou
    anota(await fea.inserirMateria(novoId(), termo, 3, materia("")));
    anota(await fea.inserirMateria(novoId(), NAO_EXISTE, 3, materia("Solta")));
    anota(await retrato());

    const cont = await idDe("college_courses", "Contabilidade");
    anota(await fea.atualizar("college_courses", cont, fea.camposDaMateria({ short_name: "Contábil", code: " ", professor: "Prof. Exemplo", absence_limit: 5 })));
    const manha = bloco(1, "08:00", "09:40");
    for (const campos of [
      { name: "" }, { name: " x" }, { code: "" }, { professor: "" }, { room: "x".repeat(81) }, { absence_limit: -1 }, { class_code: "x".repeat(11) },
      { kind: "optativa" }, { kind: null }, { class_credits: 21 }, { class_credits: -1 }, { work_credits: 21 }, { work_credits: null },
      { slots: {} }, { slots: null }, { slots: Array(11).fill(manha) }, { slots: Array(10).fill(manha) },
      { slots: [bloco(0, "08:00", "09:40")] }, { slots: [bloco("1", "08:00", "09:40")] }, { slots: [bloco(1.5, "08:00", "09:40")] },
      { slots: [bloco(1, "8:00", "09:40")] }, { slots: [bloco(1, "08:00", "24:00")] }, { slots: [bloco(1, "08:00", null)] },
      { slots: [bloco(1, "08:00", "08:00")] }, { slots: [bloco(1, "08:00", "10:00")] }, { slots: [bloco(1, "08:00", "10:01")] },
      { links: {} }, { links: [{ label: "Moodle", url: "HTTPS://exemplo.com" }] }, { links: [{ label: "x", url: "javascript:alert(1)" }] },
      { links: [{ label: null, url: "https://exemplo.com" }] }, { links: [{ label: "x" }] }, { final_grade: 11 }, { final_grade: 7.5 },
    ]) {
      anota(await fea.atualizar("college_courses", cont, campos));
    }
    anota(await retrato());

    await cliente().from("deliverables").delete().eq("id", await idDe("deliverables", "Contábil"));
    anota(await retrato());
    anota(await fea.religar(termo, cont));
    anota(await retrato());
    await fea.atualizar("college_courses", cont, { result: "trancada" });
    anota(await fea.salvarAvaliacao({ id: null, courseId: cont, nome: "P", tipo: "prova", peso: 10, data: "2027-05-05", tarefaId: null }));
    await fea.atualizar("college_courses", cont, { result: "cursando" });
    anota(await fea.ligarSemestre(termo));
    anota(await fea.ligarSemestre(termo)); // de novo, sem dano
    anota(await retrato());
    anota(await fea.apagar("college_courses", cont));
    anota(await fea.apagar("college_courses", cont));
    anota(await fea.atualizar("college_courses", cont, { name: "x" }));
    anota(await retrato());
  },

  "as faltas": async (anota) => {
    await comecar();
    const [cont, comp] = [await idDe("college_courses", "Contabilidade"), await idDe("college_courses", "Computação")];
    const aula = (course_id: string, starts_at: string) => ({ course_id, day: "2027-04-14", starts_at });
    anota(await fea.marcarFaltas([aula(cont, "19:30")]));
    anota(await fea.marcarFaltas([aula(cont, "19:30"), aula(cont, "21:20"), aula(comp, "21:20")]));
    anota(await fea.marcarFaltas([aula(NAO_EXISTE, "19:30")]));
    anota(await retrato());
    anota(await fea.desmarcarFaltas([aula(cont, "21:20"), aula(comp, "21:20"), aula(cont, "10:00")]));
    anota(await fea.lerFaculdade());
  },

  "as provas e entregas": async (anota) => {
    const termo = await comecar();
    const [cont, comp] = [await idDe("college_courses", "Contabilidade"), await idDe("college_courses", "Computação")];
    const projeto = String((await linhasDe("projects"))[0].id);
    const tarefa = { title: "Ler", due_date: "2027-04-20", project_id: projeto, deliverable_id: await idDe("deliverables", "Contabilidade") };
    const ler = novoId();
    anota(await fea.inserirTarefa(ler, tarefa));
    anota(await fea.inserirTarefa(ler, { ...tarefa, due_date: "2027-04-21" })); // o mesmo id: já gravou
    anota(await fea.inserirTarefa(novoId(), { ...tarefa, title: "x".repeat(201) }));
    anota(await fea.inserirTarefa(novoId(), { ...tarefa, project_id: NAO_EXISTE }));
    anota([await fea.acharTarefa(ler), await fea.acharTarefa(NAO_EXISTE)]);

    const prova = (extra: Partial<fea.AvaliacaoParaSalvar> = {}): fea.AvaliacaoParaSalvar => ({
      id: null, courseId: cont, nome: " P1 ", tipo: "prova", peso: 40, data: "2027-04-28", tarefaId: null, ...extra,
    });
    anota(await fea.salvarAvaliacao(prova()));
    anota(await fea.salvarAvaliacao(prova({ nome: "Listas", tipo: "trabalho", data: null, peso: 33.33 })));
    anota(await fea.salvarAvaliacao(prova({ courseId: comp, tarefaId: ler }))); // de outro entregável
    anota(await fea.salvarAvaliacao(prova({ nome: "Leitura", tarefaId: ler, data: null })));
    anota(await fea.salvarAvaliacao(prova({ tarefaId: ler }))); // já é de outra
    const igual = (a: fea.AvaliacaoParaSalvar) => fea.acharAvaliacao(cont, (x) => fea.tem(x, fea.camposDaAvaliacao(a)));
    anota([await igual(prova()), await igual(prova({ peso: 41 })), await igual(prova({ nome: "Listas", tipo: "trabalho", data: null, peso: 33.33 }))]);
    anota(await retrato());

    const p1 = await idDe("college_assessments", "P1");
    const daP1 = await idDe("tasks", "P1");
    anota(await fea.salvarAvaliacao(prova({ id: p1, courseId: comp })));
    anota(await fea.salvarAvaliacao(prova({ id: p1, nome: "Prova 1", data: "2027-05-05", peso: 30 })));
    for (const torta of [{ peso: 101 }, { peso: 0 }, { nome: "" }, { id: NAO_EXISTE }]) anota(await fea.salvarAvaliacao(prova({ id: p1, ...torta })));
    anota(await fea.atualizar("tasks", daP1, { title: "À mão", due_date: "2027-05-06" }));
    anota(await fea.salvarAvaliacao(prova({ id: p1, data: "2027-05-06" })));
    anota(await fea.atualizar("college_assessments", p1, { grade: 11 }));
    anota(await fea.atualizar("college_assessments", p1, { grade: 6.5 }));
    anota(await retrato());
    await fea.atualizar("tasks", daP1, { status: "a_fazer" });
    await fea.atualizar("college_assessments", p1, { grade: 7 });
    anota([await fea.lerTarefas(projeto, [daP1]), await fea.lerTarefas(null, [daP1]), await fea.lerTarefas(NAO_EXISTE, [])]);

    anota(await fea.excluirAvaliacao(p1, false, daP1));
    anota(await fea.excluirAvaliacao(p1, false, daP1)); // já excluída: a tarefa fica
    anota(await retrato());
    anota(await fea.excluirAvaliacao(p1, true, daP1)); // agora vai a tarefa
    anota(await fea.excluirAvaliacao(await idDe("college_assessments", "Leitura"), true, ler));
    anota(await retrato());

    await fea.atualizar("college_terms", termo, { ends_on: "2027-07-10" });
    anota(await retrato());
    await cliente().from("projects").delete().eq("id", projeto);
    anota(await fea.salvarAvaliacao(prova({ courseId: comp, nome: "Nova" })));
    anota(await retrato());
    const outro = String((await linhasDe("projects"))[0].id);
    anota(await fea.excluirSemestre(termo, false, outro));
    anota(await retrato());
    anota(await fea.excluirSemestre(termo, true, outro)); // já excluído: vai o projeto
    anota(await retrato());
  },

  "as páginas": async (anota) => {
    await comecar();
    const cont = await idDe("college_courses", "Contabilidade");
    // A hora da criação é a de cada banco.
    const semHora = (p: unknown) => (p && typeof p === "object" && "created_at" in p ? { ...p, created_at: "" } : p);
    anota(await fea.acharAnotacao(cont, "2027-04-14"));
    const id = novoId();
    anota(semHora(await fea.criarAnotacao(id, cont, "Contabilidade 14/04/2027", "2027-04-14")));
    anota(semHora(await fea.criarAnotacao(id, cont, "Contabilidade 14/04/2027", "2027-04-14"))); // o mesmo id: já nasceu
    anota(semHora(await fea.criarAnotacao(novoId(), cont, "contabilidade 14/04/2027", null)));
    anota(semHora(await fea.acharAnotacao(cont, "2027-04-14")));
    anota(await fea.criarAnotacao(novoId(), cont, "C# 14", null));
    anota(await fea.criarAnotacao(novoId(), NAO_EXISTE, "X", null));
    anota(await fea.criarAnotacao(novoId(), cont, " X", null));
    anota(await fea.atualizar("notes", id, { college_course_id: NAO_EXISTE }));
    anota(await fea.atualizar("notes", id, { college_course_id: null }));
    const lidas = (await fea.lerPaginas(cont)) as fea.PaginasLidas;
    anota({ links: lidas.links, materias: lidas.materias.map((m) => m.short_name).sort(), paginas: lidas.paginas.map(semHora) });
    anota(await fea.apagar("college_courses", cont));
    anota(await retrato());
  },
};

it.each(Object.keys(CENARIOS))(
  "%s: o falso responde como o de verdade",
  async (nome) => {
    const respostas: unknown[][] = [];
    for (const c of [deVerdade, supabaseFalso as unknown as Cliente]) {
      atual.cliente = c;
      const anotadas: unknown[] = [];
      await CENARIOS[nome]((r) => void anotadas.push(semIds(r)));
      respostas.push(anotadas);
    }
    const [certas, falsas] = respostas;
    certas.forEach((certa, i) => expect.soft(falsas[i], `resposta ${i + 1} de ${certas.length}`).toEqual(certa));
  },
  PRAZO,
);
