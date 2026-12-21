import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Mes } from "@/modules/financas/lib/agenda";
import type { Resumo } from "@/modules/financas/lib/orcamento";

import { brl, diaMes, mesLongo, plural } from "./formato";

type OrcamentoResumoProps = { resumo: Resumo; mes: Mes; quando: "passado" | "atual" | "futuro" };

const Numero = ({ rotulo, valor, classeValor, children }: { rotulo: string; valor: ReactNode; classeValor?: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-2 text-[22px] font-light tabular-nums text-foreground", classeValor)}>{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

const textoDaSobra = (r: Resumo, quando: OrcamentoResumoProps["quando"]) => {
  if (r.sobra < 0) return `passou ${brl(-r.sobra)} do orçado`;
  if (quando === "passado") return "sobrou no mês";
  if (r.porDia === null) return "nada sobrando";
  return quando === "atual" ? `dá ${brl(r.porDia)} por dia até ${diaMes(r.fim)}` : `dá ${brl(r.porDia)} por dia no mês`;
};

// Topo do Orçamento: o orçado do mês, o que já saiu, o que ainda vai sair e o que sobra (por dia, no mês atual).
export const OrcamentoResumo = ({ resumo, mes, quando }: OrcamentoResumoProps) => {
  const limites = plural(resumo.nLimites, "limite", "limites");
  const grupos = resumo.nGrupos > 0 ? ` e ${plural(resumo.nGrupos, "grupo", "grupos")}` : "";
  const estouradas = resumo.estouradas > 0 ? ` · ${plural(resumo.estouradas, "categoria estourou", "categorias estouraram")}` : "";
  return (
    <section aria-label="Resumo do mês" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
      <Numero rotulo={`Orçado em ${mesLongo(mes.inicio)}`} valor={brl(resumo.orcado)}>
        {`${limites}${grupos}`}
      </Numero>
      <Numero rotulo="Já gasto" valor={brl(resumo.gasto)}>
        {`${Math.round(resumo.pctGasto)}% do orçado${estouradas}`}
      </Numero>
      <Numero rotulo="Ainda previsto" valor={brl(resumo.previsto)}>
        {resumo.previstos > 0 ? `${plural(resumo.previstos, "conta", "contas")} até ${diaMes(resumo.fim)}` : "nada previsto"}
      </Numero>
      <Numero rotulo="Sobra" valor={brl(resumo.sobra)} classeValor={resumo.sobra < 0 ? "text-destructive" : "text-data"}>
        {textoDaSobra(resumo, quando)}
      </Numero>
    </section>
  );
};
