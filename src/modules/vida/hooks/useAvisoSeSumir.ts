import { useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";

/** Um aviso que só sai quando a pessoa fecha: ela pode estar longe da tela. */
export const avisarEFicar = (texto: string) => void toast.info(texto, { duration: Infinity, action: { label: "Entendi", onClick: () => {} } });

// O cofre trancou, ou a pessoa foi para outra tela, com uma janela aberta: ela some na hora, sem perguntar.
// Diz então o que ficou pelo caminho (`texto`; nulo se nada se perde).
export function useAvisoSeSumir(texto: string | null) {
  const atual = useRef(texto);
  atual.current = texto;
  const decidiu = useRef(false);
  const fora = useRef(false);
  useEffect(
    () => () => {
      fora.current = true;
      if (!decidiu.current && atual.current) avisarEFicar(atual.current);
    },
    [],
  );
  return useState(() => ({
    /** A pessoa escolheu sair, ou terminou: não há o que avisar. */
    decidir: () => {
      decidiu.current = true;
    },
    /** A janela já não está na tela: o que chegar agora precisa de um aviso que fique. */
    sumiu: () => fora.current,
  }))[0];
}
