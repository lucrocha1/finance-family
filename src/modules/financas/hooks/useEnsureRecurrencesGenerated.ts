import { useEffect } from "react";

import { useAuth } from "@/contexts/AuthContext";
import { generateRecurrencesForUser } from "@/modules/financas/lib/generateRecurrences";

// Bootstrap inicial: roda o gerador uma vez ao abrir o app, com horizonte
// default (90 dias). Páginas que dependem de horizontes maiores (Dashboard,
// Transactions) usam o useEnsureRecurrencesUpTo passando o monthEnd
// visualizado, que estende sob demanda.
const ranInSession = new Set<string>();

export const useEnsureRecurrencesGenerated = () => {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) return;
    const key = user.id;
    if (ranInSession.has(key)) return;
    ranInSession.add(key);

    void generateRecurrencesForUser(user.id).catch(() => {
      ranInSession.delete(key);
    });
  }, [user?.id]);
};
