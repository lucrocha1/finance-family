import { Link } from "react-router-dom";

import { dataNaTela } from "../lib/livros";
import { caminhoDaPagina } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { ChipDeStatus } from "./ChipDeStatus";
import { Estrelas } from "./Estrelas";

type Props = {
  livros: Pagina[];
  /** Quantas frases saíram de cada livro, pelo id. */
  frases: Map<string, number>;
};

const CABECA = "px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-faint";
const CELULA = "px-4 py-3 text-muted-foreground";
// Só número e data: a classe troca a fonte, e um nome sairia na fonte de número.
const NUMERO = `tabular-nums ${CELULA}`;
const VAZIO = "—";

// A vista Tabela: uma linha por livro.
export const TabelaDeLivros = ({ livros, frases }: Props) => (
  <div className="glass overflow-x-auto rounded-xl">
    <table className="w-full min-w-[760px] text-sm">
      <thead>
        <tr className="border-b border-white/8">
          {["Livro", "Autor", "Páginas", "Status", "Nota", "Terminou", "Frases"].map((c) => (
            <th key={c} scope="col" className={CABECA}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-white/6">
        {livros.map((l) => (
          <tr key={l.id}>
            <th scope="row" className="max-w-xs px-4 py-3 text-left">
              <Link to={caminhoDaPagina(l)} className="block max-w-xs truncate font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {l.title}
              </Link>
            </th>
            <td className={CELULA}>{l.author ?? VAZIO}</td>
            <td className={NUMERO}>{l.pages?.toLocaleString("pt-BR") ?? VAZIO}</td>
            <td className="px-4 py-3"><ChipDeStatus kind={l.kind} status={l.status} /></td>
            <td className={CELULA}>{l.rating === null ? VAZIO : <Estrelas valor={l.rating} />}</td>
            {/* Um livro que voltou para Lendo guarda a data escondida. */}
            <td className={NUMERO}>{l.status === "concluido" && l.finished_on ? dataNaTela(l.finished_on) : VAZIO}</td>
            <td className={NUMERO}>{frases.get(l.id) ?? 0}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
