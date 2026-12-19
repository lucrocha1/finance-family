import { useCallback, useState } from "react";

// Uma escolha da tela (vista, área) que fica guardada no aparelho.
export function usePreferencia<T extends string | null>(chave: string, inicial: T): [T, (v: T) => void] {
  const [valor, setValor] = useState<T>(() => {
    try {
      const salvo = localStorage.getItem(chave);
      return salvo === null ? inicial : (salvo as T);
    } catch {
      return inicial;
    }
  });

  const guardar = useCallback(
    (v: T) => {
      setValor(v);
      try {
        if (v === null) localStorage.removeItem(chave);
        else localStorage.setItem(chave, v);
      } catch {
        // sem armazenamento: a escolha vale só até fechar a tela
      }
    },
    [chave],
  );

  return [valor, guardar];
}
