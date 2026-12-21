import { cn } from "@/lib/utils";
import type { Relatorio } from "@/modules/financas/lib/relatorios";

import { brl } from "./formato";

const Linha = ({ nome, valor, parte, largura, outras }: { nome: string; valor: number; parte: number; largura: number; outras?: boolean }) => (
  // No celular, nome e valor numa linha e a barra embaixo; do tablet para cima, tudo numa linha (a barra no meio).
  <div
    data-categoria
    className="flex flex-col gap-1.5 px-4 py-2 sm:grid sm:grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto_44px] sm:items-center sm:gap-3 sm:px-5"
  >
    <div className="flex items-baseline gap-3 sm:contents">
      <span className={cn("min-w-0 flex-1 truncate text-[13.5px] sm:order-1", outras ? "text-muted-foreground" : "text-foreground")}>{nome}</span>
      <span className="text-right text-[12.5px] tabular-nums text-foreground sm:order-3">{brl(valor)}</span>
      <span className="w-9 text-right text-xs tabular-nums text-muted-foreground sm:order-4 sm:w-auto">{`${Math.round(parte * 100)}%`}</span>
    </div>
    <span className="h-2 rounded-full bg-white/6 sm:order-2" aria-hidden="true">
      <span className={cn("block h-2 rounded-full", outras ? "bg-white/25" : "bg-data")} style={{ width: `${Math.max(2, largura * 100)}%` }} />
    </span>
  </div>
);

// Para onde foi o dinheiro: o que saiu no período por categoria, as 7 maiores e "Outras".
export const ParaOndeFoi = ({ paraOnde }: { paraOnde: Relatorio["paraOnde"] }) => {
  const maior = Math.max(1, ...paraOnde.itens.map((i) => i.valor), paraOnde.outras?.valor ?? 0);
  return (
    <section aria-label="Para onde foi o dinheiro" className="glass min-w-0 flex-[1_1_440px] overflow-hidden rounded-xl pb-2.5">
      <div className="px-4 pb-2 pt-4 sm:px-5">
        <h2 className="text-[15px] font-medium text-foreground">Para onde foi o dinheiro</h2>
        <p className="mt-1 text-xs text-muted-foreground">o que saiu no período, por categoria</p>
      </div>
      {paraOnde.itens.map((i) => (
        <Linha key={i.id} nome={i.nome} valor={i.valor} parte={i.parte} largura={i.valor / maior} />
      ))}
      {paraOnde.outras && (
        <Linha nome={`Outras ${paraOnde.outras.quantidade}`} valor={paraOnde.outras.valor} parte={paraOnde.outras.parte} largura={paraOnde.outras.valor / maior} outras />
      )}
    </section>
  );
};
