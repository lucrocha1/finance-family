import { Input } from "@/components/ui/input";
import { lerTaxa, taxaMensal } from "@/modules/financas/lib/ferramentas";
import type { RendimentoCarteira } from "@/modules/financas/lib/ferramentasCarteira";

import { numeroTaxa, pct, taxaArredondada } from "./formato";

type FaixaTaxaProps = { texto: string; onTexto: (texto: string) => void; sugestao: RendimentoCarteira | null };

// A taxa que vale para as três contas ("Seu dinheiro rende X% ao ano"), com a sugestão do que a carteira rendeu.
export const FaixaTaxa = ({ texto, onTexto, sugestao }: FaixaTaxaProps) => {
  const taxa = lerTaxa(texto);
  const sugerida = sugestao ? taxaArredondada(sugestao.taxaAno) : null;
  const podeUsar = sugerida !== null && sugerida >= 0 && sugerida <= 100 && taxa !== sugerida;

  return (
    <section aria-label="Quanto o seu dinheiro rende" className="glass flex flex-wrap items-center gap-x-4.5 gap-y-2.5 rounded-xl px-4.5 py-3">
      <label htmlFor="ferramentas-taxa" className="text-[13.5px] text-foreground">
        Seu dinheiro rende
      </label>
      <span className="flex items-center gap-2">
        <Input
          id="ferramentas-taxa"
          inputMode="decimal"
          value={texto}
          onChange={(e) => onTexto(e.target.value)}
          aria-invalid={taxa === null}
          className="h-[34px] w-[72px] rounded-lg border-white/9 bg-white/4 text-right text-[13.5px] tabular-nums text-foreground"
        />
        <span className="text-[13px] text-muted-foreground">%</span>
      </span>
      <span className="text-[13.5px] text-muted-foreground">
        ao ano
        {taxa !== null && (
          <>
            {" "}
            <span className="tabular-nums text-[12.5px]">≈ {pct(taxaMensal(taxa), 2)}</span> ao mês
          </>
        )}
        , já sem imposto
      </span>
      {sugestao && sugerida !== null && (
        <>
          <span className="hidden flex-1 sm:block" />
          <span className="text-[12.5px] text-muted-foreground">
            {"Sua carteira rendeu "}
            {sugestao.doze ? "" : "o equivalente a "}
            <span className="tabular-nums text-data">{pct(sugestao.taxaAno)}</span>
            {sugestao.doze ? " nos últimos 12 meses" : ` ao ano nos últimos ${sugestao.meses} meses`}
          </span>
          {podeUsar && (
            <button
              type="button"
              onClick={() => onTexto(numeroTaxa(sugerida))}
              className="h-[30px] rounded-full border border-white/14 px-3.5 text-[12.5px] text-foreground transition-colors hover:bg-white/6"
            >
              {`Usar ${pct(sugerida / 100)}`}
            </button>
          )}
        </>
      )}
    </section>
  );
};
