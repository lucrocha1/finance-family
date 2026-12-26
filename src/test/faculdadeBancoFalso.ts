import { addDays, format } from "date-fns";
import { vi } from "vitest";

// O Supabase de mentira da FEA: as tabelas em memória, com o que o banco faz sozinho e os hooks esperam dele
// (chaves únicas e estrangeiras, checagens, gatilhos e as funções da migration 20261226120000_fea_semestre.sql).
// Coluna, função ou parâmetro que não existe é recusado, como no PostgREST.
export type Linha = Record<string, unknown>;
type Resposta = { data: unknown; error: { code: string; message: string } | null };

// As colunas de cada tabela (além de id e created_at), com o valor de quando ninguém manda.
const PADRAO = {
  college_terms: { number: null, name: null, starts_on: null, ends_on: null, days_off: [], project_id: null, closed_at: null },
  college_courses: {
    term_id: null, code: null, name: null, short_name: null, kind: null, class_credits: 0, work_credits: 0, class_code: null,
    slots: [], professor: null, room: null, links: [], absence_limit: null, deliverable_id: null, result: "cursando",
    final_grade: null, position: 0,
  },
  college_absences: { course_id: null, day: null, starts_at: null },
  college_assessments: { course_id: null, name: null, kind: null, weight: null, grade: null, task_id: null, due_date: null, position: 0 },
  projects: { name: null, status: "em_andamento", due_date: null },
  deliverables: { project_id: null, name: null, due_date: null, position: 0 },
  tasks: { title: null, status: "a_fazer", due_date: null, project_id: null, deliverable_id: null, repeat_every: null, repeated_from_id: null },
  notes: { kind: null, title: null, content: "", author: null, status: null, college_course_id: null, class_day: null },
  note_links: { from_note_id: null, to_title: null },
};
export type Tabela = keyof typeof PADRAO;

const OBRIGATORIAS: Record<Tabela, string[]> = {
  college_terms: ["number", "name", "starts_on", "ends_on", "days_off"],
  college_courses: ["term_id", "name", "short_name", "kind", "class_credits", "work_credits", "slots", "links", "result", "position"],
  college_absences: ["course_id", "day", "starts_at"],
  college_assessments: ["course_id", "name", "kind", "weight"],
  projects: ["name", "status"],
  deliverables: ["project_id", "name"],
  tasks: ["title", "status"],
  notes: ["kind", "title", "content"],
  note_links: ["from_note_id", "to_title"],
};

// O que acontece com quem aponta para a linha apagada: vai junto, ou só perde a ligação.
const AO_APAGAR: Partial<Record<Tabela, [Tabela, string, "junto" | "solta"][]>> = {
  college_terms: [["college_courses", "term_id", "junto"]],
  college_courses: [
    ["college_absences", "course_id", "junto"],
    ["college_assessments", "course_id", "junto"],
    ["notes", "college_course_id", "solta"],
  ],
  projects: [["deliverables", "project_id", "junto"], ["tasks", "project_id", "junto"], ["college_terms", "project_id", "solta"]],
  deliverables: [["tasks", "deliverable_id", "solta"], ["college_courses", "deliverable_id", "solta"]],
  tasks: [["college_assessments", "task_id", "solta"], ["tasks", "repeated_from_id", "solta"]],
  notes: [["note_links", "from_note_id", "junto"]],
};

class Recusa extends Error {
  constructor(readonly code: string) {
    super(`o banco recusou: ${code}`);
  }
}
const recusar = (code: string): never => {
  throw new Recusa(code);
};

const vazias = () => Object.fromEntries(Object.keys(PADRAO).map((t) => [t, []])) as unknown as Record<Tabela, Linha[]>;

export type Envio = { alvo: string; corpo: unknown; filtros: Linha; opcoes?: unknown };

