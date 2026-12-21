// O cenário do mockup da Agenda (hoje segunda, 21/12/2026), usado pelos testes da Agenda.
import type { Compromisso, DadosAgenda, TransacaoPendente } from "@/modules/financas/lib/agenda";
import type { Divida } from "@/modules/financas/lib/dividas";
import type { Fatura } from "@/modules/financas/lib/faturas";

export const HOJE = "2026-12-21";

const compromissoBase: Compromisso = {
  id: "x",
  description: "x",
  amount: 0,
  due_date: HOJE,
  type: "payable",
  recurrence: "once",
  recurrence_day: null,
  category_id: null,
  is_paid: false,
  paid_at: null,
  paid_amount: null,
  transaction_id: null,
  conta_id: null,
};

export const compromisso = (over: Partial<Compromisso>): Compromisso => ({ ...compromissoBase, ...over });

export const spotify = compromisso({ id: "spotify", description: "Spotify", amount: 21.9, due_date: "2026-12-21", recurrence: "monthly", recurrence_day: 21, category_id: "assinaturas" });
export const academia = compromisso({ id: "academia", description: "Academia", amount: 119.9, due_date: "2026-12-22", recurrence: "monthly", recurrence_day: 22, category_id: "saude" });
export const internet = compromisso({
  id: "internet", description: "Internet", amount: 119.9, due_date: "2026-12-10", recurrence: "monthly", recurrence_day: 10,
  is_paid: true, paid_at: "2026-12-10T15:00:00+00:00", paid_amount: 119.9, transaction_id: "tx-internet", conta_id: "nubank",
});
export const aluguel = compromisso({ id: "aluguel", description: "Aluguel", amount: 1800, due_date: "2026-12-15", recurrence: "monthly", recurrence_day: 15, is_paid: true, paid_at: "2026-12-15T15:00:00+00:00" });
export const salario = compromisso({
  id: "salario", description: "Salário", amount: 6500, due_date: "2026-12-05", type: "receivable", recurrence: "monthly", recurrence_day: 5,
  category_id: "renda", is_paid: true, paid_at: "2026-12-05T15:00:00+00:00", paid_amount: 6500,
});

const txBase: TransacaoPendente = {
  id: "x", description: null, amount: 0, date: HOJE, type: "expense", transfer_direction: null, investment_id: null, account_id: null, repasse_id: null,
};
export const transacao = (over: Partial<TransacaoPendente>): TransacaoPendente => ({ ...txBase, ...over });

export const luz = transacao({ id: "luz", description: "Conta de luz", amount: 214.37, date: "2026-12-10", type: "expense", account_id: "itau" });
export const freelance = transacao({ id: "freelance", description: "Freelance · Studio Ana", amount: 1200, date: "2026-12-21", type: "income", account_id: "itau" });
export const aporte = transacao({ id: "aporte", description: "Aporte · Tesouro Selic", amount: 1000, date: "2026-12-26", type: "transfer", transfer_direction: "out", investment_id: "inv1", account_id: "nubank" });
export const transferencia = transacao({ id: "transferencia", description: "Para a poupança", amount: 500, date: "2026-12-20", type: "transfer", transfer_direction: "out", account_id: "nubank" });

const dividaBase: Divida = {
  id: "x", name: "x", description: null, type: "debt", direction: "i_owe", counterpart_name: null, counterpart_type: "person",
  original_amount: 0, total_with_interest: null, iof_amount: null, amount_paid: 0, has_interest: false, interest_rate: null,
  interest_type: null, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null,
  start_date: "2026-01-01", due_date: null, status: "active", priority: "medium", created_at: "2026-01-01T00:00:00Z", renegotiated_from: null,
};
export const divida = (over: Partial<Divida>): Divida => ({ ...dividaBase, ...over });

export const emprestimo = divida({
  id: "emprestimo", name: "Empréstimo pessoal", type: "loan", counterpart_name: "Banco Inter", counterpart_type: "company",
  original_amount: 5000, total_with_interest: 6147.6, amount_paid: 1536.9, has_interest: true, interest_rate: 3.5, interest_type: "monthly",
  has_installments: true, total_installments: 12, installments_paid: 3, installment_amount: 512.3, start_date: "2026-08-05", due_date: "2026-12-05", priority: "high",
});
export const moto = divida({
  id: "moto", name: "Financiamento da moto", type: "loan", counterpart_name: "Banco Honda", counterpart_type: "company",
  original_amount: 20000, total_with_interest: 24836.4, amount_paid: 8278.8, has_interest: true, has_installments: true,
  total_installments: 36, installments_paid: 12, installment_amount: 689.9, start_date: "2025-11-28", due_date: "2026-12-28",
});

export const faturaAberta: Fatura = {
  fechamento: "2026-12-23", inicio: "2026-11-23", fim: "2026-12-22", vencimento: "2026-12-30",
  total: 2341.8, pendente: 2341.8, compras: 5, idsPendentes: ["c1", "c2", "c3", "c4", "c5"], situacao: "aberta",
};

export const dados = (over: Partial<DadosAgenda> = {}): DadosAgenda => ({
  compromissos: [spotify, academia, internet, aluguel, salario],
  transacoes: [luz, freelance, aporte, transferencia],
  dividas: [emprestimo, moto],
  cartoes: [{ id: "nubank-card", name: "Nubank", faturas: [faturaAberta] }],
  contas: [{ id: "nubank", name: "Nubank" }, { id: "itau", name: "Itaú" }],
  categorias: [
    { id: "assinaturas", name: "Assinaturas", type: "expense" },
    { id: "saude", name: "Saúde", type: "expense" },
    { id: "renda", name: "Renda", type: "income" },
  ],
  ...over,
});
