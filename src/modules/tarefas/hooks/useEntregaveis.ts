import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { compararEntregaveis as porPosicao } from "../lib/projetos";
import type { Deliverable } from "../lib/tipos";
import { soAsChaves, useLista } from "@/hooks/useLista";

const ERRO = "Não deu para salvar. Tente de novo.";
const COLUNAS = "id, project_id, name, due_date, position, created_at";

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

  // Troca de lugar com o vizinho do mesmo projeto e renumera os irmãos 0..n-1 (o que também desfaz empates
  // antigos); grava só as linhas cuja position mudou. Se uma gravação falhar, volta todas e relê.
  const mover = async (id: string, direcao: "cima" | "baixo") => {
    if (!requireUser(user?.id)) return;
    const atual = ref.current.find((e) => e.id === id);
    if (!atual) return;
    const irmaos = ref.current.filter((e) => e.project_id === atual.project_id).sort(porPosicao);
    const i = irmaos.findIndex((e) => e.id === id);
    const j = direcao === "cima" ? i - 1 : i + 1;
    if (!irmaos[j]) return;
    const nova = [...irmaos];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    const mudaram = nova.flatMap((e, posicao) => (e.position !== posicao ? [{ id: e.id, de: e.position, para: posicao }] : []));
    const aplicar = (campo: "de" | "para") => {
      const posicoes = new Map(mudaram.map((m) => [m.id, m[campo]]));
      mudar((l) => l.map((e) => (posicoes.has(e.id) ? { ...e, position: posicoes.get(e.id)! } : e)).sort(porPosicao));
    };
    aplicar("para");
    const resultados = await Promise.all(mudaram.map((m) => supabase.from("deliverables").update({ position: m.para }).eq("id", m.id)));
    if (resultados.some((r) => r.error)) {
      // Volta as posições antes de reler; se a releitura falhar, a tela não fica com a troca.
      aplicar("de");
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
