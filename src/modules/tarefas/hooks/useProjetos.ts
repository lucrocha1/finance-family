import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Project, ProjectStatus, Task } from "../lib/tipos";
import { soAsChaves, useLista } from "@/hooks/useLista";

const ERRO = "Não deu para salvar. Tente de novo.";

export type NovoProjeto = {
  name: string;
  area_id: string;
  status: ProjectStatus;
  due_date: string | null;
  description: string | null;
};

const porCriacao = (a: Project, b: Project) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

export function useProjetos() {
  const { user } = useAuth();
  const [projetos, projetosRef, mudar] = useLista<Project>();
  const [tarefasDeProjetos, tarefasRef, mudarTarefas] = useLista<Task>();
  const [loading, setLoading] = useState(true);

  const recarregar = useCallback(async () => {
    const [p, t] = await Promise.all([
      supabase.from("projects").select("*").order("created_at").order("id"),
      fetchAllRows<Task>((from, to) =>
        supabase.from("tasks").select("*").not("project_id", "is", null).order("created_at").order("id").range(from, to),
      ),
    ]);
    if (p.error || t.error) toast.error("Não deu para carregar os projetos.");
    else {
      mudar(() => (p.data ?? []) as Project[]);
      mudarTarefas(() => t.data);
    }
    setLoading(false);
  }, [mudar, mudarTarefas]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = async (novo: NovoProjeto): Promise<Project | null> => {
    if (!requireUser(user?.id)) return null;
    const { data, error } = await supabase.from("projects").insert(novo).select("*").single();
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    mudar((l) => [...l, data as Project]);
    return data as Project;
  };

  // Devolve se gravou (se não, o valor já voltou na tela e o aviso apareceu).
  const atualizar = async (id: string, patch: Partial<Project>): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = projetosRef.current.find((p) => p.id === id);
    if (!antes) return false;
    // O banco carimba completed_at ao concluir; na tela vale já.
    const local: Partial<Project> = { ...patch };
    if (patch.status !== undefined && (patch.status === "concluido") !== (antes.status === "concluido")) {
      local.completed_at = patch.status === "concluido" ? new Date().toISOString() : null;
    }
    mudar((l) => l.map((p) => (p.id === id ? { ...p, ...local } : p)));
    const { data, error } = await supabase.from("projects").update(patch).eq("id", id).select("*").single();
    if (error) {
      const volta = soAsChaves(antes, Object.keys(local));
      mudar((l) => l.map((p) => (p.id === id ? { ...p, ...volta } : p)));
      toast.error(ERRO);
      return false;
    }
    if (patch.status !== undefined && data) {
      const completed_at = (data as Project).completed_at;
      mudar((l) => l.map((p) => (p.id === id ? { ...p, completed_at } : p)));
    }
    return true;
  };

  // Conclui o projeto e cancela as tarefas abertas dele; devolve quantas foram canceladas.
  const concluir = async (id: string): Promise<number | null> => {
    if (!requireUser(user?.id)) return null;
    const { data, error } = await supabase.rpc("conclude_project", { p_project_id: id });
    if (error) {
      toast.error(ERRO);
      return null;
    }
    await recarregar();
    return typeof data === "number" ? data : 0;
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const projeto = projetosRef.current.find((p) => p.id === id);
    if (!projeto) return;
    const tarefas = tarefasRef.current.filter((t) => t.project_id === id);
    mudar((l) => l.filter((p) => p.id !== id));
    mudarTarefas((l) => l.filter((t) => t.project_id !== id));
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((p) => p.id === id) ? l : [...l, projeto].sort(porCriacao)));
      mudarTarefas((l) => [...l, ...tarefas.filter((t) => !l.some((x) => x.id === t.id))]);
      toast.error(ERRO);
    }
  };

  return { projetos, tarefasDeProjetos, loading, criar, atualizar, concluir, apagar, recarregar };
}
