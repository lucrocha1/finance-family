import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Habit, SituacaoDoDia } from "../lib/tipos";

const Circulo = ({ situacao }: { situacao: SituacaoDoDia }) => {
  if (situacao === "feito") return <Check aria-hidden="true" className="h-3 w-3" />;
  if (situacao === "fazendo") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 1.5a6.5 6.5 0 0 0 0 13z" fill="currentColor" />
      </svg>
    );
  }
  return <span aria-hidden="true" className="h-4 w-4 rounded-full border-[1.5px] border-current" />;
};

const botaoDeAcao =
  "rounded-full border border-white/10 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-white/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const HabitoLinha = ({
  habito,
  situacao,
  info,
  onAlternar,
  onAbrir,
  onMeditar,
  onAnotar,
}: {
  habito: Habit;
  situacao: SituacaoDoDia;
  info?: string | null;
  onAlternar: () => void;
  onAbrir: () => void;
  onMeditar?: () => void;
  onAnotar?: () => void;
}) => {
  const feito = situacao === "feito";
  return (
    <div className="flex items-start gap-1 rounded-lg px-1 transition-colors hover:bg-white/4">
      <button
        type="button"
        role="checkbox"
        aria-checked={feito}
        aria-label={`Marcar ${habito.name} como feito`}
        onClick={onAlternar}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn("flex h-5 w-5 items-center justify-center rounded-full", feito && "bg-white/10 text-foreground")}>
          <Circulo situacao={situacao} />
        </span>
      </button>
      <div className="min-w-0 flex-1 py-2.5">
        <button
          type="button"
          onClick={onAbrir}
          className={cn(
            "min-w-0 rounded-sm text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            feito ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {habito.name}
        </button>
        {info && <p className="mt-0.5 text-xs text-muted-foreground">{info}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 py-2.5 pr-1">
        {habito.metric === "meditacao" && (
          <button type="button" onClick={onMeditar} className={botaoDeAcao}>
            Meditar
          </button>
        )}
        {habito.link_path && (
          <button type="button" onClick={onAnotar} className={botaoDeAcao}>
            Anotar
          </button>
        )}
      </div>
    </div>
  );
};
