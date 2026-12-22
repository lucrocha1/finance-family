import { useMemo } from "react";

import { usePreferencia } from "@/hooks/usePreferencia";

function lerFechadas(salvo: string): string[] {
  try {
    const v: unknown = JSON.parse(salvo);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Quais seções de uma tela estão fechadas, lembrado no aparelho. */
export function useSecoesFechadas(chave: string) {
  const [salvas, salvar] = usePreferencia<string>(chave, "[]");
  const fechadas = useMemo(() => new Set(lerFechadas(salvas)), [salvas]);
  const alternar = (id: string) => {
    const novo = new Set(fechadas);
    if (!novo.delete(id)) novo.add(id);
    salvar(JSON.stringify([...novo]));
  };
  return { fechadas, alternar };
}
