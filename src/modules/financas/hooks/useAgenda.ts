// O que a Agenda lê: compromissos, transações pendentes sem cartão, dívidas ativas e as faturas dos cartões, mais as
// contas e categorias das janelas. O mês visto vem inteiro; o que está em aberto até hoje + 7 vem de todos os meses
// (Atrasados e Próximos 7 dias não dependem do mês). A RLS (user_id = auth.uid()) já isola tudo por usuário.
import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { lerComprasDosCartoes } from "@/modules/financas/components/cartoes/carga";
import { paraDivida } from "@/modules/financas/hooks/useDividas";
import { somarDias, type CartaoAgenda, type Compromisso, type DadosAgenda, type Mes, type Recorrencia, type TransacaoPendente } from "@/modules/financas/lib/agenda";
import { montarFaturas, type CompraFatura } from "@/modules/financas/lib/faturas";

type Linha = Record<string, unknown>;

const VAZIO: DadosAgenda = { compromissos: [], transacoes: [], dividas: [], cartoes: [], contas: [], categorias: [] };
const RECORRENCIAS: Recorrencia[] = ["once", "weekly", "monthly", "yearly"];
const COLUNAS_TX = "id, description, amount, date, type, transfer_direction, investment_id, account_id, repasse_id";
const COLUNAS_COMPRA = "id, card_id, amount, status, date";

const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const numero = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

export const paraCompromisso = (r: Linha): Compromisso => ({
  id: String(r.id),
  description: String(r.description ?? ""),
  amount: Number(r.amount ?? 0),
  due_date: String(r.due_date ?? "").slice(0, 10),
  type: r.type === "receivable" ? "receivable" : "payable",
  recurrence: RECORRENCIAS.includes(r.recurrence as Recorrencia) ? (r.recurrence as Recorrencia) : "once",
  recurrence_day: numero(r.recurrence_day),
  category_id: texto(r.category_id),
  is_paid: r.is_paid === true,
  paid_at: texto(r.paid_at),
  paid_amount: numero(r.paid_amount),
  transaction_id: texto(r.transaction_id),
  conta_id: null,
});

const paraTransacao = (r: Linha): TransacaoPendente => ({
  id: String(r.id),
  description: texto(r.description),
  amount: Number(r.amount ?? 0),
  date: String(r.date ?? "").slice(0, 10),
  type: String(r.type ?? ""),
  transfer_direction: texto(r.transfer_direction),
  investment_id: texto(r.investment_id),
  account_id: texto(r.account_id),
  repasse_id: texto(r.repasse_id),
});

const semRepetir = <T extends { id: string }>(listas: T[][]) => [...new Map(listas.flat().map((x) => [x.id, x])).values()];

const pendentesSemCartao = () => supabase.from("transactions").select(COLUNAS_TX).eq("status", "pending").is("card_id", null);

export const useAgenda = (userId: string | undefined, mes: Mes, hojeIso: string) => {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [dados, setDados] = useState<DadosAgenda>(VAZIO);
  const pedido = useRef(0);
  const { inicio, fim } = mes;

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    const este = ++pedido.current;
    const ate = somarDias(hojeIso, 7);
    const [mesRes, abertosRes, txMesRes, txAteRes, dividasRes, cartoesRes, contasRes, categoriasRes] = await Promise.all([
      supabase.from("scheduled_payments").select("*").gte("due_date", inicio).lte("due_date", fim),
      supabase.from("scheduled_payments").select("*").not("is_paid", "is", true).lte("due_date", ate),
      pendentesSemCartao().gte("date", inicio).lte("date", fim),
      pendentesSemCartao().lte("date", ate),
      supabase.from("debts").select("*").eq("status", "active"),
      supabase.from("cards").select("id, name, closing_day, due_day").order("name", { ascending: true }),
      supabase.from("accounts").select("id, name").order("name", { ascending: true }),
      supabase.from("categories").select("id, name, type").order("name", { ascending: true }),
    ]);
    if (este !== pedido.current) return;
    // Qualquer leitura que falhe é erro: sem as dívidas ou as faturas a tela diria "Nada atrasado" faltando conta.
    const falhou = [mesRes, abertosRes, txMesRes, txAteRes, dividasRes, cartoesRes, contasRes, categoriasRes].some((r) => r.error);
    if (falhou) {
      setErro(true);
      setCarregando(false);
      return;
    }

    const compromissos = semRepetir([(mesRes.data as Linha[] | null) ?? [], (abertosRes.data as Linha[] | null) ?? []].map((l) => l.map(paraCompromisso)));
    const idsTx = compromissos.map((c) => c.transaction_id).filter((id): id is string => id !== null);
    const cartoesLinhas = ((cartoesRes.data as Linha[] | null) ?? []).filter((c) => Number(c.closing_day) > 0 && Number(c.due_day) > 0);

    const [contasDosPagos, compras] = await Promise.all([
      idsTx.length > 0 ? supabase.from("transactions").select("id, account_id").in("id", idsTx) : Promise.resolve({ data: [] as Linha[] }),
      lerComprasDosCartoes<CompraFatura & { card_id: string }>(cartoesLinhas.map((c) => String(c.id)), COLUNAS_COMPRA, hojeIso),
    ]);
    if (este !== pedido.current) return;
    if (("error" in contasDosPagos && contasDosPagos.error) || compras.error) {
      setErro(true);
      setCarregando(false);
      return;
    }

    const contaDaTx = new Map(((contasDosPagos.data as Linha[] | null) ?? []).map((t) => [String(t.id), texto(t.account_id)]));
    const cartoes: CartaoAgenda[] = cartoesLinhas.map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ""),
      faturas: montarFaturas(
        Number(c.closing_day),
        Number(c.due_day),
        compras.data.filter((x) => x.card_id === c.id),
        hojeIso,
      ),
    }));

    setDados({
      compromissos: compromissos.map((c) => ({ ...c, conta_id: c.transaction_id ? (contaDaTx.get(c.transaction_id) ?? null) : null })),
      transacoes: semRepetir([(txMesRes.data as Linha[] | null) ?? [], (txAteRes.data as Linha[] | null) ?? []].map((l) => l.map(paraTransacao))),
      dividas: ((dividasRes.data as Linha[] | null) ?? []).map(paraDivida),
      cartoes,
      contas: (contasRes.data as { id: string; name: string }[] | null) ?? [],
      categorias: (categoriasRes.data as { id: string; name: string; type: string | null }[] | null) ?? [],
    });
    setErro(false);
    setCarregando(false);
  }, [userId, inicio, fim, hojeIso]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  return { carregando, erro, dados, recarregar };
};
