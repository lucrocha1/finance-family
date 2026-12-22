import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { lerTaxa, taxaMensal } from "@/modules/financas/lib/ferramentas";
import type { RendimentoCarteira } from "@/modules/financas/lib/ferramentasCarteira";

import { numeroTaxa, pct, taxaArredondada } from "./formato";

type FaixaTaxaProps = { texto: string; onTexto: (texto: string) => void; sugestao: RendimentoCarteira | null };

// A taxa que vale para as três contas ("Seu dinheiro rende X% ao ano"), com a sugestão do que a carteira rendeu.
// No celular, duas linhas curtas, como no mockup.
export const FaixaTaxa = ({ texto, onTexto, sugestao }: FaixaTaxaProps) => {
  const celular = useIsMobile();
  const taxa = lerTaxa(texto);
  const sugerida = sugestao ? taxaArredondada(sugestao.taxaAno) : null;
  const podeUsar = sugerida !== null && sugerida >= 0 && sugerida <= 100 && taxa !== sugerida;

  const daCarteira = sugestao && (
    <span className="text-[12.5px] text-muted-foreground">
      {celular ? "Sua carteira: " : sugestao.doze ? "Sua carteira rendeu " : "Sua carteira rendeu o equivalente a "}
      <span className="tabular-nums text-data">{pct(sugestao.taxaAno)}</span>
      {celular
        ? `${sugestao.doze ? "" : " ao ano"} em ${sugestao.doze ? 12 : sugestao.meses} meses`
        : sugestao.doze
          ? " nos últimos 12 meses"
          : ` ao ano nos últimos ${sugestao.meses} meses`}
    </span>
  );
  const usar = podeUsar && (
    <button
      type="button"
      onClick={() => onTexto(numeroTaxa(sugerida))}
      aria-label={`Usar ${pct(sugerida / 100)}`}
      className="h-[30px] rounded-full border border-white/14 px-3.5 text-[12.5px] text-foreground transition-colors hover:bg-white/6"
    >
      {celular ? "Usar" : `Usar ${pct(sugerida / 100)}`}
    </button>
  );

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
        {celular && <span className="text-[13.5px] text-muted-foreground">ao ano</span>}
      </span>
      {!celular && (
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
      )}
      {daCarteira &&
        (celular ? (
          <div className="flex w-full items-center justify-between gap-2">
            {daCarteira}
            {usar}
          </div>
        ) : (
          <>
            <span className="flex-1" />
            {daCarteira}
            {usar}
          </>
        ))}
    </section>
  );
};
