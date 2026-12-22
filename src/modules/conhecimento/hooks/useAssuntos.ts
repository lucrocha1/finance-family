import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLista } from "@/hooks/useLista";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { Assunto } from "../lib/tipos";

const ERRO = "Não deu para salvar. Tente de novo.";
const ERRO_REPETIDO = "Já existe um assunto com esse nome.";
const COLUNAS = "id, name, position";

const repetido = (error: unknown) => (error as { code?: string } | null)?.code === "23505";

export function useAssuntos() {
  const { user } = useAuth();
  const [assuntos, ref, mudar] = useLista<Assunto>();
  const [lido, setLido] = useState(false);
  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    const { data, error } = await supabase.from("knowledge_subjects").select(COLUNAS).order("position").order("name");
    if (meu !== pedido.current) return;
    if (error) toast.error("Não deu para carregar os assuntos.");
    else mudar(() => (data ?? []) as Assunto[]);
    setLido(true);
  }, [mudar]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = useCallback(async (name: string): Promise<Assunto | null> => {
    if (!requireUser(user?.id)) return null;
    const position = ref.current.reduce((m, a) => Math.max(m, a.position), -1) + 1;
    const { data, error } = await supabase.from("knowledge_subjects").insert({ name, position }).select(COLUNAS).single();
    if (error || !data) {
      toast.error(repetido(error) ? ERRO_REPETIDO : ERRO);
      return null;
    }
    mudar((l) => [...l, data as Assunto]);
    return data as Assunto;
  }, [user?.id, ref, mudar]);

  const renomear = useCallback(async (id: string, name: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((a) => a.id === id);
    if (!antes) return false;
    mudar((l) => l.map((a) => (a.id === id ? { ...a, name } : a)));
    const { error } = await supabase.from("knowledge_subjects").update({ name }).eq("id", id);
    if (error) {
      mudar((l) => l.map((a) => (a.id === id ? { ...a, name: antes.name } : a)));
      toast.error(repetido(error) ? ERRO_REPETIDO : ERRO);
      return false;
    }
    return true;
  }, [user?.id, ref, mudar]);

  const apagar = useCallback(async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((a) => a.id === id);
    if (!antes) return false;
    mudar((l) => l.filter((a) => a.id !== id));
    const { error } = await supabase.from("knowledge_subjects").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((a) => a.id === id) ? l : [...l, antes].sort((a, b) => a.position - b.position)));
      toast.error(ERRO);
      return false;
    }
    return true;
  }, [user?.id, ref, mudar]);

  const reordenar = useCallback(async (ids: string[]): Promise<void> => {
    if (!requireUser(user?.id)) return;
    const antes = ref.current;
    const novos = ids.map((id, i) => ({ id, position: i }));
    mudar((l) => l.map((a) => ({ ...a, position: novos.find((n) => n.id === a.id)?.position ?? a.position })).sort((a, b) => a.position - b.position));
    const resultados = await Promise.all(novos.map((n) => supabase.from("knowledge_subjects").update({ position: n.position }).eq("id", n.id)));
    if (resultados.some((r) => r.error)) {
      mudar(() => antes);
      toast.error(ERRO);
    }
  }, [user?.id, ref, mudar]);

  return { assuntos, loading: !lido, criar, renomear, apagar, reordenar, recarregar };
}
