import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves, useLista } from "@/hooks/useLista";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { Metrica, MetricEntry } from "../lib/tipos";
import { COLUNAS_REGISTRO, useCronometro } from "./useCronometro";

const ERRO = "Não deu para salvar. Tente de novo.";

type Edicao = Partial<Pick<MetricEntry, "started_at" | "ended_at" | "value">>;

const porInicio = (a: MetricEntry, b: MetricEntry) =>
  a.day.localeCompare(b.day) || (a.started_at ?? a.created_at).localeCompare(b.started_at ?? b.created_at);

// Registros de Métricas com `day` no intervalo. O dia de uma sessão é posto pelo banco a partir do início.
export function useRegistros({ de, ate }: { de: string; ate: string }) {
  const { user } = useAuth();
  const { rodando, versao, recarregar: recarregarCronometro } = useCronometro();
  const [registros, ref, mudar] = useLista<MetricEntry>();
  const [loading, setLoading] = useState(true);
  const pedido = useRef(0);
  const chave = useRef("");
  // O intervalo de agora (não o do desenho em que `lancar` foi chamado).
  const faixa = useRef({ de, ate });
  useEffect(() => {
    faixa.current = { de, ate };
  }, [de, ate]);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    const minha = `${de}|${ate}`;
    if (chave.current !== minha) setLoading(true);
    const { data, error } = await supabase
      .from("metric_entries")
      .select(COLUNAS_REGISTRO)
      .gte("day", de)
      .lte("day", ate)
      .order("day")
      .order("started_at");
    if (meu !== pedido.current) return;
    if (error) toast.error("Não deu para carregar os registros.");
    else {
      chave.current = minha;
      mudar(() => (data ?? []) as MetricEntry[]);
    }
    setLoading(false);
  }, [de, ate, mudar]);

  // Relê quando o intervalo ou o cronômetro muda (sessão iniciada, parada, apagada).
  useEffect(() => {
    void recarregar();
  }, [recarregar, versao]);

  const dentro = (dia: string) => dia >= faixa.current.de && dia <= faixa.current.ate;

  const lancar = async (n: { metric: Metrica; day: string; value: number }): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const { data, error } = await supabase.from("metric_entries").insert({ metric: n.metric, day: n.day, value: n.value }).select(COLUNAS_REGISTRO).single();
    if (error || !data) {
      toast.error(ERRO);
      return false;
    }
    const novo = data as MetricEntry;
    if (dentro(novo.day)) mudar((l) => [...l.filter((r) => r.id !== novo.id), novo].sort(porInicio));
    return true;
  };

  const editar = async (id: string, patch: Edicao): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((r) => r.id === id);
    if (!antes) return false;
    const desfazer = soAsChaves(antes, Object.keys(patch));
    mudar((l) => l.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const { data, error } = await supabase.from("metric_entries").update(patch).eq("id", id).select(COLUNAS_REGISTRO).single();
    if (error) {
      mudar((l) => l.map((r) => (r.id === id ? { ...r, ...desfazer } : r)));
      toast.error(ERRO);
      return false;
    }
    // O banco pode ter mudado o dia (início novo): vale o que ele devolveu.
    const gravado = data as MetricEntry | null;
    if (gravado) mudar((l) => (dentro(gravado.day) ? l.map((r) => (r.id === id ? gravado : r)) : l.filter((r) => r.id !== id)));
    if (rodando?.id === id) await recarregarCronometro();
    return true;
  };

  const apagar = async (id: string): Promise<void> => {
    if (!requireUser(user?.id)) return;
    const antes = ref.current.find((r) => r.id === id);
    if (!antes) return;
    mudar((l) => l.filter((r) => r.id !== id));
    const { error } = await supabase.from("metric_entries").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((r) => r.id === id) ? l : [...l, antes].sort(porInicio)));
      toast.error(ERRO);
      return;
    }
    if (rodando?.id === id) await recarregarCronometro();
  };

  return { registros, loading, lancar, editar, apagar, recarregar };
}
