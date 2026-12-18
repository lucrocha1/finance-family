import { supabase } from "@/integrations/supabase/client";
import { acharPagamento, descricaoPagamento, type Fatura, type PagamentoFatura } from "@/modules/financas/lib/faturas";

// Desfazer o pagamento de uma fatura paga. Com o lançamento "Pagamento Fatura" (pago pelo app): o RPC de
// sempre, que reabre as compras do ciclo e apaga o lançamento, devolvendo o dinheiro à conta. Sem ele (a
// fatura foi marcada como paga fora do app): só volta as compras do ciclo a pendente.
// Se não acha o lançamento deste cartão mas há um pagamento do mesmo mês com um nome que não é de nenhum
// cartão atual (o cartão foi renomeado depois de pagar), não mexe em nada: voltar só as compras deixaria a
// conta debitada e a fatura a pagar de novo (devolve { ambiguo: true }).
export const desfazerPagamento = async ({
  cartao,
  fatura,
  pagamentos,
  nomesDosCartoes,
}: {
  cartao: { id: string; name: string };
  fatura: Fatura;
  pagamentos: PagamentoFatura[];
  /** Os nomes de todos os cartões de hoje. */
  nomesDosCartoes: string[];
}): Promise<{ error: unknown; ambiguo?: boolean }> => {
  const descricao = descricaoPagamento(cartao.name, fatura.fechamento);
  if (acharPagamento(pagamentos, cartao.name, fatura.fechamento)) {
    const { error } = await supabase.rpc("undo_card_invoice_payment", {
      p_card_id: cartao.id,
      p_cycle_start: fatura.inicio,
      p_cycle_end: fatura.fim,
      p_payment_description: descricao,
    });
    return { error };
  }
  const doMes = descricao.slice(descricao.lastIndexOf(" ("));
  const deCartaoQueNaoExiste = pagamentos.some((p) => {
    const d = p.description ?? "";
    if (!d.endsWith(doMes)) return false;
    const nome = d.slice("Pagamento Fatura — ".length, d.length - doMes.length);
    return !nomesDosCartoes.includes(nome);
  });
  if (deCartaoQueNaoExiste) return { error: null, ambiguo: true };
  const { error } = await supabase
    .from("transactions")
    .update({ status: "pending" })
    .eq("card_id", cartao.id)
    .eq("type", "expense")
    .gte("date", fatura.inicio)
    .lte("date", fatura.fim);
  return { error };
};
