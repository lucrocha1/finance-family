// O que o Orçamento lê: categorias de despesa, limites, grupos, as despesas de 3 meses antes até o fim do mês visto
// (para o mês e a média), os pagamentos de dívida (ficam fora) e os compromissos da Agenda (abertos do mês e pagos
// fora do app). A RLS (user_id = auth.uid()) já isola tudo por usuário.
import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { somarDias, type Mes } from "@/modules/financas/lib/agenda";
import { janelaDasDespesas, type DadosOrcamento, type Despesa } from "@/modules/financas/lib/orcamento";

type Linha = Record<string, unknown>;

const VAZIO: DadosOrcamento = {
  categorias: [],
  limites: [],
  grupos: [],
  tetos: [],
  membros: [],
  despesas: [],
  pagamentosDeDivida: [],
  compromissosAbertos: [],
  compromissosForaDoApp: [],
};
const COLUNAS_DESPESA = "id, category_id, amount, date, status, card_id, description, is_invoice_payment, repasse_id";

const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const linhas = (r: { data: unknown }) => (r.data as Linha[] | null) ?? [];
const comValor = <T extends Linha>(xs: T[]) => xs.map((x) => ({ ...x, amount: Number(x.amount ?? 0) }));

const paraDespesa = (r: Linha): Despesa => ({
  id: String(r.id),
  category_id: texto(r.category_id),
  amount: Number(r.amount ?? 0),
  date: String(r.date ?? "").slice(0, 10),
  status: texto(r.status),
  card_id: texto(r.card_id),
  description: texto(r.description),
  is_invoice_payment: typeof r.is_invoice_payment === "boolean" ? r.is_invoice_payment : null,
  repasse_id: texto(r.repasse_id),
});

export const useOrcamento = (userId: string | undefined, mes: Mes) => {
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState(false);
  const [dados, setDados] = useState<DadosOrcamento>(VAZIO);
  const [mesDosDados, setMesDosDados] = useState<Mes | null>(null);
  const pedido = useRef(0);
  const { inicio, fim } = mes;

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    const este = ++pedido.current;
    setAtualizando(true);
    const janela = janelaDasDespesas({ inicio, fim });
    const [categorias, limites, grupos, tetos, membros, despesas, dividas, abertos, foraDoApp] = await Promise.all([
      supabase.from("categories").select("id, name").or("type.eq.expense,type.is.null").order("name", { ascending: true }),
      supabase.from("budgets").select("id, category_id, amount, month, year"),
      supabase.from("budget_groups").select("id, name").order("created_at", { ascending: true }),
      supabase.from("budget_group_limits").select("id, group_id, amount, month, year"),
      supabase.from("budget_group_categories").select("id, group_id, category_id, created_at"),
      fetchAllRows<Linha>((from, to) =>
        supabase
          .from("transactions")
          .select(COLUNAS_DESPESA)
          .eq("type", "expense")
          .gte("date", janela.inicio)
          .lte("date", janela.fim)
          .order("date", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to) as unknown as PromiseLike<{ data: Linha[] | null; error: unknown }>,
      ),
      supabase.from("debt_payments").select("transaction_id").not("transaction_id", "is", null),
      supabase
        .from("scheduled_payments")
        .select("category_id, amount, due_date")
        .eq("type", "payable")
        .not("is_paid", "is", true)
        .gte("due_date", inicio)
        .lte("due_date", fim),
      // Pagos fora do app: o dia é o de São Paulo, então a busca pega um dia a mais de cada lado e a regra filtra.
      supabase
        .from("scheduled_payments")
        .select("category_id, amount, paid_amount, paid_at")
        .eq("type", "payable")
        .eq("is_paid", true)
        .is("transaction_id", null)
        .gte("paid_at", `${somarDias(janela.inicio, -1)}T00:00:00Z`)
        .lte("paid_at", `${somarDias(janela.fim, 1)}T23:59:59Z`),
    ]);
    if (este !== pedido.current) return;

    const falhou = [categorias, limites, grupos, tetos, membros, despesas, dividas, abertos, foraDoApp].some((r) => r.error);
    if (falhou) {
      setErro(true);
      setCarregando(false);
      setAtualizando(false);
      return;
    }

    setDados({
      categorias: linhas(categorias).map((c) => ({ id: String(c.id), name: String(c.name ?? "") })),
      limites: comValor(linhas(limites)) as unknown as DadosOrcamento["limites"],
      grupos: linhas(grupos).map((g) => ({ id: String(g.id), name: String(g.name ?? "") })),
      tetos: comValor(linhas(tetos)) as unknown as DadosOrcamento["tetos"],
      membros: linhas(membros) as unknown as DadosOrcamento["membros"],
      despesas: despesas.data.map(paraDespesa),
      pagamentosDeDivida: linhas(dividas).map((x) => String(x.transaction_id)),
      compromissosAbertos: linhas(abertos).map((x) => ({ category_id: texto(x.category_id), amount: Number(x.amount ?? 0), due_date: String(x.due_date ?? "").slice(0, 10) })),
      compromissosForaDoApp: linhas(foraDoApp).map((x) => ({
        category_id: texto(x.category_id),
        amount: Number(x.amount ?? 0),
        paid_amount: x.paid_amount === null || x.paid_amount === undefined ? null : Number(x.paid_amount),
        paid_at: String(x.paid_at ?? ""),
      })),
    });
    setMesDosDados({ inicio, fim });
    setErro(false);
    setCarregando(false);
    setAtualizando(false);
  }, [userId, inicio, fim]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  return { carregando, atualizando, erro, dados, mesDosDados, recarregar };
};
