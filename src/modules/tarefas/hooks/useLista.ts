import { useCallback, useRef, useState } from "react";

// Uma lista na tela com um espelho em ref: `mudar` aplica a função sobre o valor mais novo (não o do
// último desenho), então duas gravações seguidas não pisam uma na outra e o desfazer age só no que é dele.
export function useLista<T>() {
  const [lista, setLista] = useState<T[]>([]);
  const ref = useRef<T[]>([]);
  const mudar = useCallback((fn: (atual: T[]) => T[]) => {
    ref.current = fn(ref.current);
    setLista(ref.current);
  }, []);
  return [lista, ref, mudar] as const;
}

// Só as chaves pedidas de um objeto: o que o desfazer devolve.
export function soAsChaves<T extends object>(origem: T, chaves: string[]): Partial<T> {
  return Object.fromEntries(chaves.map((k) => [k, (origem as Record<string, unknown>)[k]])) as Partial<T>;
}
