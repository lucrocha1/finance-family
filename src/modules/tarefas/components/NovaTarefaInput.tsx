import { useState } from "react";

import { Input } from "@/components/ui/input";
import { enterQueConfirma } from "../lib/teclado";

export const NovaTarefaInput = ({
  placeholder = "O que fazer?",
  onCriar,
  onFechar,
  autoFocus,
}: {
  placeholder?: string;
  onCriar: (title: string) => Promise<unknown> | void;
  onFechar?: () => void;
  autoFocus?: boolean;
}) => {
  const [valor, setValor] = useState("");

  const enviar = async () => {
    const titulo = valor.trim();
    if (!titulo) return;
    setValor("");
    try {
      await onCriar(titulo);
    } catch {
      setValor(titulo);
    }
  };

  return (
    <Input
      aria-label="Nova tarefa"
      autoFocus={autoFocus}
      value={valor}
      placeholder={placeholder}
      maxLength={200}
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
