import type { Fonte, Status, TipoDePagina } from "./tipos";

export const TIPO_LABEL: Record<TipoDePagina, string> = { nota: "Conceito", conteudo: "Conteúdo", livro: "Livro", frase: "Frase" };

export const FONTE_LABEL: Record<Fonte, string> = {
  curso: "Curso",
  video: "Vídeo",
  artigo: "Artigo",
  podcast: "Podcast",
  pesquisa: "Pesquisa",
  outro: "Outro",
};

export const FONTES: Fonte[] = ["curso", "video", "artigo", "podcast", "pesquisa", "outro"];

export const STATUS: Status[] = ["quero", "em_andamento", "concluido"];

const STATUS_CONTEUDO: Record<Status, string> = {
  quero: "Quero estudar",
  em_andamento: "Estudando",
  concluido: "Concluído",
};
const STATUS_LIVRO: Record<Status, string> = {
  quero: "Quero ler",
  em_andamento: "Lendo",
  concluido: "Lido",
};
const STATUS_GERAL: Record<Status, string> = {
  quero: "Quero",
  em_andamento: "Em andamento",
  concluido: "Concluído",
};

export function statusLabel(kind: TipoDePagina, s: Status): string {
  if (kind === "conteudo") return STATUS_CONTEUDO[s];
  return (kind === "livro" ? STATUS_LIVRO : STATUS_GERAL)[s];
}

/** As seções da Estante, na ordem da tela: primeiro o que está sendo lido. */
export const ESTANTE: { status: Status; label: string }[] = [
  { status: "em_andamento", label: "Lendo" },
  { status: "quero", label: "Quero ler" },
  { status: "concluido", label: "Lidos" },
];

export const TOM_DO_STATUS: Record<Status, "warning" | "data" | "success"> = {
  quero: "warning",
  em_andamento: "data",
  concluido: "success",
};

export const TELA_DO_TIPO: Record<TipoDePagina, { label: string; path: string }> = {
  nota: { label: "Conceitos", path: "/conhecimento/notas" },
  conteudo: { label: "Aprendizado", path: "/conhecimento/aprendizado" },
  livro: { label: "Livros", path: "/conhecimento/livros" },
  frase: { label: "Frases", path: "/conhecimento/frases" },
};

/** De que tela é o endereço, para quando a página não foi achada. */
export function tipoDoEndereco(pathname: string): TipoDePagina {
  const tipos = Object.keys(TELA_DO_TIPO) as TipoDePagina[];
  return tipos.find((k) => `${pathname}/`.startsWith(`${TELA_DO_TIPO[k].path}/`)) ?? "nota";
}

export function caminhoDaPagina(p: { id: string; kind: TipoDePagina }): string {
  return `${TELA_DO_TIPO[p.kind].path}/${p.id}`;
}
