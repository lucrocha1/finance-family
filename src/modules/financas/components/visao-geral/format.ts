// Formatos da Visão geral: dinheiro em R$ brasileiro e datas DD/MM.

export const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const brl = (value: number) => ptCurrency.format(value);

/** "+R$ 10,00" para positivo; o negativo já vem com o sinal. */
export const signedBrl = (value: number) => `${value > 0 ? "+" : ""}${ptCurrency.format(value)}`;

export const compactBrl = (value: number) => {
  if (Math.abs(value) >= 1_000_000) return `R$ ${(value / 1_000_000).toFixed(1).replace(".", ",")} mi`;
  if (Math.abs(value) >= 1000) return `R$ ${(value / 1000).toFixed(1).replace(".", ",")} mil`;
  return ptCurrency.format(value);
};

export const dayMonth = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export const isoToDate = (iso: string) => new Date(`${iso}T00:00:00`);

export const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
