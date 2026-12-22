import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { TIPO_LABEL } from "../lib/nomes";
import type { Previa } from "../lib/tipos";

type Props = {
  titulo: string;
  /** undefined enquanto carrega; null quando a página não existe. */
  previa: Previa | null | undefined;
  /** O link na tela, para o cartão ficar logo abaixo (ou acima, perto do fim da tela). */
  ancora: DOMRect;
};

const LARGURA = 320;
const ALTURA_ESPERADA = 190;

/** O que a prévia conta da página: a frase e de onde ela veio, ou o autor (quando há) e as primeiras linhas. */
function Corpo({ previa: { kind, trecho, detalhe } }: { previa: Previa }) {
  if (kind === "frase") {
    return (
      <>
        <p className="line-clamp-4 whitespace-pre-line italic">“{trecho}”</p>
        <p className={cn("mt-1 text-xs", detalhe ? "text-muted-foreground" : "text-faint")}>{detalhe || "Sem origem"}</p>
      </>
    );
  }
  return (
    <>
      {detalhe && <p className="mb-1 truncate text-xs text-muted-foreground">{detalhe}</p>}
      <p className={trecho ? "line-clamp-4" : "text-muted-foreground"}>{trecho || "Sem texto ainda."}</p>
    </>
  );
}

/** A prévia de uma página ao parar o mouse num link: título, tipo, o corpo e "Citado em N". */
export function PreviaDoLink({ titulo, previa, ancora }: Props) {
  const acima = ancora.bottom + ALTURA_ESPERADA > window.innerHeight && ancora.top > ALTURA_ESPERADA;
  const estilo: CSSProperties = {
    left: Math.max(8, Math.min(ancora.left, window.innerWidth - LARGURA - 8)),
    ...(acima ? { bottom: window.innerHeight - ancora.top + 6 } : { top: ancora.bottom + 6 }),
  };

  return createPortal(
    <div
      role="tooltip"
      style={estilo}
      className="pointer-events-none fixed z-50 w-80 max-w-[calc(100vw-1rem)] rounded-xl border border-white/12 bg-popover p-3.5 text-[13px] leading-normal text-foreground/85 shadow-card animate-in fade-in-0"
    >
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-semibold text-foreground">{previa?.title ?? titulo}</span>
        {previa && <span className="shrink-0 text-[11px] text-muted-foreground">{TIPO_LABEL[previa.kind]}</span>}
      </div>
      {previa === undefined && <p className="text-muted-foreground">Carregando…</p>}
      {previa === null && <p className="text-muted-foreground">Esta página ainda não existe. Clique para criar.</p>}
      {previa && (
        <>
          <Corpo previa={previa} />
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            Citado em <span className="tabular-nums">{previa.citadoEm}</span>
          </p>
        </>
      )}
    </div>,
    document.body,
  );
}
