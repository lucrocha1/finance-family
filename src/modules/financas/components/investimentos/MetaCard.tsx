import { progressoMeta } from "@/modules/financas/lib/carteira";

import { brl, brlCurto, mesAno } from "./formato";

// A meta do investimento: quanto falta e quanto por mês até a data. Barra de progresso em ciano (não é barra de
// uso, então não passa por usageBarClass).
export const MetaCard = ({ valor, meta, data, hojeIso }: { valor: number; meta: number; data: string; hojeIso: string }) => {
  const { pct, falta, porMes } = progressoMeta(valor, meta, data, hojeIso);
  const texto =
    falta <= 0
      ? "meta alcançada"
      : porMes === null
        ? `faltam ${brl(falta)} · a data já passou`
        : `faltam ${brl(falta)} · cerca de ${brlCurto(Math.round(porMes))} por mês até lá`;
  return (
    <section aria-label="Meta" className="glass flex flex-col gap-2 rounded-xl p-5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Meta</span>
        <span className="text-[13px] tabular-nums text-foreground">{`${Math.round(pct)}%`}</span>
      </div>
      <p className="text-xl font-light tabular-nums text-foreground">
        <span>{brl(meta)}</span> <span className="text-[13px] text-muted-foreground">{`até ${mesAno(data)}`}</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/7">
        <div className="h-full rounded-full bg-data" style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className={falta <= 0 ? "text-[12.5px] text-success" : "text-[12.5px] text-muted-foreground"}>{texto}</p>
    </section>
  );
};
