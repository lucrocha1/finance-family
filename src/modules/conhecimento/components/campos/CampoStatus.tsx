import { cn } from "@/lib/utils";
import { STATUS, statusLabel, TOM_DO_STATUS } from "../../lib/nomes";
import type { Status, TipoDePagina } from "../../lib/tipos";

// Classes escritas por inteiro, para o Tailwind achar no código.
const TOM = {
  warning: "border-warning/35 bg-warning/15 text-warning",
  data: "border-data/35 bg-data/15 text-data",
  success: "border-success/35 bg-success/15 text-success",
} as const;

type Props = {
  kind: TipoDePagina;
  valor: Status | null;
  onEscolher(status: Status): void;
};

/** Os três status à vista, um toque para trocar. */
export function CampoStatus({ kind, valor, onEscolher }: Props) {
  return (
    <div role="group" aria-label="Status" className="flex flex-wrap gap-1.5">
      {STATUS.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={s === valor}
          onClick={() => s !== valor && onEscolher(s)}
          className={cn(
            "h-7 rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            s === valor ? TOM[TOM_DO_STATUS[s]] : "border-white/9 text-muted-foreground hover:text-foreground",
          )}
        >
          {statusLabel(kind, s)}
        </button>
      ))}
    </div>
  );
}
