import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { ResumoInvestimento } from "@/modules/financas/lib/carteira";

import { brl, corDoSinal, diaMes, plural, sinalBrl, sinalPct } from "./formato";

type ResumoCarteiraProps = {
  resumo: ResumoInvestimento & { quantidade: number };
  /** Investimentos com mais de 35 dias sem ponto, ou sem nenhum. */
  desatualizados: number;
  /** Soma das regras de aporte recorrente ativas, por mês. */
  recorrenteMes: number;
  recorrentes: number;
  proximoAporte: string | null;
};

const Numero = ({ rotulo, valor, classeValor, children }: { rotulo: string; valor: ReactNode; classeValor?: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-2 text-[22px] font-light tabular-nums text-foreground", classeValor)}>{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

// Topo da lista de Investimentos: valor, investido (líquido), rendimento e o aporte recorrente.
export const ResumoCarteira = ({ resumo, desatualizados, recorrenteMes, recorrentes, proximoAporte }: ResumoCarteiraProps) => (
  <section aria-label="Resumo dos investimentos" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
    <Numero rotulo="Valor atual" valor={brl(resumo.valor)}>
      <span>{plural(resumo.quantidade, "investimento", "investimentos")}</span>
      {desatualizados > 0 && (
        <>
          {" · "}
          <span className="text-warning">{`${desatualizados} sem atualizar há mais de 35 dias`}</span>
        </>
      )}
    </Numero>
    <Numero rotulo="Investido" valor={brl(resumo.investido)}>
      o que saiu da conta, menos o que voltou
    </Numero>
    <Numero rotulo="Rendimento" valor={<span className={corDoSinal(resumo.rendimento)}>{sinalBrl(resumo.rendimento)}</span>}>
      {resumo.pct !== null && <span className={corDoSinal(resumo.pct)}>{sinalPct(resumo.pct)}</span>}
      {resumo.ganhoResgatado > 0.004 && <span>{`${resumo.pct !== null ? " · " : ""}${brl(resumo.ganhoResgatado)} de ganho já resgatado`}</span>}
    </Numero>
    {recorrenteMes > 0 && (
      <Numero
        rotulo="Aporte recorrente"
        valor={
          <>
            <span>{brl(recorrenteMes)}</span>
            <span className="text-[13px] text-muted-foreground"> /mês</span>
          </>
        }
      >
        {plural(recorrentes, "investimento", "investimentos")}
        {proximoAporte ? ` · próximo ${diaMes(proximoAporte)}` : ""}
      </Numero>
    )}
  </section>
);
