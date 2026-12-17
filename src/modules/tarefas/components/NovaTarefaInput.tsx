import { useState } from "react";

import { Input } from "@/components/ui/input";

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
      onChange={(e) => setValor(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void enviar();
        } else if (e.key === "Escape") {
          onFechar?.();
        }
      }}
    />
  );
};
