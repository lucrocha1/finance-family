import { BookOpen, Lightbulb, UserRound } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { textoDasCitacoes } from "../lib/frases";
import { caminhoDaPagina } from "../lib/nomes";
import type { Pagina } from "../lib/tipos";
import { LinhaDaOrigem } from "./LinhaDaOrigem";

type Props = {
  frase: Pagina;
  origem: Pagina | null;
  /** Em quantas páginas ela é citada. */
  citam: number;
  escolhida: boolean;
  /** Mostra a frase na lateral. Sem ela (no celular), o cartão é um link para a página. */
  onEscolher?: () => void;
};

const CARTAO =
  "glass-inner flex size-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function CartaoDeFrase({ frase, origem, citam, escolhida, onEscolher }: Props) {
  const Icone = !origem ? UserRound : origem.kind === "livro" ? BookOpen : Lightbulb;
  const dentro = (
    <>
      <span className="max-w-full whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">“{frase.quote}”</span>
      <span className="mt-auto flex w-full items-start gap-2 text-xs text-muted-foreground">
        <Icone aria-hidden="true" strokeWidth={1.8} className="mt-px size-3.5 shrink-0" />
        <LinhaDaOrigem frase={frase} origem={origem} className="min-w-0 flex-1" />
        <span className="shrink-0">{textoDasCitacoes(citam)}</span>
      </span>
    </>
  );
  if (!onEscolher) {
    return (
      <Link to={caminhoDaPagina(frase)} className={CARTAO}>
        {dentro}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={escolhida} onClick={onEscolher} className={cn(CARTAO, escolhida && "border-white/30 bg-white/6 hover:border-white/30")}>
      {dentro}
    </button>
  );
}
