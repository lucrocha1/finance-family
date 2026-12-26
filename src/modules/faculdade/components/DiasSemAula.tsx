import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DiaSemAula } from "../lib/tipos";

type Props = { dias: DiaSemAula[]; onMudar(dias: DiaSemAula[]): void };

const campo = "h-11 text-sm text-foreground";

// Feriados e recessos do semestre: cada linha é um período, que pode ser de um dia só.
export const DiasSemAula = ({ dias, onMudar }: Props) => {
  const mudar = (i: number, campos: Partial<DiaSemAula>) => onMudar(dias.map((d, j) => (j === i ? { ...d, ...campos } : d)));
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {dias.map((d, i) => (
          <li key={i} aria-label={`Período ${i + 1}`} className="glass-inner flex flex-wrap items-end gap-2 rounded-lg p-3">
            <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
              De
              {/* O "Até" acompanha enquanto o período for de um dia só. */}
              <Input
                type="date"
                value={d.from}
                onChange={(e) => mudar(i, { from: e.target.value, to: !d.to || d.to === d.from ? e.target.value : d.to })}
                className={campo}
              />
            </label>
            <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
              Até
              <Input type="date" value={d.to} onChange={(e) => mudar(i, { to: e.target.value })} className={campo} />
            </label>
            <label className="flex min-w-36 flex-[2] flex-col gap-1.5 text-xs text-muted-foreground">
              Motivo
              <Input value={d.reason} onChange={(e) => mudar(i, { reason: e.target.value })} className={campo} />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label={`Tirar o período ${i + 1}`}
              onClick={() => onMudar(dias.filter((_, j) => j !== i))}
            >
              <X aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="h-11" onClick={() => onMudar([...dias, { from: "", to: "", reason: "" }])}>
        <Plus aria-hidden="true" />
        Acrescentar dia sem aula
      </Button>
    </div>
  );
};
