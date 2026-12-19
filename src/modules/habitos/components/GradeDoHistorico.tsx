import { format, parseISO } from "date-fns";

import { cn } from "@/lib/utils";
import { DIAS_DA_SEMANA } from "../lib/dias";
import { gradeDoHistorico } from "../lib/habitos";
import type { Habit, HabitDay, SituacaoDoDia } from "../lib/tipos";

type GradeDoHistoricoProps = {
  habito: Habit;
  dias: HabitDay[];
  hoje: string;
  onMarcar: (dia: string, situacao: SituacaoDoDia) => void;
};

// As últimas 4 semanas (seg a dom). Dia feito e dia devido e não feito são botões que alternam.
export const GradeDoHistorico = ({ habito, dias, hoje, onMarcar }: GradeDoHistoricoProps) => {
  const { semanas, feitos, devidos } = gradeDoHistorico(habito, dias, hoje);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] uppercase text-faint">
        {DIAS_DA_SEMANA.map((d) => (
          <span key={d.n}>{d.curto}</span>
        ))}
      </div>
      <div className="space-y-1.5">
        {semanas.map((semana) => (
          <div key={semana[0].dia} className="grid grid-cols-7 gap-1.5">
            {semana.map(({ dia, estado }) => {
              const data = format(parseISO(dia), "dd/MM");
              if (estado === "feito" || estado === "faltou") {
                const feito = estado === "feito";
                return (
                  <button
                    key={dia}
                    type="button"
                    aria-label={`${data} ${feito ? "feito" : "não feito"}`}
                    aria-pressed={feito}
                    onClick={() => onMarcar(dia, feito ? "a_fazer" : "feito")}
                    className={cn(
                      "h-7 rounded-sm text-[10px] tabular-nums transition-colors",
                      feito ? "bg-success text-primary-foreground" : "bg-white/10 text-muted-foreground hover:bg-white/15",
                    )}
                  >
                    {data.slice(0, 2)}
                  </button>
                );
              }
              return <span key={dia} aria-hidden className={cn("h-7 rounded-sm", estado === "fora" && "border border-white/5")} />;
            })}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {feitos} de {devidos} nas últimas 4 semanas
      </p>
    </div>
  );
};
