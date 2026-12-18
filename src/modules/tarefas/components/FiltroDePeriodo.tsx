import { useState } from "react";
import { parseISO } from "date-fns";
import { CalendarRange } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { isoDoDia } from "../lib/datas";
import { PERIODOS_RAPIDOS, textoDoPeriodo, type Periodo } from "../lib/periodo";

type FiltroDePeriodoProps = {
  periodo: Periodo;
  hoje: string;
  onChange: (p: Periodo) => void;
};

// O período das tarefas: os atalhos em cima e, embaixo, o calendário do personalizado (primeiro e último dia).
export const FiltroDePeriodo = ({ periodo, hoje, onChange }: FiltroDePeriodoProps) => {
  const [aberto, setAberto] = useState(false);
  // O primeiro dia do personalizado, à espera do último.
  const [inicio, setInicio] = useState<string | null>(null);

  const mudarAberto = (v: boolean) => {
    setAberto(v);
    if (!v) setInicio(null);
  };
  const escolher = (p: Periodo) => {
    onChange(p);
    mudarAberto(false);
  };
  const clicarDia = (d: Date) => {
    const dia = isoDoDia(d);
    if (!inicio) {
      setInicio(dia);
      return;
    }
    const [de, ate] = inicio <= dia ? [inicio, dia] : [dia, inicio];
    escolher({ tipo: "personalizado", de, ate });
  };

  const selecionado = inicio
    ? { from: parseISO(inicio), to: undefined }
    : periodo.tipo === "personalizado"
      ? { from: parseISO(periodo.de), to: parseISO(periodo.ate) }
      : undefined;
  const texto = textoDoPeriodo(periodo, hoje);

  return (
    <Popover open={aberto} onOpenChange={mudarAberto}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label={`Período: ${texto}`} className="h-9 gap-1.5 rounded-full px-3 font-normal">
          <CalendarRange aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Período:</span>
          <span className={cn(periodo.tipo === "personalizado" && "tabular-nums")}>{texto}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="popover-solido w-auto border-border p-0">
        <div role="group" aria-label="Períodos" className="grid grid-cols-2 gap-1 border-b border-border p-2">
          {PERIODOS_RAPIDOS.map((tipo) => (
            <Button
              key={tipo}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={periodo.tipo === tipo}
              className={cn("h-7 rounded-full px-3 text-xs", periodo.tipo === tipo && "bg-white/10 text-foreground")}
              onClick={() => escolher({ tipo })}
            >
              {textoDoPeriodo({ tipo }, hoje)}
            </Button>
          ))}
        </div>
        <Calendar
          mode="range"
          selected={selecionado}
          onDayClick={clicarDia}
          defaultMonth={parseISO(periodo.tipo === "personalizado" ? periodo.de : hoje)}
          initialFocus
          className="pointer-events-auto p-3"
        />
        <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          {inicio ? "Agora escolha o último dia" : "Personalizado: escolha o primeiro dia"}
        </p>
      </PopoverContent>
    </Popover>
  );
};
