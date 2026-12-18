import { supabase } from "@/integrations/supabase/client";
import { acharPagamento, descricaoPagamento, type Fatura, type PagamentoFatura } from "@/modules/financas/lib/faturas";

// Desfazer o pagamento de uma fatura paga. Com o lançamento "Pagamento Fatura" (pago pelo app): o RPC de
// sempre, que reabre as compras do ciclo e apaga o lançamento, devolvendo o dinheiro à conta. Sem ele (a
// fatura foi marcada como paga fora do app): só volta as compras do ciclo a pendente.
export const desfazerPagamento = async ({
  cartao,
  fatura,
  pagamentos,
}: {
  cartao: { id: string; name: string };
  fatura: Fatura;
  pagamentos: PagamentoFatura[];
}): Promise<{ error: unknown }> => {
  if (acharPagamento(pagamentos, cartao.name, fatura.fechamento)) {
    const { error } = await supabase.rpc("undo_card_invoice_payment", {
      p_card_id: cartao.id,
      p_cycle_start: fatura.inicio,
      p_cycle_end: fatura.fim,
      p_payment_description: descricaoPagamento(cartao.name, fatura.fechamento),
    });
    return { error };
  }
  const { error } = await supabase
    .from("transactions")
    .update({ status: "pending" })
    .eq("card_id", cartao.id)
    .eq("type", "expense")
    .gte("date", fatura.inicio)
    .lte("date", fatura.fim);
  return { error };
};
