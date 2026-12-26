import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";

import { FlowMark } from "@/components/brand/FlowLogo";

// O iPhone fotografa a tela para o seletor de apps. A cortina cobre tudo antes, até as janelas, no melhor
// esforço que uma página pode fazer.
export const Cortina = () => {
  const [fechada, setFechada] = useState(false);
  useEffect(() => {
    // flushSync: a foto pode vir logo depois do evento, antes do próximo desenho.
    const aoMudar = () => flushSync(() => setFechada(document.visibilityState === "hidden"));
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, []);
  if (!fechada) return null;
  return createPortal(
    <div data-testid="cortina" aria-hidden="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-background print:hidden">
      <FlowMark className="h-10 w-10 text-muted-foreground" />
    </div>,
    document.body,
  );
};
