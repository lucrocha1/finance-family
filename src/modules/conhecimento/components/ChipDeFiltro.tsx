import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

// Um filtro em pílula, ligado ou não.
export const ChipDeFiltro = ({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={ativo}
    onClick={onClick}
    className={cn(
      "h-8 rounded-full border border-white/9 px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      ativo ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
    )}
  >
    {children}
  </button>
);
