import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { MesRel, Relatorio } from "@/modules/financas/lib/relatorios";

import { brl } from "./formato";

const Numero = ({ rotulo, valor, classeValor, children }: { rotulo: string; valor: ReactNode; classeValor?: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-2 text-[22px] font-light tabular-nums text-foreground", classeValor)}>{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

const comoFoi = (m: MesRel) => `${m.sobrou >= 0 ? "sobrou" : "faltou"} ${brl(Math.abs(m.sobrou))}`;

const textoDoGuardou = (g: number | null) => {
  if (g === null) return "nada entrou no período";
  return g >= 0 ? `você guardou ${g}% do que entrou` : `saiu ${-g}% a mais do que entrou`;
};

// Topo dos Relatórios: o que entrou, saiu e sobrou no período, e o melhor e o pior mês.
export const RelatoriosResumo = ({ resumo }: { resumo: Relatorio["resumo"] }) => (
  <section aria-label="Resumo do período" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
    <Numero rotulo="Entrou" valor={brl(resumo.entrou)}>{`${brl(resumo.mediaEntrou)} por mês`}</Numero>
    <Numero rotulo="Saiu" valor={brl(resumo.saiu)}>{`${brl(resumo.mediaSaiu)} por mês`}</Numero>
    <Numero rotulo="Sobrou" valor={brl(resumo.sobrou)} classeValor={resumo.sobrou >= 0 ? "text-success" : "text-destructive"}>
      {textoDoGuardou(resumo.guardou)}
    </Numero>
    <Numero rotulo="Melhor e pior mês" valor={resumo.melhor && resumo.pior ? `${resumo.melhor.rotulo} · ${resumo.pior.rotulo}` : "—"}>
      {resumo.melhor && resumo.pior ? `${comoFoi(resumo.melhor)} · ${comoFoi(resumo.pior)}` : "precisa de 2 meses fechados"}
    </Numero>
  </section>
);
