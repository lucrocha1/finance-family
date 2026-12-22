import { useRef, type ReactNode } from "react";

import { caberNaFrase } from "../lib/frases";
import { MAX_FRASE } from "../lib/limites";
import { AvisoDoLimite } from "./campos/AvisoDoLimite";
import { useAlturaDoTexto } from "./campos/useAlturaDoTexto";

type Props = {
  /** O texto da frase como está no campo. */
  frase: string;
  onMudar(texto: string): void;
  onSair(): void;
  campos: ReactNode;
};

const ASPAS = "select-none text-4xl leading-none text-faint";

// O topo da página da frase: ela em destaque, editável no lugar, e os campos embaixo. As aspas são da tela, não
// do texto. Quem grava e quem devolve a última frase quando o campo fica vazio é o usePagina.
export function CabecalhoDaFrase({ frase, onMudar, onSair, campos }: Props) {
  const campo = useRef<HTMLTextAreaElement>(null);
  useAlturaDoTexto(campo, frase);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="flex gap-2">
          <span aria-hidden="true" className={ASPAS}>
            “
          </span>
          <textarea
            ref={campo}
            aria-label="Frase"
            rows={1}
            maxLength={MAX_FRASE}
            placeholder="Escreva a frase"
            value={frase}
            onChange={(e) => onMudar(caberNaFrase(e.target.value))}
            onBlur={onSair}
            className="block min-w-0 flex-1 resize-none overflow-hidden rounded-md bg-transparent p-0 text-xl font-light leading-snug tracking-tight text-foreground outline-none placeholder:text-faint sm:text-[25px]"
          />
          <span aria-hidden="true" className={`${ASPAS} translate-y-3 self-end`}>
            ”
          </span>
        </div>
        <AvisoDoLimite texto={frase} />
      </div>
      {campos}
    </div>
  );
}
