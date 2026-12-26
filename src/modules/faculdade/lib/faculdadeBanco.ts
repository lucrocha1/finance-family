import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Rascunho } from "./montar";
import type { Avaliacao, Entrega, Falta, Materia, Semestre, TipoDeAvaliacao } from "./tipos";

// O banco da FEA (migration 20261226120000_fea_semestre.sql). De Tarefas e do Conhecimento, só as tabelas.
// Nada daqui apaga uma página do Conhecimento.

/** O código do Postgres quando o banco recusa ("" se a resposta não chegou). */
export type Falha = { erro: string };
export const SEM_RESPOSTA = "";
export const JA_EXISTE = "23505";
/** O projeto ou o entregável da tarefa não existe mais. */
export const SEM_DESTINO = "23503";
export const NAO_ACHOU = "P0002";

export const falhou = (r: unknown): r is Falha => typeof r === "object" && r !== null && "erro" in r;
const falha = (error: unknown): Falha => ({ erro: (error as { code?: string } | null)?.code ?? SEM_RESPOSTA });

type Resposta = PromiseLike<{ data: unknown; error: unknown }>;
const conferir = async (pedido: Resposta): Promise<Falha | null> => {
  const { error } = await pedido;
  return error ? falha(error) : null;
};

// O jsonb devolve as chaves de um objeto em outra ordem.
const emOrdem = (v: unknown) =>
  JSON.stringify(v, (_chave, x) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  );
/** A linha existe e está com estes valores? */
export const tem = (linha: object | undefined, campos: object): boolean =>
  !!linha && Object.entries(campos).every(([coluna, v]) => v === undefined || emOrdem((linha as Record<string, unknown>)[coluna]) === emOrdem(v));

/**
 * Para procurar uma linha sem cair na cópia guardada do service worker, que responde quando a rede demora: o
 * filtro não tira nada, mas o endereço nunca se repete.
 */
const semCopia = <C,>(consulta: C): C => (consulta as { neq(coluna: string, valor: string): C }).neq("id", crypto.randomUUID());

// ---------- Ler ----------

type Lote<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
/** A tabela inteira, na ordem pedida (que precisa ser estável, por causa das páginas). */
const todas = <T,>(tabela: string, colunas: string, ...ordem: string[]) =>
  fetchAllRows<T>(
    (de, ate) =>
      ordem.reduce((consulta, coluna) => consulta.order(coluna), supabase.from(tabela).select(colunas)).range(de, ate) as unknown as Lote<T>,
  );

export type Faculdade = { semestres: Semestre[]; materias: Materia[]; faltas: Falta[]; avaliacoes: Avaliacao[] };

const DA_MATERIA =
  "id, term_id, code, name, short_name, kind, class_credits, work_credits, class_code, slots, professor, room, links, absence_limit, deliverable_id, result, position";
const DA_AVALIACAO = "id, course_id, name, kind, weight, grade, task_id, due_date, position";
const DA_TAREFA = "id, title, status, due_date, project_id, deliverable_id";

// Os semestres todos, com o que é deles: são poucas linhas, e trocar de semestre não espera.
export async function lerFaculdade(): Promise<Faculdade | Falha> {
  const [semestres, materias, faltas, avaliacoes] = await Promise.all([
    todas<Semestre>("college_terms", "id, number, name, starts_on, ends_on, days_off, project_id", "number"),
    todas<Materia>("college_courses", DA_MATERIA, "position", "created_at", "id"),
    todas<Falta>("college_absences", "id, course_id, day, starts_at", "day", "starts_at", "id"),
    todas<Avaliacao>("college_assessments", DA_AVALIACAO, "position", "created_at", "id"),
  ]);
  const erro = semestres.error ?? materias.error ?? faltas.error ?? avaliacoes.error;
  if (erro) return falha(erro);
  return {
    semestres: semestres.data,
    materias: materias.data,
    // A hora volta como "19:30:00".
    faltas: faltas.data.map((f) => ({ ...f, starts_at: f.starts_at.slice(0, 5) })),
    avaliacoes: avaliacoes.data,
  };
}

