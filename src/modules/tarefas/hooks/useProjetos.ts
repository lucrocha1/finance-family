import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { Project, ProjectStatus, Task } from "../lib/tipos";

const ERRO = "Não deu para salvar. Tente de novo.";

export type NovoProjeto = {
  name: string;
  area_id: string;
  status: ProjectStatus;
  due_date: string | null;
  description: string | null;
};

export function useProjetos() {
  const { user } = useAuth();
  const [projetos, setProjetos] = useState<Project[]>([]);
  const [tarefasDeProjetos, setTarefasDeProjetos] = useState<Task[]>([]);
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
      setProjetos((p.data ?? []) as Project[]);
      setTarefasDeProjetos(t.data);
    }
    setLoading(false);
  }, []);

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
    setProjetos((atual) => [...atual, data as Project]);
    return data as Project;
  };

  const atualizar = async (id: string, patch: Partial<Project>) => {
    if (!requireUser(user?.id)) return;
    const antes = projetos;
    setProjetos((atual) => atual.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    const { error } = await supabase.from("projects").update(patch).eq("id", id);
    if (error) {
      setProjetos(antes);
      toast.error(ERRO);
    }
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
    const antes = projetos;
    setProjetos((atual) => atual.filter((p) => p.id !== id));
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) {
      setProjetos(antes);
      toast.error(ERRO);
    } else {
      setTarefasDeProjetos((atual) => atual.filter((t) => t.project_id !== id));
    }
  };

  return { projetos, tarefasDeProjetos, loading, criar, atualizar, concluir, apagar, recarregar };
}
