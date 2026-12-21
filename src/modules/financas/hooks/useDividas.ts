import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Divida, PagamentoDivida } from "@/modules/financas/lib/dividas";

// O que as telas de Dívidas leem. `debts` com select("*"): a coluna renegotiated_from pode não existir antes da
// migration, e aí vira null. Os pagamentos trazem a conta da transação ligada (nula quando foi "fora do app").

type Linha = Record<string, unknown>;
type Conta = { id: string; name: string };

const num = (v: unknown) => Number(v ?? 0) || 0;
const numOuNulo = (v: unknown) => (v === null || v === undefined || v === "" ? null : num(v));
const texto = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const umDe = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T => (opcoes.includes(v as T) ? (v as T) : padrao);

export const paraDivida = (r: Linha): Divida => ({
  id: String(r.id ?? ""),
  name: String(r.name ?? "Dívida"),
  description: texto(r.description),
  type: umDe(r.type, ["debt", "loan"] as const, "debt"),
  direction: umDe(r.direction, ["i_owe", "they_owe"] as const, "i_owe"),
  counterpart_name: texto(r.counterpart_name),
  counterpart_type: texto(r.counterpart_type) ?? "person",
  original_amount: num(r.original_amount),
  total_with_interest: numOuNulo(r.total_with_interest),
  iof_amount: numOuNulo(r.iof_amount),
  amount_paid: num(r.amount_paid),
  has_interest: Boolean(r.has_interest),
  interest_rate: numOuNulo(r.interest_rate),
  interest_type: r.interest_type === "monthly" || r.interest_type === "yearly" || r.interest_type === "total" ? r.interest_type : null,
  has_installments: Boolean(r.has_installments),
  total_installments: numOuNulo(r.total_installments),
  installments_paid: numOuNulo(r.installments_paid),
  installment_amount: numOuNulo(r.installment_amount),
  start_date: String(r.start_date ?? "").slice(0, 10),
  due_date: texto(r.due_date)?.slice(0, 10) ?? null,
  status: umDe(r.status, ["active", "paid_off", "renegotiated"] as const, "active"),
  priority: umDe(r.priority, ["low", "medium", "high", "urgent"] as const, "medium"),
  created_at: String(r.created_at ?? ""),
  renegotiated_from: texto(r.renegotiated_from),
});

const contaDa = (t: unknown) => {
  const linha = Array.isArray(t) ? t[0] : t;
  return linha && typeof linha === "object" ? texto((linha as Linha).account_id) : null;
};

const paraPagamento = (r: Linha): PagamentoDivida => ({
  id: String(r.id ?? ""),
  debt_id: String(r.debt_id ?? ""),
  amount: num(r.amount),
  date: String(r.date ?? "").slice(0, 10),
  installment_number: numOuNulo(r.installment_number),
  notes: texto(r.notes),
  transaction_id: texto(r.transaction_id),
  account_id: contaDa(r.transactions),
});

const lerDividas = () => supabase.from("debts").select("*").order("created_at", { ascending: false });
const lerContas = () => supabase.from("accounts").select("id, name").order("name", { ascending: true });

export const useDividas = (userId: string | undefined) => {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [dividas, setDividas] = useState<Divida[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    const [dividasRes, contasRes] = await Promise.all([lerDividas(), lerContas()]);
    if (dividasRes.error) {
      setErro(true);
      setCarregando(false);
      return;
    }
    setErro(false);
    setDividas(((dividasRes.data as Linha[] | null) ?? []).map(paraDivida));
    setContas((contasRes.data as Conta[] | null) ?? []);
    setCarregando(false);
  }, [userId]);

  useEffect(() => {
    setCarregando(true);
    void recarregar();
  }, [recarregar]);

  return { carregando, erro, dividas, contas, recarregar };
};

export const useDivida = (userId: string | undefined, id: string | undefined) => {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [divida, setDivida] = useState<Divida | null>(null);
  const [pagamentos, setPagamentos] = useState<PagamentoDivida[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [origem, setOrigem] = useState<Divida | null>(null);
  const [sucessora, setSucessora] = useState<Divida | null>(null);

  const recarregar = useCallback(async () => {
    if (!userId || !id) {
      setCarregando(false);
      return;
    }
    // Lê todas as dívidas (são poucas) para achar a renegociada de origem e a que nasceu desta, sem depender da
    // coluna nova num filtro.
    const [dividasRes, pagamentosRes, contasRes] = await Promise.all([
      lerDividas(),
      supabase.from("debt_payments").select("*, transactions ( account_id )").eq("debt_id", id).order("date", { ascending: false }),
      lerContas(),
    ]);
    if (dividasRes.error || pagamentosRes.error) {
      setErro(true);
      setCarregando(false);
      return;
    }
    const todas = ((dividasRes.data as Linha[] | null) ?? []).map(paraDivida);
    const esta = todas.find((d) => d.id === id) ?? null;
    setErro(false);
    setDivida(esta);
    setOrigem(esta?.renegotiated_from ? (todas.find((d) => d.id === esta.renegotiated_from) ?? null) : null);
    setSucessora(esta ? (todas.find((d) => d.renegotiated_from === esta.id) ?? null) : null);
    setPagamentos(((pagamentosRes.data as Linha[] | null) ?? []).map(paraPagamento));
    setContas((contasRes.data as Conta[] | null) ?? []);
    setCarregando(false);
  }, [userId, id]);

  useEffect(() => {
    setCarregando(true);
    void recarregar();
  }, [recarregar]);

  return { carregando, erro, divida, pagamentos, contas, origem, sucessora, recarregar };
};