/** A situação do projeto (nula se ele não existe) e as tarefas: as dele e as pedidas pelo id, que podem ter sido movidas. */
export async function lerTarefas(projetoId: string | null, ids: string[]): Promise<{ situacao: string | null; tarefas: Entrega[] } | Falha> {
  const ler = (coluna: string, valores: string[]) =>
    fetchAllRows<Entrega>(
      (de, ate) =>
        supabase
          .from("tasks")
          .select(DA_TAREFA)
          .in(coluna, valores)
          .order("created_at")
          .order("id")
          .range(de, ate) as unknown as Lote<Entrega>,
    );
  const nenhuma = { data: [] as Entrega[], error: null };
  const [projeto, dele, pedidas] = await Promise.all([
    projetoId ? supabase.from("projects").select("status").eq("id", projetoId).maybeSingle() : { data: null, error: null },
    projetoId ? ler("project_id", [projetoId]) : nenhuma,
    ids.length ? ler("id", ids) : nenhuma,
  ]);
  const erro = projeto.error ?? dele.error ?? pedidas.error;
  if (erro) return falha(erro);
  const jaVeio = new Set(dele.data.map((t) => t.id));
  return {
    situacao: (projeto.data as { status: string } | null)?.status ?? null,
    tarefas: [...dele.data, ...pedidas.data.filter((t) => !jaVeio.has(t.id))],
  };
}

// ---------- Gravar uma linha ----------

type TabelaEditavel = "college_terms" | "college_courses" | "college_assessments" | "projects" | "tasks" | "notes";

/** Linha apagada em outra aba não dá erro no banco, só não muda nada: conta como falha. */
export async function atualizar(tabela: TabelaEditavel, id: string, campos: object): Promise<Falha | null> {
  const { data, error } = await supabase.from(tabela).update(campos).eq("id", id).select("id");
  if (error) return falha(error);
  return data?.length ? null : { erro: NAO_ACHOU };
}

/** O que já não existe conta como apagado. */
export const apagar = (tabela: "college_courses" | "projects" | "tasks", id: string): Promise<Falha | null> =>
  conferir(supabase.from(tabela).delete().eq("id", id));

/** Já excluída em outra aba conta como excluída; `eJunto` apaga o que ele pediu que fosse com ela, e pode ter ficado. */
const apagarPelaFuncao = async (nome: string, args: object, eJunto: () => Promise<Falha | null> | null): Promise<Falha | null> => {
  const r = await conferir(supabase.rpc(nome, args));
  return r?.erro === NAO_ACHOU ? eJunto() : r;
};

// ---------- O semestre e as matérias ----------

/** Cria tudo ou nada. Devolve o id do semestre. */
export async function comecarSemestre({ materias, ...termo }: Rascunho): Promise<string | Falha> {
  const { data, error } = await supabase.rpc("college_start_term", { p_term: termo, p_courses: materias });
  return error ? falha(error) : (data as string);
}

/** O semestre que este rascunho criou, se está entre os lidos: as mesmas datas e as mesmas matérias. Nulo se não está. */
export function semestreDoRascunho(lido: Faculdade, { materias, ...termo }: Rascunho): string | null {
  const semestre = lido.semestres.find((s) => tem(s, { ...termo, name: termo.name.trim() }));
  const dele = lido.materias.filter((m) => m.term_id === semestre?.id);
  const iguais = dele.length === materias.length && dele.every((m, i) => tem(m, camposDaMateria(materias[i])));
  return semestre && iguais ? semestre.id : null;
}

export const excluirSemestre = (id: string, comProjeto: boolean, projetoId: string | null) =>
  apagarPelaFuncao("college_delete_term", { p_term_id: id, p_delete_project: comProjeto }, () =>
    comProjeto && projetoId ? apagar("projects", projetoId) : null,
  );

/** Só o que a pessoa edita, do jeito que o banco aceita: sem espaço nas pontas, e campo vazio como nulo. */
export function camposDaMateria({ id: _id, term_id: _termo, deliverable_id: _entregavel, ...campos }: Partial<Materia>): Partial<Materia> {
  return Object.fromEntries(
    Object.entries(campos)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]),
  );
}

/**
 * O id vem pronto, o mesmo na nova tentativa: se a de antes gravou e só a resposta se perdeu, o banco recusa o id
 * repetido, e basta deixar a linha com os campos de agora.
 */
async function criar(tabela: "college_courses" | "tasks", id: string, campos: object, soAoCriar: object = {}): Promise<Falha | null> {
  const r = await conferir(supabase.from(tabela).insert({ ...campos, ...soAoCriar, id }));
  return r?.erro === JA_EXISTE ? atualizar(tabela, id, campos) : r;
}

/**
 * Devolve a matéria como ficou, já com o entregável (o gatilho o põe depois do insert). Se criou, mas não deu para ler,
 * é a que foi mandada, com o entregável por saber (sem valor, que não é o mesmo que nulo).
 */
