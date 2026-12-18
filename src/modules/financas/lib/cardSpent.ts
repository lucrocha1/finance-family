import { cicloDaData, diasEntre, situacaoDoCiclo } from "@/modules/financas/lib/faturas";

// computeSpentByCard — fonte única do "limite usado" do cartão (lista de Cartões, tela do cartão e
// Visão geral). Regra decidida pelo Lucas em 18/12/2026 (docs/superpowers/specs/
// 2026-12-18-flow-financas-cartoes-design.md): o limite usado soma tudo o que ainda não foi pago, como
// o banco faz.
//
// Soma as compras PENDENTES do cartão:
// - de qualquer ciclo já fechado (fatura a pagar ou vencida);
// - do ciclo aberto, todas;
// - de ciclos futuros, só as parcelas (compra parcelada já contratada: o banco reserva o limite).
//   Assinaturas (recorrentes) e compras avulsas futuras não contam: só entram quando o ciclo chega.
//
// Cartão sem dia de fechamento ou vencimento: tudo o que está pendente conta como fatura aberta.

export type CardSpentInput = {
  id: string;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
};

export type CardCommitment = {
  card_id: string | null;
  amount: number | null;
  status: string | null;
  date: string;
  is_recurring: boolean | null;
  recurrence_parent_id: string | null;
  is_installment: boolean | null;
};

export type FaturaNaoPaga = { fechamento: string; vencimento: string; pendente: number; situacao: "a_pagar" | "vencida" };

export type CardSpentResult = {
  cardId: string;
  spent: number;
  // Divisão do usado: fechadas não pagas, ciclo aberto e parcelas de ciclos futuros.
  closedPending: number;
  openPending: number;
  futureCycles: number;
  futureCount: number;
  // Faturas fechadas com compra pendente, a mais antiga primeiro.
  unpaidInvoices: FaturaNaoPaga[];
  limit: number;
  available: number;
  ratio: number;
};

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const cents = (value: number | null) => Math.round(Number(value || 0) * 100);

export const computeSpentByCard = (
  cards: CardSpentInput[],
  commitments: CardCommitment[],
  today: Date = new Date(),
): Map<string, CardSpentResult> => {
  const result = new Map<string, CardSpentResult>();
  const hojeIso = toIso(today);

  for (const card of cards) {
    const closingDay = Number(card.closing_day || 0);
    const dueDay = Number(card.due_day || 0);
    const limit = Number(card.credit_limit || 0);
    const temCiclo = closingDay > 0 && dueDay > 0;
    const aberto = temCiclo ? cicloDaData(closingDay, dueDay, hojeIso) : null;

    let closed = 0;
    let open = 0;
    let future = 0;
    let futureCount = 0;
    const fechadas = new Map<string, { vencimento: string; inicio: string; fim: string; pendente: number }>();

    for (const tx of commitments) {
      if (tx.card_id !== card.id || tx.status === "paid") continue;
      const amount = cents(tx.amount);
      if (!aberto) {
        open += amount;
        continue;
      }
      const ciclo = cicloDaData(closingDay, dueDay, tx.date);
      if (ciclo.fechamento === aberto.fechamento) {
        open += amount;
      } else if (ciclo.fechamento < aberto.fechamento) {
        closed += amount;
        const grupo = fechadas.get(ciclo.fechamento) ?? { vencimento: ciclo.vencimento, inicio: ciclo.inicio, fim: ciclo.fim, pendente: 0 };
        grupo.pendente += amount;
        fechadas.set(ciclo.fechamento, grupo);
      } else {
        const recorrente = Boolean(tx.is_recurring) || tx.recurrence_parent_id != null;
        if (recorrente || !tx.is_installment) continue;
        future += amount;
        futureCount += 1;
      }
    }

    const unpaidInvoices: FaturaNaoPaga[] = [...fechadas.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fechamento, g]) => ({
        fechamento,
        vencimento: g.vencimento,
        pendente: g.pendente / 100,
        situacao: situacaoDoCiclo({ fechamento, vencimento: g.vencimento, inicio: g.inicio, fim: g.fim }, g.pendente, 1, hojeIso, closingDay, dueDay) as
          | "a_pagar"
          | "vencida",
      }));

    const spent = (closed + open + future) / 100;
    result.set(card.id, {
      cardId: card.id,
      spent,
      closedPending: closed / 100,
      openPending: open / 100,
      futureCycles: future / 100,
      futureCount,
      unpaidInvoices,
      limit,
      available: Math.max(limit - spent, 0),
      ratio: limit > 0 ? Math.min((spent / limit) * 100, 100) : 0,
    });
  }

  return result;
};

// Topo da lista de Cartões. O disponível é a soma do que sobra em cada cartão: um cartão estourado fica em
// zero e não desconta do limite dos outros (limite total menos usado dava menos que a soma das linhas).
export const resumoDosLimites = (limites: CardSpentResult[], hojeIso: string) => {
  const naoPagas = limites.flatMap((l) => l.unpaidInvoices);
  const aVencer = naoPagas.filter((f) => f.situacao === "a_pagar").map((f) => diasEntre(hojeIso, f.vencimento));
  return {
    limiteTotal: limites.reduce((sum, l) => sum + l.limit, 0),
    usado: limites.reduce((sum, l) => sum + l.spent, 0),
    disponivel: limites.reduce((sum, l) => sum + l.available, 0),
    aPagar: naoPagas.reduce((sum, f) => sum + f.pendente, 0),
    vencidas: naoPagas.filter((f) => f.situacao === "vencida").length,
    proximoVencimentoEmDias: aVencer.length ? Math.min(...aVencer) : null,
  };
};
