import { useEffect, useState } from "react";

/** A janela tem menos que `px` de largura? Já sabe no primeiro desenho. */
export function useTelaMenorQue(px: number): boolean {
  const [menor, setMenor] = useState(() => window.innerWidth < px);
  useEffect(() => {
    const consulta = window.matchMedia(`(max-width: ${px - 1}px)`);
    const conferir = () => setMenor(window.innerWidth < px);
    consulta.addEventListener("change", conferir);
    conferir();
    return () => consulta.removeEventListener("change", conferir);
  }, [px]);
  return menor;
}
