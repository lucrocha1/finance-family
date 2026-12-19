import { useState } from "react";

import { Input } from "@/components/ui/input";
import { enterQueConfirma } from "@/lib/teclado";

export const NovoHabitoInput = ({
  onCriar,
  onFechar,
  autoFocus,
}: {
  onCriar: (nome: string) => Promise<unknown> | void;
  onFechar?: () => void;
  autoFocus?: boolean;
}) => {
  const [valor, setValor] = useState("");

  const enviar = async () => {
    const nome = valor.trim();
    if (!nome) return;
    setValor("");
    try {
      await onCriar(nome);
    } catch {
      setValor(nome);
    }
  };

  return (
    <Input
      aria-label="Novo hábito"
      autoFocus={autoFocus}
      value={valor}
      placeholder="Novo hábito"
      maxLength={120}
      onChange={(e) => setValor(e.target.value)}
      onBlur={() => {
        if (!valor.trim()) onFechar?.();
      }}
      onKeyDown={(e) => {
        if (enterQueConfirma(e)) {
          e.preventDefault();
          void enviar();
        } else if (e.key === "Escape") {
          onFechar?.();
        }
      }}
    />
  );
};
