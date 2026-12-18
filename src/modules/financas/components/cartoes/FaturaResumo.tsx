import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { diasEntre, nomeFatura, type Fatura } from "@/modules/financas/lib/faturas";

import { brl, diaMes, plural, quandoEm } from "./cartao";
import { SituacaoChip } from "./SituacaoChip";

type FaturaResumoProps = {
  fatura: Fatura;
  hojeIso: string;
  /** Data do lançamento de pagamento da fatura paga; null se foi marcada como paga fora do app. */
  pagoEm: string | null;
  ocupado: boolean;
  /** As compras não foram lidas inteiras: pagar ou desfazer agiria sobre parte da fatura. */
  dadosIncompletos?: boolean;
  onPagar: () => void;
  onDesfazer: () => void;
};

const Numero = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_150px] border-white/7 py-1 sm:border-l sm:px-5 sm:first:border-l-0 sm:first:pl-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <div className="mt-1.5">{children}</div>
  </div>
);

// O topo da fatura escolhida: o nome pelo dia do fechamento, a situação, total, vencimento e compras, e o
// botão de pagar (só fatura já fechada com pendência) ou de desfazer (fatura paga).
export const FaturaResumo = ({ fatura, hojeIso, pagoEm, ocupado, dadosIncompletos = false, onPagar, onDesfazer }: FaturaResumoProps) => {
  const dias = diasEntre(hojeIso, fatura.vencimento);
  const podePagar = !dadosIncompletos && (fatura.situacao === "a_pagar" || fatura.situacao === "vencida");
  const paga = fatura.situacao === "paga";
  const podeDesfazer = paga && !dadosIncompletos;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[17px] font-semibold text-foreground">{`Fatura · ${nomeFatura(fatura).toLowerCase()}`}</h3>
          <SituacaoChip situacao={fatura.situacao} />
        </div>
        {podePagar && (
          <Button type="button" className="h-10 rounded-full px-5" onClick={onPagar}>
            Pagar fatura
          </Button>
        )}
        {podeDesfazer && (
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={onDesfazer}
            className="h-10 rounded-full border-destructive/40 px-5 text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Desfazer pagamento
          </Button>
        )}
      </div>

      {dadosIncompletos && <p className="text-[12.5px] text-destructive">Não deu para ler todas as compras. Recarregue a página para pagar.</p>}

      <div className="flex flex-wrap gap-y-3">
        <Numero rotulo="Total">
          <p className="text-[22px] font-light tabular-nums text-foreground">{brl(fatura.total)}</p>
        </Numero>
        <Numero rotulo="Vence">
          <p className="text-lg text-foreground">
            <span>{diaMes(fatura.vencimento)}</span>{" "}
            {!paga && (
              <span className={cn("text-[13px]", fatura.situacao === "vencida" ? "text-destructive" : fatura.situacao === "a_pagar" ? "text-warning" : "text-muted-foreground")}>
                {quandoEm(dias)}
              </span>
            )}
          </p>
          {paga && <p className="text-[12.5px] text-success">{pagoEm ? `Paga em ${diaMes(pagoEm)}` : "Marcada como paga"}</p>}
        </Numero>
        <Numero rotulo="Compras">
          <p className="text-lg text-foreground">
            <span>{plural(fatura.compras, "compra", "compras")}</span>{" "}
            <span className="text-[13px] text-muted-foreground">{`de ${diaMes(fatura.inicio)} a ${diaMes(fatura.fim)}`}</span>
          </p>
        </Numero>
      </div>
    </div>
  );
};
