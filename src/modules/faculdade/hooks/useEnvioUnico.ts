import { useCallback, useRef, useState } from "react";

/** Uma gravação por vez: enquanto uma corre, a segunda chamada devolve `false` sem rodar. */
export function useEnvioUnico() {
  const [enviando, setEnviando] = useState(false);
  // O estado só muda no próximo desenho; o segundo toque chega antes.
  const correndo = useRef(false);
  const enviar = useCallback(async (acao: () => Promise<boolean>): Promise<boolean> => {
    if (correndo.current) return false;
    correndo.current = true;
    setEnviando(true);
    try {
      return await acao();
    } finally {
      correndo.current = false;
      setEnviando(false);
    }
  }, []);
  return { enviando, enviar };
}
