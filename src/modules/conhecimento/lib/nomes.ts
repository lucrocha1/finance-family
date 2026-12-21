import type { Fonte, Status, TipoDePagina } from "./tipos";

export const TIPO_LABEL: Record<TipoDePagina, string> = { nota: "Nota", conteudo: "Conteúdo" };

export const FONTE_LABEL: Record<Fonte, string> = {
  curso: "Curso",
  video: "Vídeo",
  artigo: "Artigo",
  podcast: "Podcast",
  pesquisa: "Pesquisa",
  outro: "Outro",
};

export const FONTES: Fonte[] = ["curso", "video", "artigo", "podcast", "pesquisa", "outro"];

const STATUS_CONTEUDO: Record<Status, string> = {
  quero: "Quero estudar",
  em_andamento: "Estudando",
  concluido: "Concluído",
};
const STATUS_GERAL: Record<Status, string> = {
  quero: "Quero",
  em_andamento: "Em andamento",
  concluido: "Concluído",
};

export function statusLabel(kind: TipoDePagina, s: Status): string {
  return (kind === "conteudo" ? STATUS_CONTEUDO : STATUS_GERAL)[s];
}

export const TOM_DO_STATUS: Record<Status, "warning" | "data" | "success"> = {
  quero: "warning",
  em_andamento: "data",
  concluido: "success",
};

export const TELA_DO_TIPO: Record<TipoDePagina, { label: string; path: string }> = {
  nota: { label: "Notas", path: "/conhecimento/notas" },
  conteudo: { label: "Aprendizado", path: "/conhecimento/aprendizado" },
};

export function caminhoDaPagina(p: { id: string; kind: TipoDePagina }): string {
  return `${TELA_DO_TIPO[p.kind].path}/${p.id}`;
}
