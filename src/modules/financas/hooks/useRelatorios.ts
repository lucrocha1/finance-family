// O que os Relatórios leem: as receitas e despesas do período (em páginas: um ano passa fácil de 1.000 linhas, o
// limite de uma leitura do PostgREST) e os pagamentos de dívida (ficam fora). A RLS isola por usuário.
import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { intervaloDoPeriodo, type DadosRelatorios, type LancamentoRel, type Periodo } from "@/modules/financas/lib/relatorios";

type Linha = Record<string, unknown>;

const COLUNAS =
  "id, type, amount, date, status, card_id, description, is_invoice_payment, category_id, repasse_id, is_recurring, recurrence_parent_id, installment_group_id, installment_total, categories(id, name)";

const VAZIO: DadosRelatorios = { lancamentos: [], pagamentosDeDivida: [] };

const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const booleano = (v: unknown) => (typeof v === "boolean" ? v : null);

const paraLancamento = (r: Linha): LancamentoRel => {
  const categoria = Array.isArray(r.categories) ? r.categories[0] : r.categories;
  return {
    id: String(r.id),
    type: String(r.type ?? ""),
    amount: Number(r.amount ?? 0),
    date: String(r.date ?? "").slice(0, 10),
    status: texto(r.status),
    card_id: texto(r.card_id),
    description: texto(r.description),
    is_invoice_payment: booleano(r.is_invoice_payment),
    category_id: texto(r.category_id),
    category_name: categoria && typeof categoria === "object" ? texto((categoria as Linha).name) : null,
    repasse_id: texto(r.repasse_id),
    is_recurring: booleano(r.is_recurring),
    recurrence_parent_id: texto(r.recurrence_parent_id),
    installment_group_id: texto(r.installment_group_id),
    installment_total: r.installment_total === null || r.installment_total === undefined ? null : Number(r.installment_total),
  };
};

export const useRelatorios = (userId: string | undefined, periodo: Periodo, hojeIso: string) => {
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState(false);
  const [dados, setDados] = useState<DadosRelatorios>(VAZIO);
  const [periodoDosDados, setPeriodoDosDados] = useState<Periodo | null>(null);
  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    const este = ++pedido.current;
    setAtualizando(true);
    const { inicio, fim } = intervaloDoPeriodo(periodo, hojeIso);
    const [transacoes, dividas] = await Promise.all([
      fetchAllRows<Linha>((from, to) =>
        supabase
          .from("transactions")
          .select(COLUNAS)
          .in("type", ["income", "expense"])
          .gte("date", inicio)
          .lte("date", fim)
          .order("date", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to) as unknown as PromiseLike<{ data: Linha[] | null; error: unknown }>,
      ),
      supabase.from("debt_payments").select("transaction_id").not("transaction_id", "is", null),
    ]);
    if (este !== pedido.current) return;
    if (transacoes.error || dividas.error) {
      setErro(true);
      setCarregando(false);
      setAtualizando(false);
      return;
    }
    setDados({
      lancamentos: transacoes.data.map(paraLancamento),
      pagamentosDeDivida: ((dividas.data as Linha[] | null) ?? []).map((x) => String(x.transaction_id)),
    });
    setPeriodoDosDados(periodo);
    setErro(false);
    setCarregando(false);
    setAtualizando(false);
  }, [userId, periodo, hojeIso]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  return { carregando, atualizando, erro, dados, periodoDosDados, recarregar };
};
