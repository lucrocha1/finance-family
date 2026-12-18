import { toCategorySlices, type SliceInput } from "@/lib/categorySlices";

import { brl, type CompraLinha } from "./cartao";

// "Por categoria" da fatura em barras: as 5 maiores com a rampa de ciano e o resto em "Outros (n)" cinza
// (toCategorySlices). Repasses somam juntos como "Repasses".
export const FaturaCategorias = ({ compras }: { compras: CompraLinha[] }) => {
  const grupos = new Map<string, SliceInput>();
  for (const compra of compras) {
    const categoria = Array.isArray(compra.categories) ? (compra.categories[0] ?? null) : compra.categories;
    const key = compra.repasse_id ? "repasses" : compra.category_id || categoria?.id || "sem_categoria";
    const name = compra.repasse_id ? "Repasses" : categoria?.name || "Sem categoria";
    const atual = grupos.get(key);
    if (atual) atual.value += Number(compra.amount || 0);
    else grupos.set(key, { key, name, value: Number(compra.amount || 0) });
  }
  const { rows } = toCategorySlices([...grupos.values()], 5);
  const temRepasse = compras.some((c) => c.repasse_id);

  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Por categoria</p>
      {rows.length === 0 ? (
        <p className="text-[12.5px] text-muted-foreground">Sem compras nesta fatura.</p>
      ) : (
        rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-2 text-[12.5px]">
              <span className="truncate text-foreground">{row.name}</span>
              <span className="shrink-0 tabular-nums text-foreground">
                {brl(row.value)} <span className="text-muted-foreground">{`${Math.round(row.percentage)}%`}</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/7">
              <div className="h-full rounded-full" style={{ width: `${row.percentage}%`, backgroundColor: row.color }} />
            </div>
          </div>
        ))
      )}
      {temRepasse && <p className="text-[11.5px] leading-snug text-faint">Repasse aparece na fatura, mas fica fora do resultado do mês.</p>}
    </div>
  );
};
