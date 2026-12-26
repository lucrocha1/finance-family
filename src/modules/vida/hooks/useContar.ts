import { useEffect, useState } from "react";

import { contar } from "../lib/cofreBanco";

/** Quantos há na tabela da outra tela do cofre, só enquanto interessa. Nulo se ainda não se sabe, ou não deu para contar. */
export function useContar(tabela: "logins" | "documents", interessa: boolean): number | null {
  const [quantos, setQuantos] = useState<number | null>(null);
  useEffect(() => {
    if (!interessa) return;
    let vivo = true;
    setQuantos(null);
    void contar(tabela).then((n) => vivo && setQuantos(n));
    return () => {
      vivo = false;
    };
  }, [tabela, interessa]);
  return quantos;
}
