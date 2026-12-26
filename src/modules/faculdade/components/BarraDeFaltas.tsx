import { cn } from "@/lib/utils";
import type { ResumoDeFaltas } from "../lib/faltas";

const SEGMENTOS_NO_MAXIMO = 12;
const CHEIO: Record<ResumoDeFaltas["tom"], string> = { normal: "bg-data", atencao: "bg-warning", estourou: "bg-destructive" };

// Um segmento por falta que cabe no limite; limite grande vira barra contínua e, sem limite, não há barra.
// Quem não vê a cor ouve a frase.
export const BarraDeFaltas = ({ resumo }: { resumo: ResumoDeFaltas }) => {
  const { faltas, limite, tom, frase } = resumo;
  if (limite === null) return null;
  const emSegmentos = limite >= 1 && limite <= SEGMENTOS_NO_MAXIMO;
  const usado = limite > 0 ? Math.min(faltas / limite, 1) : Math.min(faltas, 1);
  return (
    <div role="img" aria-label={frase} className="flex h-1.5 w-full gap-[3px]">
      {emSegmentos ? (
        Array.from({ length: limite }, (_, i) => <i key={i} className={cn("flex-1 rounded-sm", i < faltas ? CHEIO[tom] : "bg-white/10")} />)
      ) : (
        <span className="flex-1 overflow-hidden rounded-sm bg-white/10">
          <i className={cn("block h-full", CHEIO[tom])} style={{ width: `${usado * 100}%` }} />
        </span>
      )}
    </div>
  );
};
