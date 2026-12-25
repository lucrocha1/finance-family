import { useEffect, useState } from "react";

const LARGO = "(min-width: 1024px)";

/** Tela larga (o `lg` do Tailwind): o login abre ao lado da lista, e não por cima. */
export function useLargo(): boolean {
  const [largo, setLargo] = useState(() => window.matchMedia(LARGO).matches);
  useEffect(() => {
    const mql = window.matchMedia(LARGO);
    const aoMudar = () => setLargo(mql.matches);
    aoMudar();
    mql.addEventListener("change", aoMudar);
    return () => mql.removeEventListener("change", aoMudar);
  }, []);
  return largo;
}
