import { cn } from "@/lib/utils";
import { DIAS_DA_SEMANA, normalizarDias } from "../lib/dias";

type CampoDiasProps = {
  dias: number[];
  onChange: (dias: number[]) => void;
};

const TODOS = [1, 2, 3, 4, 5, 6, 7];

// Os dias da semana em que o hábito vale: sete botões e "Todo dia". Nunca fica sem nenhum.
export const CampoDias = ({ dias, onChange }: CampoDiasProps) => {
  const alternar = (n: number) => {
    if (dias.includes(n)) {
      if (dias.length === 1) return;
      onChange(normalizarDias(dias.filter((d) => d !== n)));
    } else onChange(normalizarDias([...dias, n]));
  };
  const todos = dias.length === 7;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {DIAS_DA_SEMANA.map(({ n, curto }) => {
        const ativo = dias.includes(n);
        return (
          <button
            key={n}
            type="button"
            aria-pressed={ativo}
            onClick={() => alternar(n)}
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              ativo ? "bg-white/10 text-foreground" : "bg-white/4 text-muted-foreground hover:text-foreground",
            )}
          >
            {curto}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={todos}
        onClick={() => onChange(TODOS)}
        className={cn(
          "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
          todos ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
        )}
      >
        Todo dia
      </button>
    </div>
  );
};
