import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { FotoValor, Investimento, Movimento, PontoValor, Recorrencia, TipoInvestimento } from "@/modules/financas/lib/carteira";
import { runRecurrences } from "@/modules/financas/lib/invest";
import type { PlannedItemRow } from "@/modules/financas/lib/plannedItems";

// Tudo o que as telas de Investimentos leem: investimentos, movimentos, pontos de valor, fotos diárias (o começo
// tracejado do gráfico), regras de aporte recorrente, contas e planejados. Movimentos, pontos e fotos em páginas
// (o PostgREST corta em 1000 linhas). Sem a tabela de pontos (migration ainda não aplicada), o resto carrega e
// `semPontos` avisa a tela.

const TIPOS: TipoInvestimento[] = ["stocks", "crypto", "fixed_income", "fund", "savings", "real_estate", "other"];
type Linha = Record<string, unknown>;
type Pagina<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const num = (v: unknown) => Number(v ?? 0) || 0;
const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export const paraInvestimento = (r: Linha): Investimento => ({
  id: String(r.id ?? ""),
  name: String(r.name ?? "Investimento"),
  type: TIPOS.includes(r.type as TipoInvestimento) ? (r.type as TipoInvestimento) : "other",
  institution: texto(r.institution),
  notes: texto(r.notes),
  target_value: r.target_value === null || r.target_value === undefined ? null : num(r.target_value),
  target_date: texto(r.target_date),
  created_at: String(r.created_at ?? ""),
  amount_invested: num(r.amount_invested),
  current_value: num(r.current_value),
  unrealized_pnl: num(r.unrealized_pnl),
  realized_gain_total: num(r.realized_gain_total),
});

const descricaoDa = (t: unknown) => {
  const linha = Array.isArray(t) ? t[0] : t;
  return linha && typeof linha === "object" ? texto((linha as Linha).description) : null;
};

export const paraMovimento = (r: Linha): Movimento => ({
  id: String(r.id ?? ""),
  investment_id: String(r.investment_id ?? ""),
  kind: r.kind === "resgate" || r.kind === "abertura" ? r.kind : "aporte",
  amount: num(r.amount),
  invested_delta: num(r.invested_delta),
  realized_gain: num(r.realized_gain),
  date: String(r.date ?? ""),
  consolidated: Boolean(r.consolidated),
  // Antes da migration não existe consolidado_em: a hora do registro serve.
  consolidado_em: texto(r.consolidado_em) ?? texto(r.created_at),
  transaction_id: texto(r.transaction_id),
  account_id: texto(r.account_id),
  descricao: descricaoDa(r.transactions),
});

export const paraPonto = (r: Linha): PontoValor => ({
  id: String(r.id ?? ""),
  investment_id: String(r.investment_id ?? ""),
  valor_em: String(r.valor_em ?? ""),
  valor: num(r.valor),
  origem: r.origem === "abertura" || r.origem === "resgate" ? r.origem : "manual",
  updated_at: String(r.updated_at ?? ""),
  transaction_id: texto(r.transaction_id),
});

export const paraFoto = (r: Linha): FotoValor => ({
  investment_id: String(r.investment_id ?? ""),
  snapshot_date: String(r.snapshot_date ?? ""),
  value: num(r.value),
});

const paraRecorrencia = (r: Linha): Recorrencia => ({
  id: String(r.id ?? ""),
  investment_id: String(r.investment_id ?? ""),
  account_id: String(r.account_id ?? ""),
  amount: num(r.amount),
  day: num(r.day),
  end_date: texto(r.end_date),
  active: Boolean(r.active),
  last_run: texto(r.last_run),
});

export const useInvestimentos = (userId: string | undefined) => {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [semPontos, setSemPontos] = useState(false);
  const [investimentos, setInvestimentos] = useState<Investimento[]>([]);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [pontos, setPontos] = useState<PontoValor[]>([]);
  const [fotos, setFotos] = useState<FotoValor[]>([]);
  const [recorrencias, setRecorrencias] = useState<Recorrencia[]>([]);
  const [contas, setContas] = useState<{ id: string; name: string }[]>([]);
  const [planejados, setPlanejados] = useState<PlannedItemRow[]>([]);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    // Dispara os aportes recorrentes vencidos antes de ler (o app faz isso ao abrir a tela).
    await runRecurrences();
    const [invRes, movRes, pontosRes, fotosRes, recRes, contasRes, planRes] = await Promise.all([
      supabase.from("investments").select("*").order("created_at", { ascending: false }),
      fetchAllRows<Linha>((from, to) =>
        supabase.from("investment_movements").select("*, transactions ( description )").order("date").order("id").range(from, to) as unknown as Pagina<Linha>,
      ),
      fetchAllRows<Linha>((from, to) =>
        supabase
          .from("investment_values")
          .select("id, investment_id, valor_em, valor, origem, updated_at, transaction_id")
          .order("valor_em")
          .order("id")
          .range(from, to) as unknown as Pagina<Linha>,
      ),
      fetchAllRows<Linha>((from, to) =>
        supabase.from("investment_snapshots").select("investment_id, snapshot_date, value").order("snapshot_date").order("id").range(from, to) as unknown as Pagina<Linha>,
      ),
      supabase.from("investment_recurrences").select("id, investment_id, account_id, amount, day, end_date, active, last_run").eq("active", true),
      supabase.from("accounts").select("id, name").order("name", { ascending: true }),
      supabase.from("planned_items").select("*").eq("kind", "investment").order("created_at", { ascending: false }),
    ]);

    if (invRes.error || movRes.error) {
      setErro(true);
      setCarregando(false);
      return;
    }
    setErro(false);
    setInvestimentos(((invRes.data as Linha[] | null) ?? []).map(paraInvestimento));
    setMovimentos(movRes.data.map(paraMovimento));
    setSemPontos(Boolean(pontosRes.error));
    setPontos(pontosRes.error ? [] : pontosRes.data.map(paraPonto));
    setFotos(fotosRes.error ? [] : fotosRes.data.map(paraFoto));
    setRecorrencias(((recRes.data as Linha[] | null) ?? []).map(paraRecorrencia));
    setContas((contasRes.data as { id: string; name: string }[] | null) ?? []);
    setPlanejados((planRes.data as PlannedItemRow[] | null) ?? []);
    setCarregando(false);
  }, [userId]);

  useEffect(() => {
    setCarregando(true);
    void recarregar();
  }, [recarregar]);

  const mudarRecorrencia = async (id: string, campos: Record<string, unknown>, falha: string): Promise<boolean> => {
    if (!requireUser(userId)) return false;
    const { error } = await supabase.from("investment_recurrences").update(campos).eq("id", id);
    if (error) {
      toast.error(falha);
      return false;
    }
    await recarregar();
    return true;
  };

  const pararRecorrencia = (id: string) => mudarRecorrencia(id, { active: false }, "Não foi possível parar o aporte recorrente");
  const editarRecorrencia = (id: string, campos: { amount: number; day: number; account_id: string }) =>
    mudarRecorrencia(id, campos, "Não foi possível salvar o aporte recorrente");

  return { carregando, erro, semPontos, investimentos, movimentos, pontos, fotos, recorrencias, contas, planejados, recarregar, pararRecorrencia, editarRecorrencia };
};
