import { useId, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { frasesDaOrigem, lugarDaFrase, textoDasCitacoes, type DadosDaFrase } from "../lib/frases";
import { normalizarTitulo } from "../lib/links";
import type { Pagina } from "../lib/tipos";
import { FormularioDaFrase } from "./FormularioDaFrase";

type Props = {
  origem: Pagina;
  paginas: Pagina[];
  /** A lista de páginas não foi lida: as frases que faltam aqui podem existir. */
  erro: boolean;
  /** Quantas páginas citam cada título (normalizado). */
  citacoes: Map<string, number>;
  onGuardar(d: DadosDaFrase): Promise<boolean>;
  onAbrir(p: Pagina): void;
};

// As frases que vieram deste livro ou conteúdo, na ordem da página. Uma nota só tem frases se já foi
// conteúdo: elas continuam aqui, mas uma nota não ganha frases novas.
export function FrasesDaOrigem({ origem, paginas, erro, citacoes, onGuardar, onAbrir }: Props) {
  const idDoTitulo = useId();
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const frases = useMemo(() => frasesDaOrigem(paginas, origem.id), [paginas, origem.id]);
  const nota = origem.kind === "nota";
  if (nota && frases.length === 0) return null;

  const fechar = () => {
    setAberto(false);
    botao.current?.focus();
  };

  return (
    <section aria-labelledby={idDoTitulo} className="flex flex-col gap-2.5">
      <div className="flex min-h-9 items-center justify-between gap-2.5">
        <h3 id={idDoTitulo} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {nota ? "Frases deste conceito" : origem.kind === "livro" ? "Frases deste livro" : "Frases deste conteúdo"}
          {!erro && ` · ${frases.length}`}
        </h3>
        {!nota && (
          <Button ref={botao} type="button" variant="outline" size="sm" aria-expanded={aberto} onClick={() => setAberto(true)}>
            <Plus aria-hidden="true" />
            Frase
          </Button>
        )}
      </div>
      {!nota && aberto && <FormularioDaFrase origem={origem} fixa paginas={paginas} onGuardar={onGuardar} onFechar={fechar} />}
      {erro && <p className="text-xs text-muted-foreground">Não deu para carregar as frases.</p>}
      {frases.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {frases.map((f) => {
            const citam = citacoes.get(normalizarTitulo(f.title)) ?? 0;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => onAbrir(f)}
                  className="glass-inner flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="max-w-full whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">“{f.quote}”</span>
                  <span className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                    {f.place && <span className="tabular-nums">{lugarDaFrase(f.place, origem.kind)}</span>}
                    <span>{textoDasCitacoes(citam)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
