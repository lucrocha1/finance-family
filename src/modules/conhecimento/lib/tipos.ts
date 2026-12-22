export type TipoDePagina = "nota" | "conteudo";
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
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PaginaCompleta = Pagina & { content: string };
export type PaginaResumo = Pick<Pagina, "id" | "title" | "kind">;
export type CamposDaPagina = Pick<Pagina, "subject_id" | "tags" | "cover" | "source" | "status" | "url">;
export type Assunto = { id: string; name: string; position: number };
export type Link = { from_note_id: string; to_title: string };
export type Previa = { title: string; kind: TipoDePagina; trecho: string; citadoEm: number };
export type Citacao = { id: string; title: string; kind: TipoDePagina; trecho: string };
