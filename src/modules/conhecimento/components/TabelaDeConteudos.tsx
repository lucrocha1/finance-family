import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";

import { caminhoDaPagina, FONTE_LABEL } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { ChipDeStatus } from "./ChipDeStatus";

type Props = {
  paginas: Pagina[];
  nomeDoAssunto: Map<string, string>;
  ligacoes: Map<string, number>;
};

const CABECA = "px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-faint";

// A vista Todos: uma linha por conteúdo, só com o que a lista já tem (nunca o texto).
export const TabelaDeConteudos = ({ paginas, nomeDoAssunto, ligacoes }: Props) => (
  <div className="glass overflow-x-auto rounded-xl">
    <table className="w-full min-w-[640px] text-sm">
      <thead>
        <tr className="border-b border-white/8">
          <th scope="col" className={CABECA}>Título</th>
          <th scope="col" className={CABECA}>Assunto</th>
          <th scope="col" className={CABECA}>Fonte</th>
          <th scope="col" className={CABECA}>Status</th>
          <th scope="col" className={CABECA}>Ligações</th>
          <th scope="col" className={CABECA}>Criado em</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white/6">
        {paginas.map((p) => (
          <tr key={p.id}>
            <td className="max-w-xs px-4 py-3">
              <Link to={caminhoDaPagina(p)} className="block truncate font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {p.title}
              </Link>
            </td>
            <td className="px-4 py-3 text-muted-foreground">{(p.subject_id && nomeDoAssunto.get(p.subject_id)) || "Sem assunto"}</td>
            <td className="px-4 py-3 text-muted-foreground">{p.source ? FONTE_LABEL[p.source] : "—"}</td>
            <td className="px-4 py-3"><ChipDeStatus kind={p.kind} status={p.status} /></td>
            <td className="tabular-nums px-4 py-3 text-muted-foreground">{ligacoes.get(p.id) ?? 0}</td>
            <td className="tabular-nums px-4 py-3 text-muted-foreground">{format(parseISO(p.created_at), "dd/MM/yyyy")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
