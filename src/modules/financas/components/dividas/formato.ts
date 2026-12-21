import { Building2, User, type LucideIcon } from "lucide-react";

import { dataCompleta, diaMes, quandoEm } from "@/modules/financas/components/cartoes/cartao";
import type { Divida } from "@/modules/financas/lib/dividas";

export { brl, dataCompleta, diaMes, hojeLocalIso, plural, quandoEm } from "@/modules/financas/components/cartoes/cartao";
export { corDoSinal, sinalBrl } from "@/modules/financas/components/investimentos/formato";

// Os textos das telas de Dívidas.

export const meDeve = (d: Divida) => d.direction === "they_owe";

/** "Me deve" (quando a outra parte deve a você), "Empréstimo" ou "Dívida". */
export const rotuloTipo = (d: Divida) => (meDeve(d) ? "Me deve" : d.type === "loan" ? "Empréstimo" : "Dívida");

export const subtitulo = (d: Divida) => [rotuloTipo(d), d.counterpart_name].filter(Boolean).join(" · ");

export const iconeDivida = (d: Divida): LucideIcon => (d.counterpart_type === "company" ? Building2 : User);

export const PRIORIDADES: Record<Divida["priority"], string> = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" };

/** Alta e Urgente aparecem (em amarelo); as outras não. */
export const prioridadeEmDestaque = (d: Divida) => d.priority === "high" || d.priority === "urgent";

/** "Pagar" ou "Receber". */
export const verbo = (d: Divida) => (meDeve(d) ? "Receber" : "Pagar");

/**
 * "venceu 05/12 (há 16 dias)", "vence 28/12 (em 7 dias)" ou, mais longe, "vence 15/02/2027".
 * `dias` = de hoje até o vencimento.
 */
export const textoVencimento = (vence: string, dias: number) => {
  const data = Math.abs(dias) <= 30 ? diaMes(vence) : dataCompleta(vence);
  if (dias < 0) return { texto: `venceu ${data} (${quandoEm(dias)})`, atrasado: true };
  if (dias <= 30) return { texto: `vence ${data} (${quandoEm(dias)})`, atrasado: false };
  return { texto: `vence ${data}`, atrasado: false };
};

/** "2,49% a.m.", "12% a.a." ou "10% no total". */
export const textoJuros = (taxa: number, tipo: Divida["interest_type"]) => {
  const n = taxa.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return `${n}% ${tipo === "yearly" ? "a.a." : tipo === "total" ? "no total" : "a.m."}`;
};
