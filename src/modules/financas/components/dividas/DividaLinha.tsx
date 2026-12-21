import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { diasEntre, pctPago, proximaParcela, restante, totalDivida, type Divida } from "@/modules/financas/lib/dividas";

import { brl, iconeDivida, meDeve, PRIORIDADES, prioridadeEmDestaque, subtitulo, textoVencimento, verbo } from "./formato";

type DividaLinhaProps = {
  divida: Divida;
  hojeIso: string;
  onPagar: (d: Divida) => void;
};

/** Selo de prioridade, só para Alta e Urgente. */
export const SeloPrioridade = ({ divida }: { divida: Divida }) =>
  prioridadeEmDestaque(divida) ? (
    <span className="inline-flex items-center rounded-full bg-warning/15 px-2 py-0.5 text-[11.5px] font-medium text-warning">{PRIORIDADES[divida.priority]}</span>
  ) : null;

/** Barra de quanto já foi pago (ou recebido). */
export const BarraPago = ({ pct }: { pct: number }) => (
  <span className="block h-1.5 overflow-hidden rounded-full bg-white/7">
    <span className="block h-full rounded-full bg-data" style={{ width: `${Math.round(pct)}%` }} />
  </span>
);

// Uma linha da lista: a dívida, quanto já foi pago, o restante, a próxima parcela e o Pagar (ou Receber).
export const DividaLinha = ({ divida, hojeIso, onPagar }: DividaLinhaProps) => {
  const Icone = iconeDivida(divida);
  const href = `/debts/${divida.id}`;
  const pct = pctPago(divida);
  const prox = proximaParcela(divida);
  const ativa = divida.status === "active";

  const proxima = () => {
    if (divida.status === "paid_off") return <span className="text-[12.5px] text-muted-foreground">quitada</span>;
    if (divida.status === "renegotiated") return <span className="text-[12.5px] text-muted-foreground">renegociada</span>;
    if (!prox) return null;
    const venc = prox.vence ? textoVencimento(prox.vence, diasEntre(hojeIso, prox.vence)) : null;
    return (
      <>
        <span className="text-[13px] tabular-nums">
          {prox.numero !== null ? `parcela ${prox.numero}/${divida.total_installments} · ${brl(prox.valor)}` : brl(prox.valor)}
        </span>
        <span className={cn("text-xs", venc?.atrasado ? "text-destructive" : "text-muted-foreground")}>{venc ? venc.texto : "sem vencimento"}</span>
      </>
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-white/6 px-4 py-3.5 text-foreground transition-colors hover:bg-white/3 sm:px-5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/6 text-foreground">
        <Icone className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <Link to={href} tabIndex={-1} className="flex min-w-0 flex-[1_1_230px] flex-col gap-0.5 text-foreground">
        <span className="truncate text-[14.5px] font-medium">{divida.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
          <span>{subtitulo(divida)}</span>
          <SeloPrioridade divida={divida} />
        </span>
      </Link>
      <span className="flex min-w-0 flex-[1_1_180px] flex-col gap-1.5">
        <BarraPago pct={pct} />
        <span className="text-xs text-muted-foreground">
          {`${Math.round(pct)}% ${meDeve(divida) ? "recebido" : "pago"} · ${brl(divida.amount_paid)} de ${brl(totalDivida(divida))}`}
        </span>
      </span>
      <span className="flex flex-[0_1_140px] flex-col items-end gap-0.5">
        <span className="text-[15.5px] tabular-nums">{brl(restante(divida))}</span>
        <span className="text-xs text-muted-foreground">restante</span>
      </span>
      <span className="flex flex-[0_1_190px] flex-col items-end gap-0.5 text-right">{proxima()}</span>
      <span className="flex w-[84px] justify-end">
        {ativa && prox && (
          <Button type="button" variant="outline" size="sm" className="h-[34px] rounded-full px-3.5" onClick={() => onPagar(divida)}>
            {verbo(divida)}
          </Button>
        )}
      </span>
      <Link to={href} aria-label={`Abrir ${divida.name}`} className="grid h-[34px] w-7 place-items-center text-faint hover:text-foreground">
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
};
