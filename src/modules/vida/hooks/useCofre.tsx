import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import type { SessaoDoCofre } from "../lib/cofre";

/** Tranca sozinho depois de 15 minutos sem uso. */
export const TRANCA_EM_MS = 15 * 60_000;
const CONFERE_A_CADA_MS = 15_000;
const CANAL = "flow-cofre";
const TRANCAR = "trancar";
const USO = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

type Cofre = {
  /** O cofre destravado, ou nulo. */
  sessao: SessaoDoCofre | null;
  abrir(s: SessaoDoCofre): void;
  /** Tranca aqui e nas outras abas. */
  trancar(): void;
  /** Só esta aba, com um aviso se for o caso. */
  trancarAqui(aviso?: string): void;
  trancarOutras(): void;
};

const Contexto = createContext<Cofre | null>(null);

// O cofre destravado mora só aqui, em memória: a chave (que não dá para exportar) e o id do cofre. Fica em
// volta do app para continuar aberto ao passear pelo Flow. Não lê o banco: quem lê é a tela Logins.
export function CofreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const usuario = user?.id ?? null;
  const [guardada, setGuardada] = useState<{ usuario: string | null; sessao: SessaoDoCofre } | null>(null);
  const canal = useRef<BroadcastChannel | null>(null);

  // A sessão é de quem abriu: trocou de usuário, já não vale neste mesmo desenho.
  const sessao = guardada && guardada.usuario === usuario ? guardada.sessao : null;
  useEffect(() => {
    setGuardada((g) => (g && g.usuario !== usuario ? null : g));
  }, [usuario]);

  const abrir = useCallback((s: SessaoDoCofre) => setGuardada({ usuario, sessao: s }), [usuario]);
  const trancarAqui = useCallback((aviso?: string) => {
    setGuardada(null);
    if (aviso) toast.info(aviso);
  }, []);
  const trancarOutras = useCallback(() => canal.current?.postMessage(TRANCAR), []);
  const trancar = useCallback(() => {
    trancarAqui();
    trancarOutras();
  }, [trancarAqui, trancarOutras]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CANAL);
    c.onmessage = (e) => {
      if (e.data === TRANCAR) setGuardada(null);
    };
    canal.current = c;
    return () => {
      c.close();
      canal.current = null;
    };
  }, []);

  // Cada aba conta o seu tempo e tranca só a si mesma. No iPhone o app em segundo plano para, e o intervalo
  // junto: por isso a volta e o próprio toque conferem o relógio antes de renovar.
  useEffect(() => {
    if (!sessao) return;
    let ultimo = Date.now();
    let trancou = false;
    const conferir = () => {
      // Valor absoluto: um relógio que andou para trás também não estica o prazo.
      if (!trancou && Math.abs(Date.now() - ultimo) >= TRANCA_EM_MS) {
        trancou = true;
        // Já na tela, antes de o navegador desenhar de novo.
        flushSync(() => setGuardada(null));
        toast.info("O cofre trancou depois de 15 minutos sem uso.");
      }
      return trancou;
    };
    const tocar = () => {
      if (!conferir()) ultimo = Date.now();
    };
    const aoVoltar = () => {
      if (document.visibilityState === "visible") conferir();
    };
    for (const e of USO) window.addEventListener(e, tocar, { passive: true, capture: true });
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("pageshow", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    const timer = window.setInterval(conferir, CONFERE_A_CADA_MS);
    return () => {
      for (const e of USO) window.removeEventListener(e, tocar, { capture: true });
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("pageshow", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
      window.clearInterval(timer);
    };
  }, [sessao]);

  const valor = useMemo(
    () => ({ sessao, abrir, trancar, trancarAqui, trancarOutras }),
    [sessao, abrir, trancar, trancarAqui, trancarOutras],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCofre(): Cofre {
  const c = useContext(Contexto);
  if (!c) throw new Error("useCofre precisa do CofreProvider.");
  return c;
}
