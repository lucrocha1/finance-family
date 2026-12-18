// Ciclo da fatura pelo mês do VENCIMENTO, para a Agenda, os próximos vencimentos e o caixa projetado. As telas de cartão e a
// Visão geral usam o ciclo pelo mês do FECHAMENTO, em lib/faturas.ts.
//
// Convenção: compras feitas NO dia do fechamento entram na PRÓXIMA fatura
// (igual padrão de banco real). Ou seja, o ciclo de uma fatura M é:
//   [closingDay do mês M-1, closingDay do mês M - 1 dia]
// Compras no dia closingDay caem na fatura M+1 (cycleStart = closingDay).

const clampDay = (year: number, month: number, day: number) => {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
};

// Retorna o ciclo de fatura cujo VENCIMENTO cai no mês/ano fornecido.
// Usado pra projetar o pagamento da fatura como um único evento de
// caixa na data de vencimento (em vez de N entradas por compra).
export const getInvoiceCycleForMonth = (
  closingDay: number,
  dueDay: number,
  year: number,
  month: number,
): { dueDate: Date; cycleStart: Date; cycleEnd: Date } => {
  const dueDate = clampDay(year, month, dueDay);
  // Se o vencimento é >= fechamento, o ciclo fecha no MESMO mês do
  // vencimento. Senão, fecha no mês anterior.
  const closingOffset = dueDay >= closingDay ? 0 : -1;
  const closingDate = clampDay(year, month + closingOffset, closingDay);
  const prevClosing = clampDay(year, month + closingOffset - 1, closingDay);
  // cycleStart = dia do fechamento anterior (compra nesse dia entra nesta fatura)
  const cycleStart = new Date(prevClosing);
  // cycleEnd = dia ANTERIOR ao fechamento atual (compra no closingDay vai pra próxima)
  const cycleEnd = new Date(closingDate);
  cycleEnd.setDate(cycleEnd.getDate() - 1);
  return { dueDate, cycleStart, cycleEnd };
};