export async function inserirMateria(id: string, termId: string, position: number, dados: Partial<Materia>): Promise<Materia | null | Falha> {
  const campos = camposDaMateria(dados);
  const erro = await criar("college_courses", id, campos, { term_id: termId, position });
  if (erro) return erro;
  const { data, error } = await supabase.from("college_courses").select(DA_MATERIA).eq("id", id).maybeSingle();
  if (!error) return data as Materia | null;
  const vazia = { code: null, class_code: null, professor: null, room: null, links: [], absence_limit: null, result: "cursando" };
  return { ...vazia, ...campos, id, term_id: termId, position } as Materia;
}

/** Cria o que falta em Tarefas. Devolve o id do projeto. */
export async function ligarSemestre(termId: string): Promise<string | Falha> {
  const { data, error } = await supabase.rpc("college_link_term", { p_term_id: termId });
  return error ? falha(error) : (data as string);
}

// ---------- Faltas ----------

type Aula = Omit<Falta, "id">;

/** A que já está no banco (outro toque, outro aparelho) fica como está. */
export const marcarFaltas = (aulas: Aula[]) =>
  conferir(supabase.from("college_absences").upsert(aulas, { onConflict: "course_id,day,starts_at", ignoreDuplicates: true }));

// Pela aula, e não pelo id: Desfazer logo depois de marcar ainda não tem o id do banco.
export async function desmarcarFaltas(aulas: Aula[]): Promise<Falha | null> {
  const porDia = new Map<string, Aula[]>();
  for (const a of aulas) {
    const chave = `${a.course_id}|${a.day}`;
    porDia.set(chave, [...(porDia.get(chave) ?? []), a]);
  }
  const respostas = await Promise.all(
    [...porDia.values()].map((doDia) =>
      conferir(
        supabase
          .from("college_absences")
          .delete()
          .eq("course_id", doDia[0].course_id)
          .eq("day", doDia[0].day)
          .in("starts_at", doDia.map((a) => a.starts_at)),
      ),
    ),
  );
  return respostas.find((r) => r !== null) ?? null;
}

// ---------- Provas e entregas ----------

type NovaTarefa = Pick<Entrega, "title" | "due_date" | "project_id" | "deliverable_id">;
export async function inserirTarefa(id: string, t: NovaTarefa): Promise<Entrega | Falha> {
  return (await criar("tasks", id, t)) ?? { ...t, id, status: "a_fazer" };
}

/** Refaz o que falta em Tarefas e diz onde a tarefa da matéria entra agora. */
export async function religar(termId: string, courseId: string): Promise<Pick<NovaTarefa, "project_id" | "deliverable_id"> | Falha> {
  const project_id = await ligarSemestre(termId);
  if (falhou(project_id)) return project_id;
  const { data, error } = await supabase.from("college_courses").select("deliverable_id").eq("id", courseId).maybeSingle();
  if (error) return falha(error);
  const deliverable_id = (data as { deliverable_id: string | null } | null)?.deliverable_id;
  return deliverable_id ? { project_id, deliverable_id } : { erro: NAO_ACHOU };
}

export type AvaliacaoParaSalvar = {
  id: string | null; // nulo cria
  courseId: string;
  nome: string;
  tipo: TipoDeAvaliacao;
  peso: number;
  data: string | null;
  tarefaId: string | null; // só na criação: a tarefa que passa a valer nota
};
export async function salvarAvaliacao(a: AvaliacaoParaSalvar): Promise<Avaliacao | Falha> {
  const { data, error } = await supabase.rpc("college_save_assessment", {
    p_id: a.id, p_course_id: a.courseId, p_name: a.nome, p_kind: a.tipo, p_weight: a.peso, p_due_date: a.data, p_task_id: a.tarefaId,
  });
  if (error) return falha(error);
  const linha = data as Record<string, unknown>;
  return Object.fromEntries(DA_AVALIACAO.split(", ").map((coluna) => [coluna, linha[coluna]])) as Avaliacao;
}

/** Os campos de uma avaliação como o banco os guarda (o peso tem duas casas). */
export const camposDaAvaliacao = (a: AvaliacaoParaSalvar) =>
  ({ course_id: a.courseId, name: a.nome.trim(), kind: a.tipo, weight: Number(a.peso.toFixed(2)), due_date: a.data });

