import { useEffect, useRef } from "react";

/** Chama quando o app vai para segundo plano: o que estava à mostra volta escondido. */
export function useAoEsconder(fazer: () => void) {
  const ref = useRef(fazer);
  ref.current = fazer;
  useEffect(() => {
    const aoMudar = () => {
      if (document.visibilityState === "hidden") ref.current();
    };
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, []);
}
