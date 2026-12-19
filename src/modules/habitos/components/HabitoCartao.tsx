import { cn } from "@/lib/utils";
import { PARTE_LABEL, type Habit, type SituacaoDoDia } from "../lib/tipos";

export const HabitoCartao = ({ habito, situacao, onAbrir }: { habito: Habit; situacao: SituacaoDoDia; onAbrir: () => void }) => (
  <div className="glass-inner rounded-lg p-3">
    <button
      type="button"
      onClick={onAbrir}
      className={cn(
        "min-w-0 rounded-sm text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        situacao === "feito" ? "text-muted-foreground line-through" : "text-foreground",
      )}
    >
      {habito.name}
    </button>
    <p className="mt-1 text-xs text-muted-foreground">{PARTE_LABEL[habito.part_of_day]}</p>
  </div>
);
