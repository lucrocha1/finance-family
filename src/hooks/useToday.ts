import { useEffect, useMemo, useState } from "react";

const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Hoje à meia-noite (hora local). O app instalado fica aberto de um dia para o outro:
// o dia vira à meia-noite e é conferido de novo quando o app volta a aparecer (o relógio
// de uma aba suspensa não dispara). No mesmo dia devolve o mesmo objeto.
export const useToday = (): Date => {
  const [iso, setIso] = useState(() => localIso(new Date()));

  useEffect(() => {
    const refresh = () => setIso(localIso(new Date()));
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, nextMidnight.getTime() - now.getTime());
    };
    schedule();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return useMemo(() => {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day);
  }, [iso]);
};
