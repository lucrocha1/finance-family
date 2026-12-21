import { useState } from "react";

import type { Gasto } from "@/modules/financas/lib/relatorios";

import { brl, diaMes } from "./formato";

const NA_TELA = 5;

// Os maiores gastos do período, fora as contas que se repetem (a compra parcelada é uma linha só).
export const MaioresGastos = ({ maiores }: { maiores: Gasto[] }) => {
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? maiores : maiores.slice(0, NA_TELA);
  return (
    <section aria-label="Maiores gastos" className="glass overflow-hidden rounded-xl pb-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pb-2 pt-4 sm:px-5">
        <h2 className="text-[15px] font-medium text-foreground">Maiores gastos do período</h2>
        <span className="text-xs text-muted-foreground">fora as contas que se repetem todo mês</span>
      </div>
      {maiores.length === 0 ? (
        <p className="border-t border-white/6 px-4 py-3 text-[12.5px] text-muted-foreground sm:px-5">Nenhum gasto fora das contas que se repetem.</p>
      ) : (
        visiveis.map((g) => (
          <div
            key={g.chave}
            data-gasto
            className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-t border-white/6 px-4 py-2.5 text-[13.5px] sm:grid-cols-[58px_minmax(0,1fr)_150px_120px] sm:px-5"
          >
            <span className="text-[12.5px] tabular-nums text-muted-foreground">{diaMes(g.data)}</span>
            <span className="flex min-w-0 items-center gap-2 text-foreground">
              <span className="truncate">{g.descricao}</span>
              {g.parcelas !== null && <span className="shrink-0 rounded-full bg-white/6 px-2 text-[11.5px] text-muted-foreground">{`${g.parcelas}×`}</span>}
            </span>
            <span className="hidden truncate text-[12.5px] text-muted-foreground sm:block">{g.categoria ?? "Sem categoria"}</span>
            <span className="text-right tabular-nums text-foreground">{brl(g.valor)}</span>
          </div>
        ))
      )}
      {!todos && maiores.length > NA_TELA && (
        <div className="border-t border-white/6 px-4 py-3 sm:px-5">
          <button type="button" onClick={() => setTodos(true)} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            {`Mostrar os ${maiores.length} maiores`}
          </button>
        </div>
      )}
    </section>
  );
};