export async function acharAvaliacao(courseId: string, qual: (a: Avaliacao) => boolean): Promise<Avaliacao | null | Falha> {
  const { data, error } = await semCopia(supabase.from("college_assessments").select(DA_AVALIACAO).eq("course_id", courseId));
  if (error) return falha(error);
  return (data as Avaliacao[]).find(qual) ?? null;
}
export async function acharTarefa(id: string): Promise<Entrega | null | Falha> {
  const { data, error } = await semCopia(supabase.from("tasks").select(DA_TAREFA).eq("id", id)).maybeSingle();
  return error ? falha(error) : (data as Entrega | null);
}

export const excluirAvaliacao = (id: string, comTarefa: boolean, tarefaId: string | null) =>
  apagarPelaFuncao("college_delete_assessment", { p_id: id, p_delete_task: comTarefa }, () =>
    comTarefa && tarefaId ? apagar("tasks", tarefaId) : null,
  );

// ---------- As páginas do Conhecimento ----------

export type PaginaDaFea = {
  id: string;
  kind: "nota" | "conteudo" | "livro" | "frase";
  title: string;
  author: string | null;
  college_course_id: string | null;
  class_day: string | null;
  created_at: string;
};
export type LinkDaPagina = { from_note_id: string; to_title: string };
const COLUNAS_DA_PAGINA = "id, kind, title, author, college_course_id, class_day, created_at";
const LOTE_DE_IDS = 150;

export type PaginasLidas = {
  /** Todas, porque uma anotação pode ligar para qualquer uma. */
  paginas: PaginaDaFea[];
  /** Só os que saem das páginas da matéria. */
  links: LinkDaPagina[];
  materias: Pick<Materia, "id" | "short_name">[];
};

export async function lerPaginas(courseId: string): Promise<PaginasLidas | Falha> {
  const [paginas, materias] = await Promise.all([
    todas<PaginaDaFea>("notes", COLUNAS_DA_PAGINA, "created_at", "id"),
    todas<Pick<Materia, "id" | "short_name">>("college_courses", "id, short_name", "id"),
  ]);
  if (paginas.error || materias.error) return falha(paginas.error ?? materias.error);

  const daqui = paginas.data.filter((p) => p.college_course_id === courseId).map((p) => p.id);
  const lotes = Array.from({ length: Math.ceil(daqui.length / LOTE_DE_IDS) }, (_, i) => daqui.slice(i * LOTE_DE_IDS, (i + 1) * LOTE_DE_IDS));
  const links = await Promise.all(
    lotes.map((ids) =>
      fetchAllRows<LinkDaPagina>((de, ate) =>
        supabase.from("note_links").select("from_note_id, to_title").in("from_note_id", ids).order("from_note_id").order("to_title").range(de, ate),
      ),
    ),
  );
  const erro = links.find((l) => l.error)?.error;
  if (erro) return falha(erro);
  return { paginas: paginas.data, materias: materias.data, links: links.flatMap((l) => l.data) };
}

/** A página da aula daquele dia, feita aqui ou em outro aparelho. Com mais de uma, a primeira. */
export async function acharAnotacao(courseId: string, dia: string): Promise<PaginaDaFea | null | Falha> {
  const { data, error } = await semCopia(
    supabase.from("notes").select(COLUNAS_DA_PAGINA).eq("college_course_id", courseId).eq("class_day", dia).in("kind", ["nota", "conteudo"]),
  )
    .order("created_at")
    .order("id")
    .limit(1);
  return error ? falha(error) : ((data as PaginaDaFea[])[0] ?? null);
}

const TENTATIVAS = 50;

/**
 * O título é único entre as páginas: repetido, ganha " (2)", " (3)"... O id vem pronto: sem resposta, ou se ele já
 * existe (uma tentativa de antes gravou), a página é procurada por ele.
 */
export async function criarAnotacao(id: string, courseId: string, titulo: string, dia: string | null): Promise<PaginaDaFea | Falha> {
  for (let n = 1; ; n++) {
    const title = n === 1 ? titulo : `${titulo} (${n})`;
    const { data, error } = await supabase
      .from("notes")
      .insert({ id, kind: "nota", title, college_course_id: courseId, class_day: dia })
      .select(COLUNAS_DA_PAGINA)
      .single();
    if (!error) return data as PaginaDaFea;
    const recusa = falha(error);
    if (recusa.erro !== JA_EXISTE && recusa.erro !== SEM_RESPOSTA) return recusa;
    const { data: nasceu, error: naoLeu } = await semCopia(supabase.from("notes").select(COLUNAS_DA_PAGINA).eq("id", id)).maybeSingle();
    if (naoLeu) return falha(naoLeu);
    if (nasceu) return nasceu as PaginaDaFea;
    if (recusa.erro === SEM_RESPOSTA || n === TENTATIVAS) return recusa;
  }
}
