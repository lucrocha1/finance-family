import { Link } from "react-router-dom";

import { dataNaTela, paginasNaTela } from "../lib/livros";
import { caminhoDaPagina } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { CapaDoLivro } from "./CapaDoLivro";
import { Estrelas } from "./Estrelas";

/** A linha que o status pede: desde quando está lendo, o tamanho do que falta ler ou a nota e o fim. */
export const ResumoDoLivro = ({ livro }: { livro: Pagina }) => {
  if (livro.status === "concluido") {
    if (livro.rating === null && !livro.finished_on) return null;
    return (
      <span className="tabular-nums flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        <Estrelas valor={livro.rating} />
        {livro.finished_on && <span>{dataNaTela(livro.finished_on)}</span>}
      </span>
    );
  }
  const linha =
    livro.status === "em_andamento"
      ? livro.started_on && `Desde ${dataNaTela(livro.started_on)}`
      : livro.pages !== null && paginasNaTela(livro.pages);
  return linha ? <span className="tabular-nums block text-xs text-faint">{linha}</span> : null;
};

type Props = {
  livro: Pagina;
  urlDe: (src: string | null) => string | undefined;
};

// O livro na Estante: a capa em pé e, embaixo, o título, o autor e a linha do status.
export const LivroNaEstante = ({ livro, urlDe }: Props) => (
  <Link
    to={caminhoDaPagina(livro)}
    className="group flex min-w-0 flex-col gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <CapaDoLivro pagina={livro} urlDe={urlDe} className="transition-transform group-hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none" />
    <span className="flex min-w-0 flex-col gap-1">
      <span className="line-clamp-2 break-words text-[13px] font-medium leading-snug text-foreground">{livro.title}</span>
      {livro.author && <span className="truncate text-xs text-muted-foreground">{livro.author}</span>}
      <ResumoDoLivro livro={livro} />
    </span>
  </Link>
);
