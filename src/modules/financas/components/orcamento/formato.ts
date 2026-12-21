// Formatos do Orçamento: os de Cartões (dinheiro, datas) e os nomes de mês da Agenda.
export { brl, diaMes, hojeLocalIso, plural } from "@/modules/financas/components/cartoes/cartao";
export { mesLongo, nomeDoMes } from "@/modules/financas/components/agenda/formato";

/** "109%" do limite, sem casas. */
export const porcento = (fracao: number) => `${Math.round(fracao * 100)}%`;
