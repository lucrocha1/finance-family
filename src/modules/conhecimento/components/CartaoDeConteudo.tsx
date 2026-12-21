import { Link } from "react-router-dom";

import { caminhoDaPagina, FONTE_LABEL } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { Capa } from "./Capa";
import { ChipDeStatus } from "./ChipDeStatus";

type Props = {
  pagina: Pagina;
  urlDe: (src: string | null) => string | undefined;
};

// O cartão da galeria: a capa e, embaixo, a fonte e o status.
export const CartaoDeConteudo = ({ pagina, urlDe }: Props) => (
  <Link
    to={caminhoDaPagina(pagina)}
    aria-label={pagina.title}
    className="glass-inner flex flex-col overflow-hidden rounded-xl transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
  >
    <Capa pagina={pagina} urlDe={urlDe} tamanho="cartao" />
    <span className="flex items-center justify-between gap-2 px-3 py-2.5">
      <span className="truncate text-xs text-muted-foreground">{pagina.source ? FONTE_LABEL[pagina.source] : "Conteúdo"}</span>
      <ChipDeStatus kind={pagina.kind} status={pagina.status} />
    </span>
  </Link>
);
