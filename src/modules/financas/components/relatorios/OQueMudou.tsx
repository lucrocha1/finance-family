import { cn } from "@/lib/utils";
import type { Mudanca, Relatorio } from "@/modules/financas/lib/relatorios";

import { brl, variacaoTexto } from "./formato";

const Linha = ({ m, sobe }: { m: Mudanca; sobe: boolean }) => (
  <div className="flex items-center gap-3 border-t border-white/6 px-4 py-2.5 sm:px-5">
    <span className="min-w-0 flex-1 truncate text-[14px] text-foreground">{m.nome}</span>
    {/* No celular não cabe o antes e depois: fica o nome e a variação. */}
    <span className="hidden text-[12.5px] tabular-nums text-muted-foreground sm:inline">{`${brl(m.antes)} → ${brl(m.agora)}`}</span>
    <span className={cn("w-[60px] text-right text-[13px] tabular-nums", sobe ? "text-warning" : "text-success")}>
      {Number.isFinite(m.variacao) ? variacaoTexto(m.variacao) : "nova"}
    </span>
  </div>
);

const Grupo = ({ titulo, lista, sobe }: { titulo: string; lista: Mudanca[]; sobe: boolean }) =>
  lista.length === 0 ? null : (
    <>
      <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground sm:px-5">{titulo}</p>
      {lista.map((m) => (
        <Linha key={m.id} m={m} sobe={sobe} />
      ))}
    </>
  );

// O que mudou: as categorias que subiram e as que caíram nos últimos 3 meses fechados, contra a média dos anteriores.
export const OQueMudou = ({ mudou }: { mudou: Relatorio["mudou"] }) => {
  const nada = mudou.subiram.length === 0 && mudou.cairam.length === 0;
  return (
    <section aria-label="O que mudou" className="glass min-w-0 flex-[1_1_440px] overflow-hidden rounded-xl pb-1.5">
      <div className="px-4 pb-2 pt-4 sm:px-5">
        <h2 className="text-[15px] font-medium text-foreground">O que mudou</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {mudou.suficiente
            ? `os últimos 3 meses (${mudou.recentes[0]} a ${mudou.recentes[2]}) contra a média dos ${mudou.anteriores} anteriores, por mês`
            : "Ainda não há meses fechados suficientes para comparar."}
        </p>
      </div>
      {mudou.suficiente && nada && <p className="border-t border-white/6 px-4 py-3 text-[12.5px] text-muted-foreground sm:px-5">Nenhuma categoria mudou muito.</p>}
      <Grupo titulo="Subiram" lista={mudou.subiram} sobe />
      <Grupo titulo="Caíram" lista={mudou.cairam} sobe={false} />
    </section>
  );
};
