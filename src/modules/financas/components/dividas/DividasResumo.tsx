import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { resumoDividas } from "@/modules/financas/lib/dividas";

import { brl, corDoSinal, diaMes, plural, quandoEm, sinalBrl } from "./formato";

type DividasResumoProps = { resumo: ReturnType<typeof resumoDividas> };

const Numero = ({ rotulo, valor, classeValor, children }: { rotulo: string; valor: ReactNode; classeValor?: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-2 text-[22px] font-light tabular-nums text-foreground", classeValor)}>{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

// Topo da lista de Dívidas: o que eu devo, o que me devem, o saldo e o próximo vencimento.
export const DividasResumo = ({ resumo }: DividasResumoProps) => (
  <section aria-label="Resumo das dívidas" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
    <Numero rotulo="Eu devo" valor={brl(resumo.euDevo)}>
      {plural(resumo.euDevoQtd, "dívida", "dívidas")}
      {resumo.atrasadas > 0 && (
        <>
          {" · "}
          <span className="text-destructive">{plural(resumo.atrasadas, "atrasada", "atrasadas")}</span>
        </>
      )}
    </Numero>
    <Numero rotulo="Me devem" valor={brl(resumo.meDevem)}>
      {resumo.pessoas > 0 ? plural(resumo.pessoas, "pessoa", "pessoas") : "ninguém"}
    </Numero>
    <Numero rotulo="Saldo" valor={sinalBrl(resumo.saldo)} classeValor={corDoSinal(resumo.saldo)}>
      o que te devem menos o que você deve
    </Numero>
    <Numero rotulo="Próximo vencimento" valor={resumo.proximo ? brl(resumo.proximo.valor) : "Nenhum"}>
      {resumo.proximo
        ? `${resumo.proximo.divida.name} · ${diaMes(resumo.proximo.vence)} (${quandoEm(resumo.proximo.dias)})`
        : "nada a vencer"}
    </Numero>
  </section>
);
