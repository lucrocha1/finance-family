import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { Area } from "../lib/tipos";

const ERRO = "Não deu para salvar. Tente de novo.";
const porPosicao = (a: Area, b: Area) => a.position - b.position;

export function useAreas() {
  const { user } = useAuth();
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);

  const recarregar = useCallback(async () => {
    const { data, error } = await supabase.from("areas").select("id, name, position").order("position").order("created_at");
    if (error) toast.error("Não deu para carregar as áreas.");
    else setAreas((data ?? []) as Area[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = async (name: string): Promise<Area | null> => {
    if (!requireUser(user?.id)) return null;
    const position = areas.reduce((m, a) => Math.max(m, a.position), -1) + 1;
    const { data, error } = await supabase.from("areas").insert({ name, position }).select("id, name, position").single();
    if (error || !data) {
      toast.error(error?.code === "23505" ? "Já existe uma área com esse nome." : ERRO);
      return null;
    }
    setAreas((atual) => [...atual, data as Area].sort(porPosicao));
    return data as Area;
  };

  const renomear = async (id: string, name: string) => {
    if (!requireUser(user?.id)) return;
    const antes = areas;
    setAreas((atual) => atual.map((a) => (a.id === id ? { ...a, name } : a)));
    const { error } = await supabase.from("areas").update({ name }).eq("id", id);
    if (error) {
      setAreas(antes);
      toast.error(error.code === "23505" ? "Já existe uma área com esse nome." : ERRO);
    }
  };

  const reordenar = async (ids: string[]) => {
    if (!requireUser(user?.id)) return;
    const antes = areas;
    const novas = ids.flatMap((id, position) => {
      const a = areas.find((x) => x.id === id);
      return a ? [{ ...a, position }] : [];
    });
    setAreas(novas);
    const resultados = await Promise.all(novas.map((a) => supabase.from("areas").update({ position: a.position }).eq("id", a.id)));
    if (resultados.some((r) => r.error)) {
      setAreas(antes);
      toast.error(ERRO);
    }
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = areas;
    setAreas((atual) => atual.filter((a) => a.id !== id));
    const { error } = await supabase.from("areas").delete().eq("id", id);
    if (error) {
      setAreas(antes);
      toast.error(ERRO);
    }
  };

  return { areas, loading, criar, renomear, reordenar, apagar };
}
