import { Link } from "react-router-dom";

import { caminhoDaPagina, FONTE_LABEL } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { Capa } from "./Capa";
import { ChipDeStatus } from "./ChipDeStatus";

type Props = {
  pagina: Pagina;
  urlDe: (src: string | null) => string | undefined;
  ligacoes: number;
};

// O cartão da galeria: a capa e, embaixo dela, o título, a fonte e o status. Os cartões da mesma linha têm a
// mesma altura, com a fonte e o status alinhados no pé.
export const CartaoDeConteudo = ({ pagina, urlDe, ligacoes }: Props) => (
  <Link
    to={caminhoDaPagina(pagina)}
    className="glass-inner flex flex-col overflow-hidden rounded-xl transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <Capa pagina={pagina} urlDe={urlDe} tamanho="cartao" />
    <span className="flex flex-1 flex-col gap-1.5 px-3 py-2.5">
      <span title={pagina.title} className="line-clamp-3 text-sm font-medium leading-snug text-foreground">
        {pagina.title}
      </span>
      <span className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="truncate text-xs text-muted-foreground">{pagina.source ? FONTE_LABEL[pagina.source] : "Conteúdo"}</span>
        <ChipDeStatus kind={pagina.kind} status={pagina.status} />
      </span>
      <span className="tabular-nums text-xs text-faint">
        {ligacoes} {ligacoes === 1 ? "ligação" : "ligações"}
      </span>
    </span>
  </Link>
);
