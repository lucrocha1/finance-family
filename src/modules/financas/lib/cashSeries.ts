import type { CashEvent } from "@/modules/financas/lib/projectedCash";

// Saldo do caixa dia a dia, para o gráfico da Visão geral.
// Desenho: docs/superpowers/specs/2026-12-16-flow-financas-visao-geral-design.md (Regras dos números).
//
// - Linha cheia (realized), do dia 1 até hoje: o saldo de hoje menos o que foi pago depois
//   daquele dia. Um lançamento marcado como pago antes da data dele (conta paga adiantada)
//   já saiu da conta: conta como pago hoje. Assim o ponto de hoje é sempre o saldo atual.
// - Linha tracejada (projected), de hoje até o fim do mês: o saldo de hoje mais o que está
//   previsto até aquele dia (os eventos do caixa projetado). O que venceu antes de hoje e não
//   foi pago entra no ponto de hoje. O último ponto é igual ao caixa projetado.

export type PaidMovement = { date: string; amount: number; label: string };
export type CashSeriesItem = { label: string; amount: number; projected: boolean };
export type CashSeriesDay = {
  date: string;
  day: number;
  realized: number | null;
  projected: number | null;
  items: CashSeriesItem[];
};

export type CashSeriesInput = {
  monthStart: Date;
  monthEnd: Date;
  today: Date;
  totalBankBalance: number;
  /** Movimento pago fora do cartão (receita, despesa, aporte, resgate), com sinal, do início do mês em diante. */
  paidMovements: PaidMovement[];
  /** listProjectedCashEvents da mesma entrada que dá o caixa projetado do topo. */
  projectedEvents: CashEvent[];
};

const toIso = (d: Date) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const sum = (values: { amount: number }[]) => values.reduce((total, v) => total + v.amount, 0);

export const buildCashSeries = (input: CashSeriesInput): CashSeriesDay[] => {
  const todayDate = new Date(input.today);
  todayDate.setHours(0, 0, 0, 0);
  const todayIso = toIso(todayDate);

  const paid = input.paidMovements.map((m) => ({ ...m, effective: m.date < todayIso ? m.date : todayIso }));
  const planned = input.projectedEvents.map((e) => ({ ...e, effective: e.date > todayIso ? e.date : todayIso }));

  const year = input.monthStart.getFullYear();
  const month = input.monthStart.getMonth();
  const days = new Date(year, month + 1, 0).getDate();

  return Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const date = toIso(new Date(year, month, day));
    const realized = date <= todayIso ? input.totalBankBalance - sum(paid.filter((m) => m.effective > date)) : null;
    const projected = date >= todayIso ? input.totalBankBalance + sum(planned.filter((e) => e.effective <= date)) : null;
    const items: CashSeriesItem[] = [
      ...paid.filter((m) => m.effective === date).map((m) => ({ label: m.label, amount: m.amount, projected: false })),
      ...planned.filter((e) => e.effective === date).map((e) => ({ label: e.label, amount: e.amount, projected: true })),
    ];
    return { date, day, realized, projected, items };
  });
};

// Quanto o caixa andou no mês (o antigo "±R$ X no mês"): o que foi pago dentro do mês visto, pela
// mesma data efetiva da linha cheia. No mês atual vai do dia 1 até hoje; num mês passado é o fim
// da linha menos o saldo da véspera do dia 1. Mês futuro ainda não andou: null.
export const monthNetChange = (input: CashSeriesInput): number | null => {
  const todayDate = new Date(input.today);
  todayDate.setHours(0, 0, 0, 0);
  const todayIso = toIso(todayDate);
  const startIso = toIso(input.monthStart);
  const endIso = toIso(input.monthEnd);
  if (startIso > todayIso) return null;
  return sum(
    input.paidMovements.filter((m) => {
      const effective = m.date < todayIso ? m.date : todayIso;
      return effective >= startIso && effective <= endIso;
    }),
  );
};
