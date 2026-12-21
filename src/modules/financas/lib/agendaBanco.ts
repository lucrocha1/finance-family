// O que a Agenda grava. Pagar e desfazer um compromisso só pelas funções do banco (migration
// 20261221130000_schedule_pay.sql): a transação, a marca de pago e o próximo da repetição vão juntos. O formulário
// grava só os campos dele; o pagamento (is_paid, paid_at, paid_amount, transaction_id) é travado no banco.
import { supabase } from "@/integrations/supabase/client";
import type { Recorrencia, TransacaoPendente } from "@/modules/financas/lib/agenda";
import { settleMovement } from "@/modules/financas/lib/invest";
import { patchAoMarcarPago } from "@/modules/financas/lib/transacoes";

// O dia do app (fuso do aparelho): o banco está em UTC e, depois das 21h, o "hoje" dele já é amanhã.
const hojeLocalIso = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

type Resultado = { error?: string };

const mensagem = (error: unknown) =>
  error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "Erro no banco";

export async function pagarCompromisso(p: {
  id: string;
  amount: number;
  date: string;
  accountId: string | null;
  categoryId: string | null;
  notes: string | null;
}): Promise<{ transacaoId?: string | null; error?: string }> {
  const { data, error } = await supabase.rpc("schedule_pay", {
    p_id: p.id,
    p_amount: p.amount,
    p_date: p.date,
    p_account_id: p.accountId,
    p_category_id: p.categoryId,
    p_notes: p.notes,
    p_hoje: hojeLocalIso(),
  });
  return error ? { error: mensagem(error) } : { transacaoId: data ? String(data) : null };
}

export async function desfazerCompromisso(id: string): Promise<Resultado> {
  const { error } = await supabase.rpc("schedule_undo", { p_id: id });
  return error ? { error: mensagem(error) } : {};
}

export async function salvarCompromisso(p: {
  id: string | null;
  userId: string;
  description: string;
  amount: number;
  dueDate: string;
  type: "payable" | "receivable";
  recurrence: Recorrencia;
  categoryId: string | null;
}): Promise<Resultado> {
  const campos = {
    description: p.description,
    amount: p.amount,
    due_date: p.dueDate,
    type: p.type,
    recurrence: p.recurrence,
    category_id: p.categoryId,
  };
  const { error } = p.id
    ? await supabase.from("scheduled_payments").update(campos).eq("id", p.id)
    : await supabase.from("scheduled_payments").insert({ user_id: p.userId, ...campos });
  return error ? { error: mensagem(error) } : {};
}

export async function excluirCompromisso(id: string): Promise<Resultado> {
  const { error } = await supabase.from("scheduled_payments").delete().eq("id", id);
  return error ? { error: mensagem(error) } : {};
}

/** Transação pendente paga pela Agenda: o aporte confirma pela função de Investimentos; o resto como em Transações. */
export async function marcarTransacaoPaga(tx: TransacaoPendente, hojeIso: string): Promise<Resultado> {
  if (tx.investment_id) {
    const r = await settleMovement(tx.id);
    return r.error ? { error: r.error } : {};
  }
  const { error } = await supabase
    .from("transactions")
    .update(patchAoMarcarPago({ date: tx.date, type: tx.type, repasse_id: tx.repasse_id }, hojeIso))
    .eq("id", tx.id);
  return error ? { error: mensagem(error) } : {};
}
