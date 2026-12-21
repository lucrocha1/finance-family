// As funções do banco que mudam uma dívida (migration 20261221120000_debt_rpcs.sql). São o único caminho para
// pagar, desfazer, renegociar e excluir: a transação de um pagamento só muda por elas.
import { supabase } from "@/integrations/supabase/client";

// O dia do app (fuso do aparelho): o banco está em UTC e, depois das 21h, o "hoje" dele já é amanhã.
const hojeLocalIso = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

type Resultado = { id?: string; error?: string };

const mensagem = (error: unknown) =>
  error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "Erro no banco";

export async function pagarDivida(p: {
  debtId: string;
  amount: number;
  date: string;
  accountId: string | null;
  installment: number | null;
  notes: string | null;
}): Promise<Resultado> {
  const { data, error } = await supabase.rpc("debt_pay", {
    p_debt_id: p.debtId,
    p_amount: p.amount,
    p_date: p.date,
    p_account_id: p.accountId,
    p_installment: p.installment,
    p_notes: p.notes,
    p_hoje: hojeLocalIso(),
  });
  return error ? { error: mensagem(error) } : { id: String(data ?? "") };
}

export async function desfazerPagamentoDivida(paymentId: string): Promise<Resultado> {
  const { error } = await supabase.rpc("debt_undo_payment", { p_payment_id: paymentId });
  return error ? { error: mensagem(error) } : {};
}

export async function renegociarDivida(p: {
  debtId: string;
  total: number;
  installments: number;
  firstDue: string;
  interestRate: number | null;
}): Promise<Resultado> {
  const { data, error } = await supabase.rpc("debt_renegotiate", {
    p_debt_id: p.debtId,
    p_total: p.total,
    p_installments: p.installments,
    p_first_due: p.firstDue,
    p_interest_rate: p.interestRate,
    p_hoje: hojeLocalIso(),
  });
  return error ? { error: mensagem(error) } : { id: String(data ?? "") };
}

export async function excluirDivida(debtId: string): Promise<Resultado> {
  const { error } = await supabase.rpc("debt_delete", { p_debt_id: debtId });
  return error ? { error: mensagem(error) } : {};
}
