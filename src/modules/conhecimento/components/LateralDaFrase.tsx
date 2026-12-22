import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { useCitacoes } from "../hooks/useCitacoes";
import { lugarDaFrase, rotuloDoLugar } from "../lib/frases";
import { caminhoDaPagina } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { CHIP } from "./campos/estilos";

type Props = {
  frase: Pagina;
  origem: Pagina | null;
  assunto: string | null;
  /** Em quantas páginas ela é citada, como no cartão: vale até os trechos chegarem, ou se eles falharem. */
  citam: number;
};

const PAINEL = "glass flex flex-col rounded-xl";
const ROTULO = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";
const FOCO = "rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-baseline gap-2.5 py-1 text-[13px]">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 break-words text-foreground/90">{children ?? <span className="text-faint">—</span>}</dd>
    </div>
  );
}

// A frase escolhida em Frases, só para ler: ela inteira uma vez, de onde veio e quem a cita. Editar é na página
// dela. Quem usa a monta de novo a cada frase (`key`): os trechos de uma não aparecem na outra.
export function LateralDaFrase({ frase, origem, assunto, citam }: Props) {
  const painel = useRef<HTMLElement>(null);
  const { citadoEm, loading, erro } = useCitacoes({ id: frase.id, title: frase.title }, { mencoes: false });

  // Numa janela estreita a lateral fica embaixo dos cartões: escolher leva até ela.
  useEffect(() => {
    painel.current?.scrollIntoView({ block: "nearest" });
  }, []);

  const total = loading || erro ? citam : citadoEm.length;
  return (
    <>
      <section ref={painel} aria-label="Frase" className={cn(PAINEL, "gap-3 p-4.5")}>
        <div className="flex items-center justify-between gap-2">
          <h2 className={ROTULO}>Frase</h2>
          <Link to={caminhoDaPagina(frase)} className={cn(FOCO, "text-xs text-muted-foreground transition-colors hover:text-foreground")}>
            Abrir página
          </Link>
        </div>
        <p className="whitespace-pre-wrap break-words text-lg leading-normal text-foreground">“{frase.quote}”</p>
        <dl className="flex flex-col">
          <Campo rotulo="De onde veio">
            {origem ? (
              <Link to={caminhoDaPagina(origem)} className={cn(FOCO, "text-data underline-offset-2 hover:underline")}>
                {origem.title}
              </Link>
            ) : (
              <span className="text-faint">Sem origem</span>
            )}
          </Campo>
          <Campo rotulo={rotuloDoLugar(origem)}>
            {frase.place && <span className="tabular-nums">{lugarDaFrase(frase.place, origem?.kind ?? null)}</span>}
          </Campo>
          <Campo rotulo="Quem disse">{frase.author ?? origem?.author}</Campo>
          <Campo rotulo="Assunto">{assunto && <span className={CHIP}>{assunto}</span>}</Campo>
        </dl>
      </section>

      <section aria-label={`Citada em · ${total}`} className={cn(PAINEL, "gap-2 p-4")}>
        <h2 className={ROTULO}>Citada em · {total}</h2>
        {loading || citadoEm.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {loading ? "Carregando…" : erro ? "Não deu para carregar quem cita." : "Ainda não citada em nenhuma página."}
          </p>
        ) : (
          citadoEm.map((c) => (
            <Link
              key={c.id}
              to={caminhoDaPagina(c)}
              className="glass-inner flex flex-col gap-1 rounded-lg p-3 transition-colors hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="break-words text-[13px] font-medium text-foreground">{c.title}</span>
              {c.trecho && <span className="line-clamp-4 break-words text-xs leading-relaxed text-muted-foreground">{c.trecho}</span>}
            </Link>
          ))
        )}
      </section>
    </>
  );
}
