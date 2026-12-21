// Formatos da Agenda: os de Cartões (dinheiro, datas, "em 2 dias") e os textos próprios das linhas.
import { CalendarClock, CreditCard, Landmark, PiggyBank, Receipt, type LucideIcon } from "lucide-react";

import type { ItemAgenda, Mes, Origem } from "@/modules/financas/lib/agenda";

export { brl, dataCompleta, diaMes, hojeLocalIso, plural, quandoEm } from "@/modules/financas/components/cartoes/cartao";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const curto = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const centavos = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Valor no calendário, sem "R$": 6500 → "6.500", 512,3 → "512,30". */
export const valorCurto = (v: number) => (Number.isInteger(v) ? curto : centavos).format(v);

/** "dezembro" de uma data ISO. */
export const mesLongo = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1];

/** "Dezembro de 2026". */
export const nomeDoMes = (mes: Mes) => {
  const nome = mesLongo(mes.inicio);
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${mes.inicio.slice(0, 4)}`;
};

const diaDaSemana = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
};

/** Título do painel do dia: "Hoje · segunda, 21/12" ou "Terça, 22/12". */
export const tituloDoDia = (dia: string, hojeIso: string) => {
  const semana = diaDaSemana(dia);
  const data = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  return dia === hojeIso ? `Hoje · ${semana}, ${data}` : `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${data}`;
};

/** O texto do botão de cada item (nulo quando não há o que fazer). */
export const rotuloDaAcao = (item: ItemAgenda): string | null => {
  switch (item.acao) {
    case "pagar_compromisso":
    case "pagar_transacao":
    case "pagar_parcela":
      return item.sentido === "receber" ? "Receber" : "Pagar";
    case "confirmar_aporte":
      return "Confirmar aporte";
    case "pagar_fatura":
      return "Pagar fatura";
    case "ver_fatura":
      return "Ver fatura";
    case "ver_divida":
      return "Ver dívida";
    case "desfazer_compromisso":
      return "Desfazer";
    default:
      return null;
  }
};

const ICONES: Record<Origem, LucideIcon> = {
  compromisso: CalendarClock,
  transacao: Receipt,
  aporte: PiggyBank,
  parcela: Landmark,
  fatura: CreditCard,
  fechamento: CreditCard,
};

export const iconeDaOrigem = (origem: Origem) => ICONES[origem];
