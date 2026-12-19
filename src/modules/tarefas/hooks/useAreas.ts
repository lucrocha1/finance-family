import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { Area } from "../lib/tipos";
import { useLista } from "@/hooks/useLista";

const ERRO = "Não deu para salvar. Tente de novo.";
const DUPLICADA = "Já existe uma área com esse nome.";
const porPosicao = (a: Area, b: Area) => a.position - b.position;

export function useAreas() {
  const { user } = useAuth();
  const [areas, areasRef, mudar] = useLista<Area>();
  const [loading, setLoading] = useState(true);

  const recarregar = useCallback(async () => {
    const { data, error } = await supabase.from("areas").select("id, name, position").order("position").order("created_at");
    if (error) toast.error("Não deu para carregar as áreas.");
    else mudar(() => (data ?? []) as Area[]);
    setLoading(false);
  }, [mudar]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = async (name: string): Promise<Area | null> => {
    if (!requireUser(user?.id)) return null;
    const position = areasRef.current.reduce((m, a) => Math.max(m, a.position), -1) + 1;
    const { data, error } = await supabase.from("areas").insert({ name, position }).select("id, name, position").single();
    if (error || !data) {
      toast.error(error?.code === "23505" ? DUPLICADA : ERRO);
      return null;
    }
    mudar((l) => [...l, data as Area].sort(porPosicao));
    return data as Area;
  };

  const renomear = async (id: string, name: string) => {
    if (!requireUser(user?.id)) return;
    const antes = areasRef.current.find((a) => a.id === id);
    if (!antes) return;
    mudar((l) => l.map((a) => (a.id === id ? { ...a, name } : a)));
    const { error } = await supabase.from("areas").update({ name }).eq("id", id);
    if (error) {
      mudar((l) => l.map((a) => (a.id === id ? { ...a, name: antes.name } : a)));
      toast.error(error.code === "23505" ? DUPLICADA : ERRO);
    }
  };

  // Várias linhas de uma vez: se alguma falhar, o banco pode ter ficado com parte da ordem; relê.
  const reordenar = async (ids: string[]) => {
    if (!requireUser(user?.id)) return;
    const novas = ids.flatMap((id, position) => {
      const a = areasRef.current.find((x) => x.id === id);
      return a ? [{ ...a, position }] : [];
    });
    mudar(() => novas);
    const resultados = await Promise.all(novas.map((a) => supabase.from("areas").update({ position: a.position }).eq("id", a.id)));
    if (resultados.some((r) => r.error)) {
      toast.error(ERRO);
      await recarregar();
    }
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = areasRef.current.find((a) => a.id === id);
    if (!antes) return;
    mudar((l) => l.filter((a) => a.id !== id));
    const { error } = await supabase.from("areas").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((a) => a.id === id) ? l : [...l, antes].sort(porPosicao)));
      toast.error(ERRO);
    }
  };

  return { areas, loading, criar, renomear, reordenar, apagar };
}
