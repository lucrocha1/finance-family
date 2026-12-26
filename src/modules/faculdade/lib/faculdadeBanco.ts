import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Rascunho } from "./montar";
import type { Avaliacao, Entrega, Falta, Materia, Semestre, TipoDeAvaliacao } from "./tipos";

// O banco da FEA (migration 20261226120000_fea_semestre.sql). De Tarefas e do Conhecimento, só as tabelas.
// Nada daqui apaga uma página do Conhecimento.

/** O código do Postgres quando o banco recusa ("" se a resposta não chegou). */
export type Falha = { erro: string };
export const SEM_RESPOSTA = "";
const JA_EXISTE = "23505";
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

// ---------- Ler ----------

type Lote<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
/** A tabela inteira, na ordem pedida (que precisa ser estável, por causa das páginas). */
const todas = <T,>(tabela: string, colunas: string, ...ordem: string[]) =>
  fetchAllRows<T>(
    (de, ate) =>
      ordem.reduce((consulta, coluna) => consulta.order(coluna), supabase.from(tabela).select(colunas)).range(de, ate) as unknown as Lote<T>,
  );

export type Faculdade = { semestres: Semestre[]; materias: Materia[]; faltas: Falta[]; avaliacoes: Avaliacao[] };

// Os semestres todos, com o que é deles: são poucas linhas, e trocar de semestre não espera.
export async function lerFaculdade(): Promise<Faculdade | Falha> {
  const [semestres, materias, faltas, avaliacoes] = await Promise.all([
    todas<Semestre>("college_terms", "id, number, name, starts_on, ends_on, days_off, project_id", "number"),
    todas<Materia>(
      "college_courses",
      "id, term_id, code, name, short_name, kind, class_credits, work_credits, class_code, slots, professor, room, links, absence_limit, deliverable_id, result, position",
      "position", "created_at", "id",
    ),
    todas<Falta>("college_absences", "id, course_id, day, starts_at", "day", "starts_at", "id"),
    todas<Avaliacao>(
      "college_assessments", "id, course_id, name, kind, weight, grade, task_id, due_date, position", "position", "created_at", "id",
    ),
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
          .select("id, title, status, due_date, project_id, deliverable_id")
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
export const apagar = (tabela: "college_courses" | "tasks", id: string): Promise<Falha | null> =>
  conferir(supabase.from(tabela).delete().eq("id", id));

const apagarPelaFuncao = async (nome: string, args: object): Promise<Falha | null> => {
  const r = await conferir(supabase.rpc(nome, args));
  return r?.erro === NAO_ACHOU ? null : r;
};

// ---------- O semestre e as matérias ----------

/** Cria tudo ou nada. Devolve o id do semestre. */
export async function comecarSemestre({ materias, ...termo }: Rascunho): Promise<string | Falha> {
  const { data, error } = await supabase.rpc("college_start_term", { p_term: termo, p_courses: materias });
  if (!error) return data as string;
  const recusa = falha(error);
  if (recusa.erro !== SEM_RESPOSTA && recusa.erro !== JA_EXISTE) return recusa;
  // Ele pode ter nascido e só a resposta se perdido. Sem conferir, tentar de novo daria número repetido para sempre.
  const { number, name, starts_on, ends_on } = termo;
  const { data: nasceu } = await supabase
    .from("college_terms")
    .select("id")
    .eq("number", number)
    .eq("name", name.trim())
    .eq("starts_on", starts_on)
    .eq("ends_on", ends_on)
    .maybeSingle();
  return (nasceu as { id: string } | null)?.id ?? recusa;
}

export const excluirSemestre = (id: string, comProjeto: boolean) =>
  apagarPelaFuncao("college_delete_term", { p_term_id: id, p_delete_project: comProjeto });

/** Só o que a pessoa edita, do jeito que o banco aceita: sem espaço nas pontas, e campo vazio como nulo. */
export function camposDaMateria({ id: _id, term_id: _termo, deliverable_id: _entregavel, ...campos }: Partial<Materia>): Partial<Materia> {
  return Object.fromEntries(
    Object.entries(campos)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]),
  );
}

// Sem devolver a linha: o deliverable_id ainda viria nulo (o gatilho o preenche depois). Quem insere relê.
export const inserirMateria = (termId: string, position: number, campos: Partial<Materia>) =>
  conferir(supabase.from("college_courses").insert({ ...camposDaMateria(campos), term_id: termId, position }));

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
export const inserirTarefa = (t: NovaTarefa) => conferir(supabase.from("tasks").insert(t));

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
export const salvarAvaliacao = (a: AvaliacaoParaSalvar) =>
  conferir(
    supabase.rpc("college_save_assessment", {
      p_id: a.id, p_course_id: a.courseId, p_name: a.nome, p_kind: a.tipo, p_weight: a.peso, p_due_date: a.data, p_task_id: a.tarefaId,
    }),
  );

export const excluirAvaliacao = (id: string, comTarefa: boolean) =>
  apagarPelaFuncao("college_delete_assessment", { p_id: id, p_delete_task: comTarefa });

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
  const { data, error } = await supabase
    .from("notes")
    .select(COLUNAS_DA_PAGINA)
    .eq("college_course_id", courseId)
    .eq("class_day", dia)
    .in("kind", ["nota", "conteudo"])
    .order("created_at")
    .order("id")
    .limit(1);
  return error ? falha(error) : ((data as PaginaDaFea[])[0] ?? null);
}

const TENTATIVAS = 50;

/** O título é único entre as páginas: repetido, ganha " (2)", " (3)"... */
export async function criarAnotacao(courseId: string, titulo: string, dia: string | null): Promise<PaginaDaFea | Falha> {
  for (let n = 1; ; n++) {
    const title = n === 1 ? titulo : `${titulo} (${n})`;
    const { data, error } = await supabase
      .from("notes")
      .insert({ kind: "nota", title, college_course_id: courseId, class_day: dia })
      .select(COLUNAS_DA_PAGINA)
      .single();
    if (!error) return data as PaginaDaFea;
    if (error.code !== JA_EXISTE || n === TENTATIVAS) return falha(error);
  }
}
