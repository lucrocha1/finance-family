import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { Deliverable } from "../lib/tipos";
import { soAsChaves, useLista } from "./useLista";

const ERRO = "Não deu para salvar. Tente de novo.";
const COLUNAS = "id, project_id, name, due_date, position, created_at";
const porPosicao = (a: Deliverable, b: Deliverable) => a.position - b.position || a.created_at.localeCompare(b.created_at);

// Sem projectId: todos os entregáveis do usuário (para mostrar o nome na tarefa). Com: só os do projeto.
export function useEntregaveis(opcoes: { projectId?: string } = {}) {
  const { projectId } = opcoes;
  const { user } = useAuth();
  const [entregaveis, ref, mudar] = useLista<Deliverable>();
  const [loading, setLoading] = useState(true);

  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    let q = supabase.from("deliverables").select(COLUNAS);
    if (projectId) q = q.eq("project_id", projectId);
    const { data, error } = await q.order("position").order("created_at");
    if (meu !== pedido.current) return;
    if (error) toast.error("Não deu para carregar os entregáveis.");
    else mudar(() => (data ?? []) as Deliverable[]);
    setLoading(false);
  }, [projectId, mudar]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = async (projeto: string, name: string, due_date?: string | null): Promise<Deliverable | null> => {
    if (!requireUser(user?.id)) return null;
    const position = ref.current.filter((e) => e.project_id === projeto).reduce((m, e) => Math.max(m, e.position), -1) + 1;
    const { data, error } = await supabase.from("deliverables").insert({ project_id: projeto, name, position, ...(due_date ? { due_date } : {}) }).select(COLUNAS).single();
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    mudar((l) => [...l, data as Deliverable].sort(porPosicao));
    return data as Deliverable;
  };

  const atualizar = async (id: string, patch: Partial<Pick<Deliverable, "name" | "due_date">>): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((e) => e.id === id);
    if (!antes) return false;
    const desfazer = soAsChaves(antes, Object.keys(patch));
    mudar((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    const { error } = await supabase.from("deliverables").update(patch).eq("id", id);
    if (error) {
      mudar((l) => l.map((e) => (e.id === id ? { ...e, ...desfazer } : e)));
      toast.error(ERRO);
      return false;
    }
    return true;
  };

  // Troca a position com o vizinho do mesmo projeto; se uma gravação falhar, relê.
  const mover = async (id: string, direcao: "cima" | "baixo") => {
    if (!requireUser(user?.id)) return;
    const atual = ref.current.find((e) => e.id === id);
    if (!atual) return;
    const irmaos = ref.current.filter((e) => e.project_id === atual.project_id).sort(porPosicao);
    const i = irmaos.findIndex((e) => e.id === id);
    const vizinho = irmaos[direcao === "cima" ? i - 1 : i + 1];
    if (!vizinho) return;
    mudar((l) =>
      l
        .map((e) => (e.id === atual.id ? { ...e, position: vizinho.position } : e.id === vizinho.id ? { ...e, position: atual.position } : e))
        .sort(porPosicao),
    );
    const resultados = await Promise.all([
      supabase.from("deliverables").update({ position: vizinho.position }).eq("id", atual.id),
      supabase.from("deliverables").update({ position: atual.position }).eq("id", vizinho.id),
    ]);
    if (resultados.some((r) => r.error)) {
      // Volta as duas posições antes de reler; se a releitura falhar, a tela não fica com a troca.
      mudar((l) =>
        l
          .map((e) => (e.id === atual.id ? { ...e, position: atual.position } : e.id === vizinho.id ? { ...e, position: vizinho.position } : e))
          .sort(porPosicao),
      );
      toast.error(ERRO);
      await recarregar();
    }
  };

  const apagar = async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((e) => e.id === id);
    if (!antes) return false;
    mudar((l) => l.filter((e) => e.id !== id));
    const { error } = await supabase.from("deliverables").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((e) => e.id === id) ? l : [...l, antes].sort(porPosicao)));
      toast.error(ERRO);
      return false;
    }
    return true;
  };

  return { entregaveis, loading, criar, atualizar, mover, apagar, recarregar };
}
