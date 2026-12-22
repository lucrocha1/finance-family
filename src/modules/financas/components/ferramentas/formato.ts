export { brl, dataCompleta, hojeLocalIso } from "@/modules/financas/components/cartoes/cartao";

// Números das Ferramentas: % com vírgula e o sinal de menos tipográfico.

const formatos = new Map<number, Intl.NumberFormat>();
const formato = (casas: number) => {
  if (!formatos.has(casas)) formatos.set(casas, new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  return formatos.get(casas)!;
};

/** Fração em %: 0,114 → "11,4%"; −0,032 → "−3,2%". */
export const pct = (fracao: number, casas = 1) => `${formato(casas).format(fracao * 100).replace("-", "−")}%`;

/** Um número de taxa para o campo: 11.4 → "11,4". */
export const numeroTaxa = (n: number) => String(n).replace(".", ",");

/** A taxa ao ano em % com uma casa, como número (0,11376 → 11,4). */
export const taxaArredondada = (fracao: number) => Math.round(fracao * 1000) / 10;

export const AVISO_DA_TAXA = "Digite quanto o seu dinheiro rende, de 0 a 100% ao ano.";
