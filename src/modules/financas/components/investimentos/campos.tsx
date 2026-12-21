import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { campo, campoBloco, rotulo } from "@/modules/financas/components/transacoes/formulario";
import type { TipoInvestimento } from "@/modules/financas/lib/carteira";

import { digitosDe, mostrarDinheiro } from "./dinheiro";
import { TIPOS } from "./tipos";

// Campos das janelas de Investimentos: dinheiro digitado em centavos (como nas outras janelas) e o tipo em pílulas.

type CampoDinheiroProps = {
  id: string;
  rotulo: string;
  digitos: string;
  onChange: (digitos: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

export const CampoDinheiro = ({ id, rotulo: texto, digitos, onChange, placeholder, disabled }: CampoDinheiroProps) => (
  <div className={campoBloco}>
    <Label htmlFor={id} className={rotulo}>
      {texto}
    </Label>
    <Input
      id={id}
      inputMode="numeric"
      value={mostrarDinheiro(digitos)}
      onChange={(e) => onChange(digitosDe(e.target.value))}
      placeholder={placeholder}
      disabled={disabled}
      className={cn(campo, "tabular-nums")}
    />
  </div>
);

export const TipoPilulas = ({ value, onChange }: { value: TipoInvestimento; onChange: (t: TipoInvestimento) => void }) => (
  <div className={campoBloco}>
    <p className={rotulo}>Tipo</p>
    <div role="group" aria-label="Tipo" className="flex flex-wrap gap-1.5">
      {TIPOS.map((t) => (
        <button
          key={t.value}
          type="button"
          aria-pressed={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-[13px] transition-colors",
            value === t.value ? "border-white/20 bg-white/10 text-foreground" : "border-white/9 text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  </div>
);
