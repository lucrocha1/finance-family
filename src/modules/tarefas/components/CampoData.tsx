import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { atalhosDeData, isoDoDia } from "../lib/datas";

type CampoDataProps = {
  label: string;
  valor: string | null;
  hoje: string;
  onChange: (v: string | null) => void;
};

// Data da tarefa: DD/MM/AAAA ou "Sem data"; o balão traz os atalhos e o calendário.
export const CampoData = ({ label, valor, hoje, onChange }: CampoDataProps) => {
  const [aberto, setAberto] = useState(false);
  const escolher = (v: string | null) => {
    onChange(v);
    setAberto(false);
  };
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label={label} className="h-8 w-full justify-start gap-2 px-3 font-normal">
          <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="tabular-nums">{valor ? format(parseISO(valor), "dd/MM/yyyy") : "Sem data"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="popover-solido w-auto border-border p-0">
        <div className="grid grid-cols-2 gap-1 border-b border-border p-2">
          {atalhosDeData(hoje).map((a) => (
            <Button key={a.label} type="button" variant="ghost" size="sm" className="h-7 rounded-full px-3 text-xs" onClick={() => escolher(a.valor)}>
              {a.label}
            </Button>
          ))}
        </div>
        <Calendar
          mode="single"
          selected={valor ? parseISO(valor) : undefined}
          defaultMonth={valor ? parseISO(valor) : parseISO(hoje)}
          onSelect={(d) => d && escolher(isoDoDia(d))}
          initialFocus
          className="pointer-events-auto p-3"
        />
      </PopoverContent>
    </Popover>
  );
};
