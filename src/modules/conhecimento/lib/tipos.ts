export type TipoDePagina = "nota" | "conteudo" | "livro" | "frase";
export type Fonte = "curso" | "video" | "artigo" | "podcast" | "pesquisa" | "outro";
export type Status = "quero" | "em_andamento" | "concluido";

export type Pagina = {
  id: string;
  kind: TipoDePagina;
  title: string;
  subject_id: string | null;
  tags: string[];
  cover: string | null;
  source: Fonte | null;
  status: Status | null;
  url: string | null;
  /** O autor do livro ou quem disse a frase. */
  author: string | null;
  /** O texto da frase. */
  quote: string | null;
  /** Em que página ou minuto da origem a frase está. */
  place: string | null;
  /** O livro ou conteúdo de onde a frase veio. */
  source_note_id: string | null;
  started_on: string | null;
  finished_on: string | null;
  pages: number | null;
  rating: number | null;
  /** A matéria da faculdade e o dia da aula. */
  college_course_id: string | null;
  class_day: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PaginaCompleta = Pagina & { content: string };
// Os opcionais são o que a rede e a frase citada leem; quem só quer o nome e o tipo não precisa deles.
export type PaginaResumo = Pick<Pagina, "id" | "title" | "kind"> &
  Partial<Pick<Pagina, "author" | "quote" | "place" | "source" | "source_note_id" | "college_course_id">>;
export type CamposDaPagina = Pick<
  Pagina,
  | "subject_id"
  | "tags"
  | "cover"
  | "source"
  | "status"
  | "url"
  | "author"
  | "quote"
  | "place"
  | "source_note_id"
  | "started_on"
  | "finished_on"
  | "pages"
  | "rating"
  | "college_course_id"
  | "class_day"
>;
/** O título pode ser uma conta sobre os títulos em uso, para o nome não repetir. */
export type NovaPagina = { kind: TipoDePagina; title?: string | ((titulos: string[]) => string) } & Partial<CamposDaPagina>;
/** Uma matéria da faculdade, como o Conhecimento a vê. `atual`: é do semestre que contém hoje. */
export type MateriaResumo = { id: string; name: string; short_name: string; atual: boolean };
export type Assunto = { id: string; name: string; position: number };
export type Link = { from_note_id: string; to_title: string };
export type Previa = { title: string; kind: TipoDePagina; trecho: string; citadoEm: number; detalhe?: string | null };
export type Citacao = { id: string; title: string; kind: TipoDePagina; trecho: string };