export const banco = {
  linhas: vazias(),
  /** "tasks.insert" ou "rpc.college_link_term" → o código do erro que este pedido e os seguintes devolvem. */
  falhar: {} as Record<string, string | undefined>,
  /** Quantas vezes o banco grava, mas a resposta se perde no caminho. */
  perder: {} as Record<string, number | undefined>,
  /** Quantas vezes o pedido nem chega no banco. */
  naoChegar: {} as Record<string, number | undefined>,
  /** O Supabase demora ou nem responde: o service worker devolve, da leitura já feita antes, a cópia que guardou dela. */
  redeLenta: false,
  copias: new Map<string, unknown>(),
  /** Segura a resposta no caminho: ela traz o que havia quando o banco respondeu. */
  segurar: null as ((alvo: string) => Promise<void> | undefined) | null,
  /** As gravações pedidas, na ordem. */
  enviados: [] as Envio[],
  zerar() {
    this.linhas = vazias();
    this.falhar = {};
    this.perder = {};
    this.naoChegar = {};
    this.segurar = null;
    this.redeLenta = false;
    this.copias = new Map();
    this.enviados = [];
    contador = 0;
  },
  /** Põe linhas prontas, sem conferir nem disparar gatilho. */
  semear(tabela: Tabela, ...linhas: Linha[]) {
    this.linhas[tabela] = [...this.linhas[tabela], ...linhas.map((l) => nova(tabela, l))];
  },
  achar(tabela: Tabela, id: unknown): Linha | undefined {
    return this.linhas[tabela].find((l) => l.id === id);
  },
  // O mesmo que os hooks fazem, mas de outra aba ou outro aparelho (com gatilhos, sem passar por `enviados`).
  inserir: (tabela: Tabela, l: Linha) => inserir(tabela, l),
  mudar: (tabela: Tabela, id: string, campos: Linha) => mudar(tabela, (l) => l.id === id, campos),
  apagar: (tabela: Tabela, id: string) => apagar(tabela, (l) => l.id === id),
  enviadosPara(alvo: string) {
    return this.enviados.filter((e) => e.alvo === alvo);
  },
};

// ---------- Uma linha ----------

let contador = 0;

function nova(tabela: Tabela, l: Linha): Linha {
  const n = ++contador;
  const sozinhas = tabela === "note_links" ? {} : { id: `${tabela}-${n}`, created_at: new Date(Date.UTC(2027, 0, 1) + n * 1000).toISOString() };
  return normalizar(tabela, { ...sozinhas, ...PADRAO[tabela], ...l });
}

// A hora volta do banco com os segundos.
const comSegundos = (hora: unknown) => (/^\d\d:\d\d$/.test(String(hora)) ? `${hora}:00` : hora);
const normalizar = (tabela: Tabela, l: Linha) =>
  tabela === "college_absences" && "starts_at" in l ? { ...l, starts_at: comSegundos(l.starts_at) } : l;

const colunasDe = (tabela: Tabela) => [...Object.keys(PADRAO[tabela]), ...(tabela === "note_links" ? [] : ["id", "created_at"])];
const conferirColunas = (tabela: Tabela, colunas: string[], codigo: string) => {
  const existem = colunasDe(tabela);
  if (colunas.some((c) => !existem.includes(c))) recusar(codigo);
};

const cabe = (t: unknown, max: number) => t === null || (String(t).length >= 1 && String(t).length <= max);
const nomeCerto = (t: unknown, max: number) => cabe(t, max) && t === String(t).trim();
const entre = (n: unknown, min: number, max: number) => n === null || (Number(n) >= min && Number(n) <= max);

// As listas em jsonb, como os validadores da migration (college_slots_valid, college_days_off_valid, college_links_valid).
const lista = (v: unknown, itemCerto: (item: Linha) => boolean) => Array.isArray(v) && v.every((item) => itemCerto(item ?? {}));
const horaCerta = (h: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h));
const minutos = (h: unknown) => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3));
const blocoCerto = ({ weekday, start, end }: Linha) =>
  typeof weekday === "number" && /^[1-7]$/.test(String(weekday)) && horaCerta(start) && horaCerta(end) &&
  entre(minutos(end) - minutos(start), 1, 120);
