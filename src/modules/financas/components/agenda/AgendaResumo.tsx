import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Mes, resumoDoMes } from "@/modules/financas/lib/agenda";

import { brl, diaMes, mesLongo, plural, quandoEm } from "./formato";

type AgendaResumoProps = { resumo: ReturnType<typeof resumoDoMes>; mes: Mes };

const Numero = ({ rotulo, valor, classeValor, children }: { rotulo: string; valor: ReactNode; classeValor?: string; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className={cn("mt-2 text-[22px] font-light tabular-nums text-foreground", classeValor)}>{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

const comFeito = (abertos: number, feito: number, texto: string) =>
  feito > 0 ? `${abertos} em aberto · ${brl(feito)} ${texto}` : `${abertos} em aberto`;

// Topo da Agenda: o mês visto (a pagar e a receber) e, de qualquer mês, os atrasados e os próximos 7 dias.
export const AgendaResumo = ({ resumo, mes }: AgendaResumoProps) => {
  const nome = mesLongo(mes.inicio);
  const { atrasados, proximos7 } = resumo;
  return (
    <section aria-label="Resumo do mês" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
      <Numero rotulo={`A pagar em ${nome}`} valor={brl(resumo.aPagar)}>
        {comFeito(resumo.aPagarQtd, resumo.jaPago, "já pago")}
      </Numero>
      <Numero rotulo={`A receber em ${nome}`} valor={brl(resumo.aReceber)}>
        {comFeito(resumo.aReceberQtd, resumo.jaRecebido, "já recebido")}
      </Numero>
      <Numero rotulo="Atrasados" valor={brl(atrasados.valor)} classeValor={atrasados.qtd > 0 ? "text-destructive" : undefined}>
        {atrasados.qtd === 0
          ? "nenhuma conta"
          : atrasados.qtd === 1
            ? `1 conta · ${quandoEm(-atrasados.diasMaisAntigo)}`
            : `${plural(atrasados.qtd, "conta", "contas")} · a mais antiga ${quandoEm(-atrasados.diasMaisAntigo)}`}
      </Numero>
      <Numero rotulo="Próximos 7 dias" valor={brl(proximos7.valor)}>
        {`${proximos7.qtd === 0 ? "nenhuma conta" : plural(proximos7.qtd, "conta", "contas")} até ${diaMes(proximos7.ate)}`}
      </Numero>
    </section>
  );
};
