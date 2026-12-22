import { useId } from "react";
import { format, parseISO } from "date-fns";
import { Quote, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { caminhoDaPagina } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { LinhaDaOrigem } from "./LinhaDaOrigem";

type Props = {
  frase: Pagina;
  origem: Pagina | null;
  /** "AAAA-MM-DD", em São Paulo. */
  hoje: string;
  /** Sem ela, não há outra para mostrar. */
  onOutra?: () => void;
  /** Mostra a frase na lateral. Sem ela (no celular), "Abrir" leva à página. */
  onVer?: () => void;
};

export function FraseDoDia({ frase, origem, hoje, onOutra, onVer }: Props) {
  const idDoTitulo = useId();
  return (
    <section aria-labelledby={idDoTitulo} className="glass flex flex-col gap-3.5 rounded-xl px-5 py-5 sm:px-7 sm:py-6">
      <div className="flex items-center justify-between gap-2.5">
        <h2 id={idDoTitulo} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Frase do dia · <span className="tabular-nums">{format(parseISO(hoje), "dd/MM/yyyy")}</span>
        </h2>
        <Quote aria-hidden="true" strokeWidth={1.5} className="size-6 shrink-0 text-faint" />
      </div>
      <blockquote className="whitespace-pre-wrap break-words text-xl font-light leading-snug tracking-tight text-foreground sm:text-[25px]">
        “{frase.quote}”
      </blockquote>
      <LinhaDaOrigem frase={frase} origem={origem} className="text-sm" />
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <div className="flex gap-2">
          {onOutra && (
            <Button variant="outline" size="pill" onClick={onOutra}>
              <RefreshCw aria-hidden="true" />
              Outra
            </Button>
          )}
          {onVer ? (
            <Button variant="outline" size="pill" onClick={onVer}>
              Ver ao lado
            </Button>
          ) : (
            <Button asChild variant="outline" size="pill">
              <Link to={caminhoDaPagina(frase)}>Abrir</Link>
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Uma por dia, sorteada entre todas. Quando a tela Hoje existir, ela vai para lá.</p>
      </div>
    </section>
  );
}
