// Wrappers das RPCs de investimento (aporte/resgate/estorno). São o ÚNICO caminho
// de mutação — o banco tem um guard que rejeita mexer na transação de investimento
// direto. Ver docs/superpowers/specs/2026-08-25-integracao-investimentos-design.md
import { supabase } from "@/integrations/supabase/client";
import type { TipoInvestimento } from "@/modules/financas/lib/carteira";

// O dia do app (fuso do celular): o banco está em UTC e, depois das 21h, o "hoje" dele já é amanhã.
const hojeDoApp = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const isInvestmentTransfer = (tx: { type?: string | null; investment_id?: string | null }): boolean =>
  tx.type === "transfer" && Boolean(tx.investment_id);

// Aporte: debita a conta e sobe o investido (quando pago). Data futura nasce pendente.
export async function contribute(p: {
  investmentId: string;
  accountId: string;
  amount: number;
  date: string;
}): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_contribute", {
    p_investment_id: p.investmentId,
    p_account_id: p.accountId,
    p_amount: p.amount,
    p_date: p.date,
  });
  return { error: error?.message };
}

// Resgate (imediato): credita a conta, reduz o investido pelo custo-base proporcional
// e registra o ganho realizado. marketValue = valor atual da posição hoje.
export async function redeem(p: {
  investmentId: string;
  accountId: string;
  amount: number;
  marketValue: number;
}): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_redeem", {
    p_investment_id: p.investmentId,
    p_account_id: p.accountId,
    p_amount: p.amount,
    p_market_value: p.marketValue,
    p_hoje: hojeDoApp(),
  });
  return { error: error?.message };
}

// Estorna um aporte/resgate (excluir e refazer): reverte conta + investimento + movimento.
export async function deleteMovementTx(transactionId: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_delete_movement", { p_transaction_id: transactionId });
  return { error: error?.message };
}

// Exclui um investimento (bloqueado no banco se houver movimento).
export async function deleteInvestment(investmentId: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_delete", { p_investment_id: investmentId });
  return { error: error?.message };
}

// Cria uma regra de aporte recorrente (dia do mês) e já dispara a ocorrência
// deste mês se o dia já passou.
export async function createRecurrence(p: {
  investmentId: string;
  accountId: string;
  amount: number;
  day: number;
}): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_create_recurrence", {
    p_investment_id: p.investmentId,
    p_account_id: p.accountId,
    p_amount: p.amount,
    p_day: p.day,
  });
  return { error: error?.message };
}

// Dispara as ocorrências vencidas das regras de aporte recorrente (fallback do
// cron: roda ao abrir o app). Best-effort — ignora erro se a RPC ainda não existe.
export async function runRecurrences(): Promise<void> {
  await supabase.rpc("invest_run_recurrences");
}

// Atualizar valores: um ponto por investimento na data (troca o do dia); o banco recalcula o valor de hoje.
export async function setValues(data: string, itens: { investmentId: string; valor: number }[]): Promise<{ error?: string; gravados?: number }> {
  const { data: gravados, error } = await supabase.rpc("invest_set_values", {
    p_data: data,
    p_itens: itens.map((i) => ({ investment_id: i.investmentId, valor: i.valor })),
    p_hoje: hojeDoApp(),
  });
  return error ? { error: error.message } : { gravados: Number(gravados ?? 0) };
}

// Apaga um ponto digitado (o do resgate só sai desfazendo o resgate).
export async function deleteValue(id: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_delete_value", { p_id: id });
  return { error: error?.message };
}

// Confirma um aporte agendado: o dinheiro sai da conta hoje.
export async function settleMovement(transactionId: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc("invest_settle", { p_transaction_id: transactionId, p_hoje: hojeDoApp() });
  return { error: error?.message };
}

// Cria o investimento. Com `aplicado` > 0, o banco grava a abertura (sem mexer em conta) e o primeiro ponto.
export async function createInvestment(p: {
  name: string;
  type: TipoInvestimento;
  institution: string | null;
  targetValue: number | null;
  targetDate: string | null;
  notes: string | null;
  aplicado: number;
  valeHoje: number | null;
  /** Desde quando está aplicado (data da abertura). */
  data: string;
  /** Hoje no app: a data do primeiro ponto ("vale hoje"). */
  hoje: string;
}): Promise<{ id?: string; error?: string }> {
  const { data, error } = await supabase.rpc("invest_create", {
    p_name: p.name,
    p_type: p.type,
    p_institution: p.institution,
    p_target_value: p.targetValue,
    p_target_date: p.targetDate,
    p_notes: p.notes,
    p_aplicado: p.aplicado,
    p_vale_hoje: p.valeHoje,
    p_data: p.data,
    p_hoje: p.hoje,
  });
  return error ? { error: error.message } : { id: String(data ?? "") };
}