const diaCerto = (d: unknown) => {
  const [ano, mes, dia] = String(d).split("-").map(Number);
  return /^[12]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d)) && dia <= new Date(ano, mes, 0).getDate();
};
const semAulaCerto = ({ from, to, reason }: Linha) => typeof reason === "string" && diaCerto(from) && diaCerto(to) && String(to) >= String(from);
const linkCerto = ({ label, url }: Linha) => typeof label === "string" && /^https?:\/\//i.test(String(url));

const CHECAGENS: Partial<Record<Tabela, (l: Linha) => boolean>> = {
  college_terms: (l) =>
    entre(l.number, 1, 20) && nomeCerto(l.name, 60) && String(l.ends_on) > String(l.starts_on) && lista(l.days_off, semAulaCerto),
  college_courses: (l) =>
    nomeCerto(l.name, 120) && nomeCerto(l.short_name, 40) && cabe(l.code, 12) && cabe(l.class_code, 10) &&
    cabe(l.professor, 80) && cabe(l.room, 80) && entre(l.absence_limit, 0, Infinity) &&
    ["obrigatoria", "eletiva", "livre", "extra"].includes(String(l.kind)) && entre(l.class_credits, 0, 20) && entre(l.work_credits, 0, 20) &&
    lista(l.slots, blocoCerto) && (l.slots as unknown[]).length <= 10 && lista(l.links, linkCerto) && entre(l.final_grade, 0, 10) &&
    ["cursando", "aprovada", "reprovada", "trancada"].includes(String(l.result)),
  college_assessments: (l) =>
    nomeCerto(l.name, 120) && ["prova", "trabalho"].includes(String(l.kind)) && Number(l.weight) > 0 && Number(l.weight) <= 100 &&
    entre(l.grade, 0, 10),
  tasks: (l) =>
    cabe(l.title, 200) && ["a_fazer", "fazendo", "feito", "cancelado"].includes(String(l.status)) &&
    (l.deliverable_id === null || l.project_id !== null),
  notes: (l) =>
    nomeCerto(l.title, 200) && /^[^[\]|#^\r\n]+$/.test(String(l.title)) &&
    (l.kind !== "frase" || (l.college_course_id === null && l.class_day === null)) &&
    // O gatilho notes_check_college_course.
    (l.college_course_id === null || !!banco.achar("college_courses", l.college_course_id)),
};

const UNICAS: Partial<Record<Tabela, (l: Linha) => unknown>> = {
  college_terms: (l) => l.number,
  college_absences: (l) => `${l.course_id}|${l.day}|${l.starts_at}`,
  college_assessments: (l) => l.task_id,
  notes: (l) => String(l.title).toLowerCase(),
};
const repetida = (tabela: Tabela, l: Linha) => {
  const chave = UNICAS[tabela]?.(l) ?? null;
  return banco.linhas[tabela].some((x) => x !== l && x.id !== l.id && chave !== null && UNICAS[tabela]!(x) === chave);
};

function conferir(tabela: Tabela, l: Linha, idRepetido = false) {
  conferirColunas(tabela, Object.keys(l), "PGRST204");
  if (OBRIGATORIAS[tabela].some((c) => l[c] === null || l[c] === undefined)) recusar("23502");
  if (CHECAGENS[tabela]?.(l) === false) recusar("23514");
  if (idRepetido || repetida(tabela, l)) recusar("23505");
  const existe = (alvo: Tabela, id: unknown) => id === null || !!banco.achar(alvo, id);
  const chavesCertas =
    (tabela !== "college_courses" || existe("college_terms", l.term_id)) &&
    (!(tabela === "college_absences" || tabela === "college_assessments") || existe("college_courses", l.course_id)) &&
    (tabela !== "tasks" ||
      (existe("projects", l.project_id) &&
        // A chave é composta: o entregável tem que ser do mesmo projeto.
        (l.deliverable_id === null || banco.achar("deliverables", l.deliverable_id)?.project_id === l.project_id)));
  if (!chavesCertas) recusar("23503");
}

// ---------- Gravar, com os gatilhos ----------

// Devolve a linha de antes dos gatilhos: o deliverable_id de uma matéria nova ainda vem nulo.
function inserir(tabela: Tabela, campos: Linha): Linha {
  const l = nova(tabela, campos);
  conferir(tabela, l, !!banco.achar(tabela, l.id));
  banco.linhas[tabela] = [...banco.linhas[tabela], l];
  if (tabela === "college_courses") criarEntregavel(l.id);
  return l;
}

function mudar(tabela: Tabela, bate: (l: Linha) => boolean, campos: Linha): Linha[] {
  const mudadas = banco.linhas[tabela].filter(bate).map((antes): [Linha, Linha] => [antes, normalizar(tabela, { ...antes, ...campos })]);
  for (const [antes, depois] of mudadas) {
    conferir(tabela, depois);
    banco.linhas[tabela] = banco.linhas[tabela].map((l) => (l === antes ? depois : l));
    aoMudar(tabela, antes, depois);
  }
  return mudadas.map(([, depois]) => depois);
}

function apagar(tabela: Tabela, bate: (l: Linha) => boolean): Linha[] {
  const saem = banco.linhas[tabela].filter(bate);
  banco.linhas[tabela] = banco.linhas[tabela].filter((l) => !saem.includes(l));
  for (const { id } of saem) {
    for (const [outra, coluna, destino] of AO_APAGAR[tabela] ?? []) {
      if (destino === "junto") apagar(outra, (l) => l[coluna] === id);
      else banco.linhas[outra] = banco.linhas[outra].map((l) => (l[coluna] === id ? { ...l, [coluna]: null } : l));
    }
  }
  return saem;
}

const aberta = (t: Linha) => t.status === "a_fazer" || t.status === "fazendo";

function aoMudar(tabela: Tabela, antes: Linha, depois: Linha) {
  const mudou = (coluna: string) => antes[coluna] !== depois[coluna];
  if (tabela === "college_courses" && mudou("short_name")) {
    mudar("deliverables", (d) => d.id === depois.deliverable_id && d.name === antes.short_name, { name: depois.short_name });
  }
  if (tabela === "college_assessments") {
    if (mudou("name")) mudar("tasks", (t) => t.id === depois.task_id && t.title === antes.name, { title: depois.name });
    if (antes.grade === null && depois.grade !== null) mudar("tasks", (t) => t.id === depois.task_id && aberta(t), { status: "feito" });
  }
  if (tabela === "college_terms" && mudou("ends_on")) {
    mudar("projects", (p) => p.id === depois.project_id && p.due_date === antes.ends_on, { due_date: depois.ends_on });
  }
  if (tabela === "tasks") {
    if (mudou("due_date")) {
      mudar("college_assessments", (a) => a.task_id === depois.id && a.due_date !== depois.due_date, { due_date: depois.due_date });
    }
    // A tarefa que se repete: feita, nasce a próxima; reaberta, a próxima some.
    if (mudou("status") && depois.status === "feito" && depois.repeat_every) {
      const { title, project_id, deliverable_id, repeat_every } = depois;
      const due_date = format(addDays(new Date(), Number(repeat_every)), "yyyy-MM-dd");
      inserir("tasks", { title, project_id, deliverable_id, repeat_every, due_date, repeated_from_id: depois.id });
    } else if (mudou("status") && antes.status === "feito") {
      apagar("tasks", (t) => t.repeated_from_id === depois.id && t.status === "a_fazer");
    }
  }
}

// ---------- As funções da migration ----------

const naFila = (tabela: Tabela, coluna: string, dono: unknown) =>
  banco.linhas[tabela].filter((l) => l[coluna] === dono).reduce((maior, l) => Math.max(maior, Number(l.position)), -1) + 1;
const obrigar = (l: Linha | undefined): Linha => l ?? recusar("P0002");

function criarEntregavel(cursoId: unknown) {
  const c = banco.achar("college_courses", cursoId)!;
  const { project_id } = banco.achar("college_terms", c.term_id)!;
  if (c.deliverable_id !== null || c.result === "trancada" || project_id === null) return;
  const d = inserir("deliverables", { project_id, name: c.short_name, position: naFila("deliverables", "project_id", project_id) });
  mudar("college_courses", (l) => l.id === cursoId, { deliverable_id: d.id });
}

function criarTarefa(avaliacaoId: unknown) {
  const a = banco.achar("college_assessments", avaliacaoId)!;
  const c = banco.achar("college_courses", a.course_id)!;
  const d = banco.achar("deliverables", c.deliverable_id);
  if (!d || a.task_id !== null || a.due_date === null || c.result === "trancada") return;
  const status = a.grade === null ? "a_fazer" : "feito";
  const t = inserir("tasks", { title: a.name, status, due_date: a.due_date, project_id: d.project_id, deliverable_id: d.id });
  mudar("college_assessments", (l) => l.id === avaliacaoId, { task_id: t.id });
}

function ligar(termoId: unknown): unknown {
  const termo = obrigar(banco.achar("college_terms", termoId));
  if (termo.project_id === null) {
    const p = inserir("projects", { name: `FEA · ${termo.name}`, due_date: termo.ends_on });
    mudar("college_terms", (l) => l.id === termoId, { project_id: p.id });
  }
  const cursos = () => banco.linhas.college_courses.filter((c) => c.term_id === termoId && c.result !== "trancada");
  cursos().forEach((c) => criarEntregavel(c.id));
  for (const c of cursos()) {
    const d = banco.achar("deliverables", c.deliverable_id);
    for (const a of banco.linhas.college_assessments.filter((x) => x.course_id === c.id)) {
      mudar("tasks", (t) => t.id === a.task_id && t.deliverable_id === null && t.project_id === d?.project_id, { deliverable_id: d?.id });
      if (a.grade === null) criarTarefa(a.id);
    }
  }
  return banco.achar("college_terms", termoId)!.project_id;
}

const aparar = (v: unknown) => (typeof v === "string" ? v.trim() : v);

const FUNCOES: Record<string, { args: string[]; fazer: (a: Linha) => unknown }> = {
  college_link_term: { args: ["p_term_id"], fazer: (a) => ligar(a.p_term_id) },
  college_start_term: {
    args: ["p_term", "p_courses"],
    fazer: (a) => {
      const { number, name, starts_on, ends_on, days_off = [] } = a.p_term as Linha;
      if (!Array.isArray(a.p_courses)) recusar("23514");
      const termo = inserir("college_terms", { number, name: aparar(name), starts_on, ends_on, days_off });
      (a.p_courses as Linha[]).forEach((c, position) =>
        inserir("college_courses", {
          term_id: termo.id, position, kind: c.kind, class_credits: c.class_credits, work_credits: c.work_credits, slots: c.slots ?? [],
          name: aparar(c.name), short_name: aparar(c.short_name), code: aparar(c.code) || null, class_code: aparar(c.class_code) || null,
        }),
      );
      ligar(termo.id);
      return termo.id;
    },
  },
  college_save_assessment: {
    args: ["p_id", "p_course_id", "p_name", "p_kind", "p_weight", "p_due_date", "p_task_id"],
    fazer: (a) => {
      const curso = obrigar(banco.achar("college_courses", a.p_course_id));
      const campos = { name: aparar(a.p_name), kind: a.p_kind, weight: a.p_weight, due_date: a.p_due_date };
      let dataDeAntes: unknown = null;
      let id = a.p_id;
      if (id === null) {
        const tarefa = banco.achar("tasks", a.p_task_id);
        if (a.p_task_id !== null && (!tarefa || curso.deliverable_id === null || tarefa.deliverable_id !== curso.deliverable_id)) recusar("23514");
        const position = naFila("college_assessments", "course_id", curso.id);
        id = inserir("college_assessments", { ...campos, course_id: curso.id, task_id: a.p_task_id, position }).id;
        mudar("tasks", (t) => t.id === a.p_task_id, { title: campos.name, due_date: campos.due_date });
      } else {
        const antes = obrigar(banco.achar("college_assessments", id));
        if (antes.course_id !== a.p_course_id) recusar("23514");
        dataDeAntes = antes.due_date;
        mudar("college_assessments", (l) => l.id === id, campos);
        mudar("tasks", (t) => t.id === antes.task_id && t.due_date !== campos.due_date, { due_date: campos.due_date });
      }
      const agora = banco.achar("college_assessments", id)!;
      if (agora.task_id === null && agora.due_date !== null && agora.due_date !== dataDeAntes) {
        if (curso.deliverable_id === null && curso.result !== "trancada") ligar(curso.term_id);
        criarTarefa(id);
      }
      return banco.achar("college_assessments", id);
    },
  },
  college_delete_assessment: {
    args: ["p_id", "p_delete_task"],
    fazer: (a) => {
      const { task_id } = obrigar(apagar("college_assessments", (l) => l.id === a.p_id)[0]);
      if (a.p_delete_task) apagar("tasks", (t) => t.id === task_id);
      return null;
    },
  },
  college_delete_term: {
    args: ["p_term_id", "p_delete_project"],
    fazer: (a) => {
      const { project_id } = obrigar(apagar("college_terms", (l) => l.id === a.p_term_id)[0]);
      if (a.p_delete_project) apagar("projects", (p) => p.id === project_id);
      return null;
    },
  },
};

// ---------- O cliente ----------

// Como o supabase-js devolve a queda da rede: sem código.
const CAIU: Resposta = { data: null, error: { code: "", message: "TypeError: Load failed" } };
const gastar = (quantas: Record<string, number | undefined>, alvo: string) => {
  const n = quantas[alvo] ?? 0;
  if (n > 0) quantas[alvo] = n - 1;
  return n > 0;
};

// Cada pedido é uma transação: recusado, nada dele fica.
async function responder(alvo: string, fazer: () => unknown, copia?: { data: unknown }): Promise<Resposta> {
  await Promise.resolve();
  if (copia) {
    await banco.segurar?.(alvo);
    return { data: copia.data, error: null };
  }
  if (gastar(banco.naoChegar, alvo)) {
    await banco.segurar?.(alvo);
    return CAIU;
  }
  const antes = { ...banco.linhas };
  let resposta: Resposta;
  try {
    const codigo = banco.falhar[alvo];
    if (codigo !== undefined) recusar(codigo);
    resposta = { data: fazer(), error: null };
  } catch (e) {
    if (!(e instanceof Recusa)) throw e;
    banco.linhas = antes;
    resposta = { data: null, error: { code: e.code, message: e.message } };
  }
  await banco.segurar?.(alvo);
  return gastar(banco.perder, alvo) ? CAIU : resposta;
}

const LIMITE_DO_POSTGREST = 1000;

function consulta(tabela: Tabela) {
  let op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  let corpo: Linha | Linha[] = {};
  let opcoes: { onConflict?: string; ignoreDuplicates?: boolean } | undefined;
  let colunas: string[] | null = null;
  let quantas: "varias" | "uma" | "talvez" = "varias";
  let faixa: [number, number] = [0, Infinity];
  const filtros: Linha = {};
  const testes: ((l: Linha) => boolean)[] = [];
  const ordem: string[] = [];
  const valor = (coluna: string, v: unknown) => normalizar(tabela, { [coluna]: v })[coluna];
  const bate = (l: Linha) => testes.every((t) => t(l));

  const filtrar = (coluna: string, valores: unknown[]) => {
    const aceitos = valores.map((v) => valor(coluna, v));
    // Nulo não é igual a nada (o PostgREST pede is.null).
    testes.push((l) => l[coluna] !== null && aceitos.includes(l[coluna]));
  };
  const comparar = (a: Linha, b: Linha) => {
    for (const c of ordem) {
      const [x, y] = [a[c] as string, b[c] as string];
      if (x !== y) return x === null ? 1 : y === null ? -1 : x < y ? -1 : 1;
    }
    return 0;
  };
  const fazer = () => {
    conferirColunas(tabela, [...Object.keys(filtros).map((c) => c.split(".")[0]), ...ordem, ...(colunas ?? [])], "42703");
    let linhas: Linha[];
    if (op === "insert") linhas = [corpo].flat().map((l) => inserir(tabela, l));
    else if (op === "upsert") {
      if (opcoes?.onConflict !== "course_id,day,starts_at" || !opcoes.ignoreDuplicates) recusar("42P10");
      linhas = [corpo].flat().flatMap((l) => (repetida(tabela, nova(tabela, l)) ? [] : [inserir(tabela, l)]));
    } else if (op === "update") linhas = mudar(tabela, bate, corpo as Linha);
    else if (op === "delete") linhas = apagar(tabela, bate);
    else {
      const [de, ate] = faixa;
      linhas = banco.linhas[tabela].filter(bate).sort(comparar).slice(de, Math.min(ate + 1, de + LIMITE_DO_POSTGREST));
    }
    if (!colunas) return null;
    if (quantas !== "varias" && (linhas.length > 1 || (quantas === "uma" && linhas.length === 0))) recusar("PGRST116");
    const vistas = linhas.map((l) => Object.fromEntries(colunas!.map((c) => [c, l[c]])));
    const lidas = quantas === "varias" ? vistas : (vistas[0] ?? null);
    if (op === "select") banco.copias.set(endereco(), lidas);
    return lidas;
  };
  // O endereço de uma leitura é tudo o que ela pede.
  const endereco = () => JSON.stringify([tabela, colunas, filtros, ordem, faixa, quantas]);

  const api = {
    select: (c: string) => ((colunas = c.split(",").map((x) => x.trim())), api),
    insert: (c: Linha | Linha[]) => ((op = "insert"), (corpo = c), api),
    upsert: (c: Linha | Linha[], o?: typeof opcoes) => ((op = "upsert"), (corpo = c), (opcoes = o), api),
    update: (c: Linha) => ((op = "update"), (corpo = c), api),
    delete: () => ((op = "delete"), api),
    eq: (c: string, v: unknown) => ((filtros[c] = v), filtrar(c, [v]), api),
    neq: (c: string, v: unknown) => ((filtros[`${c}.neq`] = v), testes.push((l) => l[c] !== v), api),
    in: (c: string, v: unknown[]) => ((filtros[c] = v), filtrar(c, v), api),
    order: (c: string) => (ordem.push(c), api),
    range: (de: number, ate: number) => ((faixa = [de, ate]), api),
    limit: (n: number) => ((faixa = [0, n - 1]), api),
    single: () => ((quantas = "uma"), api),
    maybeSingle: () => ((quantas = "talvez"), api),
    then: (ok: (r: Resposta) => unknown, no?: (e: unknown) => unknown) => {
      const alvo = `${tabela}.${op}`;
      if (op !== "select") banco.enviados.push({ alvo, corpo, filtros, opcoes });
      const temCopia = op === "select" && banco.redeLenta && banco.copias.has(endereco());
      return responder(alvo, fazer, temCopia ? { data: banco.copias.get(endereco()) } : undefined).then(ok, no);
    },
  };
  return api;
}

function rpc(nome: string, args: Linha) {
  const alvo = `rpc.${nome}`;
  banco.enviados.push({ alvo, corpo: args, filtros: {} });
  return responder(alvo, () => {
    const funcao = FUNCOES[nome];
    if (!funcao || Object.keys(args).sort().join() !== [...funcao.args].sort().join()) recusar("PGRST202");
    return funcao.fazer(args);
  });
}

export const supabaseFalso = { from: vi.fn(consulta), rpc: vi.fn(rpc) };
