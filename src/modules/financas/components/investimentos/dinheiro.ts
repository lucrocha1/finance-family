import { ptCurrency } from "./formato";

// Dinheiro digitado em centavos (como nas outras janelas): "3254010" → R$ 32.540,10.
export const digitosDe = (texto: string) => texto.replace(/\D/g, "").slice(0, 13);
export const valorDe = (digitos: string) => (digitos ? Number(digitos) / 100 : 0);
export const digitosDoValor = (valor: number) => String(Math.round(valor * 100));
export const mostrarDinheiro = (digitos: string) => (digitos ? ptCurrency.format(valorDe(digitos)) : "");
