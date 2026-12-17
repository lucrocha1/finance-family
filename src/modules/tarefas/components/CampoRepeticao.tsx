import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { explicacaoDaRepeticao } from "../lib/repeticao";
import type { RepeatUnit } from "../lib/tipos";

const UNIDADES: { value: RepeatUnit; plural: string }[] = [
  { value: "dia", plural: "dias" },
  { value: "semana", plural: "semanas" },
  { value: "mes", plural: "meses" },
  { value: "ano", plural: "anos" },
];

// O banco aceita de 1 a 365.
const MAX_REPETICAO = 365;

type CampoRepeticaoProps = {
  every: number | null;
  unit: RepeatUnit | null;
  onChange: (every: number | null, unit: RepeatUnit | null) => void;
};

// Repetição: "Não repete" ou "a cada [N] [unidade]", com a explicação embaixo.
export const CampoRepeticao = ({ every, unit, onChange }: CampoRepeticaoProps) => {
  const repete = every != null && unit != null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Select value={repete ? "sim" : "nao"} onValueChange={(v) => (v === "sim" ? onChange(1, "semana") : onChange(null, null))}>
          <SelectTrigger aria-label="Repetir" className="h-8 w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nao">Não repete</SelectItem>
            <SelectItem value="sim">Repete</SelectItem>
          </SelectContent>
        </Select>
        {repete && (
          <>
            <span className="text-xs text-muted-foreground">a cada</span>
            <Input
              type="number"
              min={1}
              max={MAX_REPETICAO}
              aria-label="Quantidade"
              className="h-8 w-16 px-2 tabular-nums"
              defaultValue={every}
              key={every}
              onBlur={(e) => {
                const n = Math.floor(Number(e.target.value));
                if (n >= 1 && n <= MAX_REPETICAO && n !== every) onChange(n, unit);
                else e.target.value = String(every);
              }}
            />
            <Select value={unit} onValueChange={(v) => onChange(every, v as RepeatUnit)}>
              <SelectTrigger aria-label="Unidade" className="h-8 w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNIDADES.map((u) => (
                  <SelectItem key={u.value} value={u.value}>
                    {u.plural}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>
      {repete && <p className="text-xs text-muted-foreground">{explicacaoDaRepeticao(every, unit)}</p>}
    </div>
  );
};
