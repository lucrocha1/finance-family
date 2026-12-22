import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { paraDivida } from "@/modules/financas/hooks/useDividas";
import { paraFoto, paraInvestimento, paraMovimento, paraPonto } from "@/modules/financas/hooks/useInvestimentos";
import type { FotoValor, Investimento, Movimento, PontoValor } from "@/modules/financas/lib/carteira";
import type { Divida } from "@/modules/financas/lib/dividas";

// O que a tela Ferramentas lê: as dívidas, a carteira e o histórico dela (movimentos, pontos e fotos, em páginas).
// Só lê: não dispara os aportes recorrentes (a tela de Investimentos faz isso ao abrir).
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Leitura").

type Linha = Record<string, unknown>;
type Pagina<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const emPaginas = (tabela: string, colunas: string, ordem: string) =>
  fetchAllRows<Linha>((from, to) => supabase.from(tabela).select(colunas).order(ordem).order("id").range(from, to) as unknown as Pagina<Linha>);

export const useFerramentas = (userId: string | undefined) => {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [dividas, setDividas] = useState<Divida[]>([]);
  const [investimentos, setInvestimentos] = useState<Investimento[]>([]);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [pontos, setPontos] = useState<PontoValor[] | null>(null);
  const [fotos, setFotos] = useState<FotoValor[] | null>(null);
  const leitura = useRef(0);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setCarregando(false);
      return;
    }
    const minha = ++leitura.current;
    const [dividasRes, invRes, movRes, pontosRes, fotosRes] = await Promise.all([
      supabase.from("debts").select("*").order("created_at", { ascending: false }),
      supabase.from("investments").select("*").order("created_at", { ascending: false }),
      emPaginas("investment_movements", "*", "date"),
      emPaginas("investment_values", "id, investment_id, valor_em, valor, origem, updated_at, transaction_id", "valor_em"),
      emPaginas("investment_snapshots", "investment_id, snapshot_date, value", "snapshot_date"),
    ]);
    if (minha !== leitura.current) return;

    const falhou = Boolean(dividasRes.error || invRes.error || movRes.error);
    setErro(falhou);
    setDividas(falhou ? [] : ((dividasRes.data as Linha[] | null) ?? []).map(paraDivida));
    setInvestimentos(falhou ? [] : ((invRes.data as Linha[] | null) ?? []).map(paraInvestimento));
    setMovimentos(falhou ? [] : movRes.data.map(paraMovimento));
    setPontos(falhou || pontosRes.error ? null : pontosRes.data.map(paraPonto));
    setFotos(falhou || fotosRes.error ? null : fotosRes.data.map(paraFoto));
    setCarregando(false);
  }, [userId]);

  useEffect(() => {
    setCarregando(true);
    void recarregar();
  }, [recarregar]);

  return { carregando, erro, dividas, investimentos, movimentos, pontos, fotos, recarregar };
};
