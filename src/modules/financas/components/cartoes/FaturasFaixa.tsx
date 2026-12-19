import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";
import { nomeFatura, type Fatura } from "@/modules/financas/lib/faturas";

import { brl } from "./cartao";
import { SituacaoChip } from "./SituacaoChip";

type FaturasFaixaProps = {
  faturas: Fatura[];
  /** O fechamento (ISO) da fatura escolhida. */
  escolhida: string;
  onEscolher: (fechamento: string) => void;
};

// As faturas lado a lado, em ordem de fechamento (no lugar das setas e do histórico de antes). Rola de lado
// quando não cabe; a escolhida fica à vista ao abrir.
export const FaturasFaixa = ({ faturas, escolhida, onEscolher }: FaturasFaixaProps) => {
  const escolhidaRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    escolhidaRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [escolhida]);

  return (
    <section aria-label="Faturas" className="glass rounded-xl p-2.5">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {faturas.map((fatura) => {
          const ativa = fatura.fechamento === escolhida;
          return (
            <button
              key={fatura.fechamento}
              ref={ativa ? escolhidaRef : undefined}
              type="button"
              aria-pressed={ativa}
              onClick={() => onEscolher(fatura.fechamento)}
              className={cn(
                "flex w-[136px] shrink-0 flex-col gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors",
                ativa ? "border-white/22 bg-white/10" : "border-transparent bg-white/3 hover:bg-white/6",
              )}
            >
              <span className={cn("text-[12.5px]", ativa ? "text-foreground" : "text-muted-foreground")}>{nomeFatura(fatura)}</span>
              <span className="text-[13.5px] tabular-nums text-foreground">{brl(fatura.total)}</span>
              <SituacaoChip situacao={fatura.situacao} />
            </button>
          );
        })}
      </div>
    </section>
  );
};
