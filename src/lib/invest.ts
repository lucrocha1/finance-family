// Wrappers das RPCs de investimento (aporte/resgate/estorno). São o ÚNICO caminho
// de mutação — o banco tem um guard que rejeita mexer na transação de investimento
// direto. Ver docs/superpowers/specs/2026-08-25-integracao-investimentos-design.md
import { supabase } from "@/integrations/supabase/client";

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
