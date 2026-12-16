import { useState } from "react";

const MIN = 2;
const MAX = 48;
const ajustar = (n: number) => Math.min(MAX, Math.max(MIN, n));

type ParcelasInputProps = {
  value: number;
  onChange: (value: number) => void;
};

// Número de parcelas (2 a 48). Guarda o que está sendo digitado e só ajusta ao sair do campo:
// assim dá para digitar "10" sem o "1" virar 2 no meio.
export const ParcelasInput = ({ value, onChange }: ParcelasInputProps) => {
  const [texto, setTexto] = useState(String(value));
  const [ultimo, setUltimo] = useState(value);
  if (value !== ultimo) {
    setUltimo(value);
    setTexto(String(value));
  }

  return (
    <div className="flex h-[42px] items-center gap-2 rounded-lg border border-white/9 bg-white/4 px-3.5 focus-within:border-white/30">
      <input
        aria-label="Número de parcelas"
        type="number"
        min={MIN}
        max={MAX}
        value={texto}
        onChange={(e) => {
          const digitado = e.target.value.replace(/\D/g, "").slice(0, 3);
          setTexto(digitado);
          const n = Number(digitado);
          if (n >= MIN && n <= MAX) onChange(n);
        }}
        onBlur={() => {
          const n = ajustar(Number(texto) || MIN);
          setTexto(String(n));
          if (n !== value) onChange(n);
        }}
        className="w-12 min-w-0 bg-transparent text-[13.5px] text-foreground tabular-nums outline-none"
      />
      <span className="text-[12.5px] text-muted-foreground">parcelas</span>
    </div>
  );
};
