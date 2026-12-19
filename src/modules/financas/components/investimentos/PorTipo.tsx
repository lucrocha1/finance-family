import { toCategorySlices } from "@/lib/categorySlices";
import type { Investimento } from "@/modules/financas/lib/carteira";

import { brl } from "./formato";
import { TIPOS } from "./tipos";

// Distribuição por tipo, pelo valor atual: as 5 maiores em barras ciano, o resto em "Outros".
export const PorTipo = ({ investimentos }: { investimentos: Investimento[] }) => {
  const { rows } = toCategorySlices(
    TIPOS.map((t) => ({
      key: t.value,
      name: t.label,
      value: investimentos.filter((i) => i.type === t.value).reduce((sum, i) => sum + Number(i.current_value || 0), 0),
    })),
    5,
  );
  return (
    <section aria-label="Por tipo" className="glass flex min-w-0 flex-[1_1_260px] flex-col gap-3.5 rounded-xl p-5">
      <h2 className="text-[15px] font-medium text-foreground">Por tipo</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem valor ainda.</p>
      ) : (
        rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-2 text-[13px] text-foreground">
              <span>{row.name}</span>
              <span className="tabular-nums">{`${Math.round(row.percentage)}%`}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/7">
              <div className="h-full rounded-full" style={{ width: `${row.percentage}%`, backgroundColor: row.color }} />
            </div>
            <span className="tabular-nums text-xs text-muted-foreground">{brl(row.value)}</span>
          </div>
        ))
      )}
    </section>
  );
};
