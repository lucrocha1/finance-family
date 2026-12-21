// Formatos dos Relatórios: os de Cartões (dinheiro, datas) e o valor curto da Agenda, com o sinal de menos tipográfico.
import { valorCurto } from "@/modules/financas/components/agenda/formato";

export { brl, diaMes } from "@/modules/financas/components/cartoes/cartao";
export { mesLongo } from "@/modules/financas/components/agenda/formato";

const MENOS = "\u2212";

/** 1.020, −380, 3.476,65 (sem "R$"). */
export const curto = (v: number) => (v < 0 ? `${MENOS}${valorCurto(-v)}` : valorCurto(v));

/** Em reais inteiros, para as barras e a tabela: 3.476,65 → 3.477, −380. */
export const inteiro = (v: number) => curto(Math.round(v));

/** +38%, −45% (fração → porcentagem inteira, com sinal). */
export const variacaoTexto = (fracao: number) => {
  const p = Math.round(fracao * 100);
  return p < 0 ? `${MENOS}${-p}%` : `+${p}%`;
};

/** −6%, 18% (porcentagem já inteira). */
export const porcentoTexto = (p: number) => (p < 0 ? `${MENOS}${-p}%` : `${p}%`);
