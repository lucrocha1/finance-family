import { useEnsureRecurrencesGenerated } from "@/modules/financas/hooks/useEnsureRecurrencesGenerated";

// O que Finanças faz sozinha ao entrar no app, sem tela: gerar as transações recorrentes.
// O App.tsx monta dentro da rota protegida (o compartilhado não importa módulo).
export const FinancasEmSegundoPlano = () => {
  useEnsureRecurrencesGenerated();
  return null;
};
