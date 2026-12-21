import { brl } from "@/modules/financas/components/cartoes/cartao";

export { brl, dataCompleta, diaMes, hojeLocalIso, plural, ptCurrency } from "@/modules/financas/components/cartoes/cartao";

const inteiro = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** "R$ 1.000" quando o valor é redondo; senão com centavos. */
export const brlCurto = (v: number) => (Number.isInteger(v) ? inteiro.format(v) : brl(v));

/** "+R$ 10,00", "−R$ 10,00" (sinal de menos de verdade) ou "R$ 0,00". */
export const sinalBrl = (v: number) => `${v > 0.004 ? "+" : v < -0.004 ? "−" : ""}${brl(Math.abs(v))}`;

/** "+8,7%", "−1,2%"; o que arredonda para 0,0 fica sem sinal. */
export const sinalPct = (p: number) => {
  const arredondado = Math.round(p * 10) / 10 || 0;
  return `${arredondado > 0 ? "+" : arredondado < 0 ? "−" : ""}${Math.abs(arredondado).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
};

/** Cor do ganho ou da perda. */
export const corDoSinal = (v: number) => (v > 0.004 ? "text-success" : v < -0.004 ? "text-destructive" : "text-muted-foreground");

/** "12/2028" a partir de "2028-12-31". */
export const mesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
