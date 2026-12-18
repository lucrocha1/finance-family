import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { PagamentoFatura } from "@/modules/financas/lib/faturas";

// Leitura das compras de cartão para montar as faturas. A faixa mostra as faturas pagas dos últimos 12
// meses e as não pagas de qualquer data: lê tudo a partir de 13 meses atrás e, antes disso, só o que está
// pendente. Em páginas, porque o PostgREST corta em 1000 linhas.

// O corte é o dia 1º do mês de 13 meses atrás: a paga mais antiga da faixa fecha no mesmo mês de um ano
// antes (ou depois) e começa no mês anterior a ele. Com o dia de hoje, 31/03 menos 13 meses virava 03/03
// (fevereiro não tem 31) e as compras do começo dessa fatura ficavam de fora.
export const corteDasFaturas = (hojeIso: string) => {
  const [y, m] = hojeIso.split("-").map(Number);
  const corte = new Date(y, m - 1 - 13, 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${corte.getFullYear()}-${pad(corte.getMonth() + 1)}-01`;
};

export const lerComprasDosCartoes = async <T>(cardIds: string[], colunas: string, hojeIso: string): Promise<{ data: T[]; error: unknown }> => {
  if (cardIds.length === 0) return { data: [], error: null };
  const corte = corteDasFaturas(hojeIso);
  const [recentes, antigasPendentes] = await Promise.all([
    fetchAllRows<T>((from, to) =>
      supabase
        .from("transactions")
        .select(colunas)
        .eq("type", "expense")
        .in("card_id", cardIds)
        .gte("date", corte)
        .order("date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>,
    ),
    fetchAllRows<T>((from, to) =>
      supabase
        .from("transactions")
        .select(colunas)
        .eq("type", "expense")
        .in("card_id", cardIds)
        .lt("date", corte)
        .neq("status", "paid")
        .order("date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>,
    ),
  ]);
  return { data: [...recentes.data, ...antigasPendentes.data], error: recentes.error ?? antigasPendentes.error };
};

/**
 * Todos os lançamentos "Pagamento Fatura" (para o "paga em dd/mm" e para o desfazer), sem corte de data: um
 * pagamento antigo que ficasse de fora faria o desfazer achar que a fatura foi paga fora do app. São poucos
 * por mês. Procura pela descrição, que é como o desfazer acha o pagamento, e não pela coluna is_invoice_payment.
 */
export const lerPagamentosDeFatura = async (): Promise<{ data: PagamentoFatura[]; error: unknown }> =>
  fetchAllRows<PagamentoFatura>((from, to) =>
    supabase
      .from("transactions")
      .select("id, description, date")
      .is("card_id", null)
      .like("description", "Pagamento Fatura — %")
      .order("date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to) as unknown as PromiseLike<{ data: PagamentoFatura[] | null; error: unknown }>,
  );
