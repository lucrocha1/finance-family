import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import type { CardSpentResult } from "@/modules/financas/lib/cardSpent";
import { diasEntre, nomeFatura, type Fatura } from "@/modules/financas/lib/faturas";

import { brl, diaMes, plural, quandoEm, type CartaoBase } from "./cartao";
import { LimiteBarra } from "./LimiteBarra";
import { MiniCartao } from "./MiniCartao";
import { SituacaoChip } from "./SituacaoChip";

type CartaoLinhaProps = {
  cartao: CartaoBase;
  limite: CardSpentResult;
  /** null quando o cartão não tem dia de fechamento ou vencimento. */
  aberta: Fatura | null;
  /** A fatura fechada mais recente que tem compra; null sem nenhuma. */
  fechada: Fatura | null;
  /** As outras fechadas não pagas, mais antigas que `fechada`. */
  maisVencidas: { quantidade: number; valor: number };
  /** Data do lançamento "Pagamento Fatura" da `fechada` paga; null se foi marcada como paga fora do app. */
  pagoEm: string | null;
  hojeIso: string;
  /** As compras não foram lidas inteiras: sem o botão de pagar (pagaria parte da fatura). */
  dadosIncompletos?: boolean;
  onPagar: (fatura: Fatura) => void;
  onEditar: () => void;
};

const Bloco = ({ children }: { children: ReactNode }) => (
  <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5 border-white/7 py-1 sm:border-l sm:px-5">{children}</div>
);
const Rotulo = ({ children }: { children: ReactNode }) => (
  <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{children}</span>
);

const FechadaBloco = ({ fatura, pagoEm, hojeIso, podePagar, onPagar }: { fatura: Fatura; pagoEm: string | null; hojeIso: string; podePagar: boolean; onPagar: () => void }) => {
  const dias = diasEntre(hojeIso, fatura.vencimento);
  if (fatura.situacao === "paga") {
    return (
      <Bloco>
        <div className="flex items-center gap-2">
          <Rotulo>Última fatura</Rotulo>
          <SituacaoChip situacao="paga" />
        </div>
        <p className="text-xl font-light tabular-nums text-muted-foreground">{brl(fatura.total)}</p>
        <p className="text-[12.5px] text-muted-foreground">
          {pagoEm ? `${nomeFatura(fatura)} · paga em ${diaMes(pagoEm)}` : `${nomeFatura(fatura)} · marcada como paga`}
        </p>
      </Bloco>
    );
  }
  const vencida = fatura.situacao === "vencida";
  return (
    <Bloco>
      <div className="flex items-center gap-2">
        <Rotulo>Fatura fechada</Rotulo>
        <SituacaoChip situacao={fatura.situacao} />
      </div>
      <p className="text-xl font-light tabular-nums text-foreground">{brl(fatura.pendente)}</p>
      {vencida ? (
        <p className="text-[12.5px] text-muted-foreground">
          {`${nomeFatura(fatura)} · `}
          <span className="text-destructive">{`venceu ${diaMes(fatura.vencimento)} (${quandoEm(dias)})`}</span>
        </p>
      ) : (
        <p className="text-[12.5px] text-muted-foreground">
          {`${nomeFatura(fatura)} · vence ${diaMes(fatura.vencimento)} `}
          <span className="text-warning">{`(${quandoEm(dias)})`}</span>
        </p>
      )}
      {podePagar && (
        <div className="mt-1">
          <Button type="button" size="sm" className="h-9 rounded-full px-4" onClick={onPagar}>
            Pagar fatura
          </Button>
        </div>
      )}
    </Bloco>
  );
};

// Uma linha da lista de Cartões: o cartão, a fatura fechada, a aberta e o limite.
export const CartaoLinha = ({ cartao, limite, aberta, fechada, maisVencidas, pagoEm, hojeIso, dadosIncompletos = false, onPagar, onEditar }: CartaoLinhaProps) => (
  <section aria-label={cartao.name} className="glass flex flex-wrap items-stretch gap-y-4 rounded-xl p-4 sm:p-5">
    <MiniCartao cartao={cartao} className="sm:mr-1" />

    {fechada && (
      <div className="flex min-w-0 flex-[1_1_200px] flex-col">
        <FechadaBloco fatura={fechada} pagoEm={pagoEm} hojeIso={hojeIso} podePagar={!dadosIncompletos} onPagar={() => onPagar(fechada)} />
        {maisVencidas.quantidade > 0 && (
          <Link to={`/cards/${cartao.id}`} className="mt-1 text-xs font-medium text-destructive hover:underline sm:px-5">
            {`e mais ${plural(maisVencidas.quantidade, "fatura vencida", "faturas vencidas")} (${brl(maisVencidas.valor)}) →`}
          </Link>
        )}
      </div>
    )}

    <Bloco>
      <Rotulo>Fatura aberta</Rotulo>
      {aberta ? (
        <>
          <p className="text-xl font-light tabular-nums text-foreground">{brl(aberta.total)}</p>
          <p className="text-[12.5px] text-muted-foreground">
            {`${nomeFatura(aberta)} (${quandoEm(diasEntre(hojeIso, aberta.fechamento))}) · vence ${diaMes(aberta.vencimento)}`}
          </p>
          <p className="text-[12.5px] text-muted-foreground">{plural(aberta.compras, "compra", "compras")}</p>
        </>
      ) : (
        <p className="text-[12.5px] text-muted-foreground">Defina o dia de fechamento e de vencimento.</p>
      )}
    </Bloco>

    <Bloco>
      <Rotulo>Limite</Rotulo>
      <LimiteBarra resultado={limite} className="mt-1" />
    </Bloco>

    <div className="flex flex-[0_0_auto] flex-col items-end justify-between gap-2 sm:pl-3">
      <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full text-muted-foreground" aria-label={`Editar ${cartao.name}`} onClick={onEditar}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Link to={`/cards/${cartao.id}`} className="whitespace-nowrap text-[12.5px] font-medium text-muted-foreground hover:text-foreground">
        Ver faturas →
      </Link>
    </div>
  </section>
);
