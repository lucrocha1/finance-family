import { useCallback, useEffect, useRef, useState } from "react";
import { startOfDay, subDays } from "date-fns";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { ChecklistItem, Task } from "../lib/tipos";

const ERRO = "Não deu para salvar. Tente de novo.";
const JANELA_DIAS = 14;
const LOTE_IDS = 150;

export type NovaTarefa = { title: string; area_id?: string | null; project_id?: string | null };
type Opcoes = { projectId?: string };

const inicioDaJanela = () => startOfDay(subDays(new Date(), JANELA_DIAS)).toISOString();

const agrupar = (itens: ChecklistItem[]) => {
  const mapa = new Map<string, ChecklistItem[]>();
  for (const i of itens) mapa.set(i.task_id, [...(mapa.get(i.task_id) ?? []), i]);
  for (const lista of mapa.values()) lista.sort((a, b) => a.position - b.position);
  return mapa;
};

async function lerChecklist(ids: string[]): Promise<{ data: ChecklistItem[]; error: unknown }> {
  const data: ChecklistItem[] = [];
  for (let i = 0; i < ids.length; i += LOTE_IDS) {
    const parte = ids.slice(i, i + LOTE_IDS);
    const r = await fetchAllRows<ChecklistItem>((from, to) =>
      supabase.from("task_checklist_items").select("*").in("task_id", parte).order("position").order("id").range(from, to),
    );
    if (r.error) return { data, error: r.error };
    data.push(...r.data);
  }
  return { data, error: null };
}

export function useTarefas(opcoes: Opcoes = {}) {
  const { projectId } = opcoes;
  const { user } = useAuth();
  const [tarefas, setTarefas] = useState<Task[]>([]);
  const [itens, setItens] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const tarefasRef = useRef(tarefas);
  tarefasRef.current = tarefas;
  const itensRef = useRef(itens);
  itensRef.current = itens;

  const recarregar = useCallback(async () => {
    const t = await fetchAllRows<Task>((from, to) => {
      let q = supabase.from("tasks").select("*");
      q = projectId
        ? q.eq("project_id", projectId)
        : q.or(`status.in.(a_fazer,fazendo),completed_at.gte.${inicioDaJanela()}`);
      return q.order("created_at").order("id").range(from, to);
    });
    if (t.error) {
      toast.error("Não deu para carregar as tarefas.");
      setLoading(false);
      return;
    }
    const c = await lerChecklist(t.data.map((x) => x.id));
    if (c.error) toast.error("Não deu para carregar os itens das tarefas.");
    setTarefas(t.data);
    setItens(c.data);
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = async (n: NovaTarefa): Promise<Task | null> => {
    if (!requireUser(user?.id)) return null;
    const { data, error } = await supabase
      .from("tasks")
      .insert({ title: n.title, area_id: n.area_id ?? null, project_id: n.project_id ?? projectId ?? null })
      .select("*")
      .single();
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    setTarefas((atual) => [...atual, data as Task]);
    return data as Task;
  };

  const atualizar = async (id: string, patch: Partial<Task>) => {
    if (!requireUser(user?.id)) return;
    const antes = tarefasRef.current;
    const atual = antes.find((t) => t.id === id);
    setTarefas((lista) => lista.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    const { error } = await supabase.from("tasks").update(patch).eq("id", id);
    if (error) {
      setTarefas((lista) => lista.map((t) => (t.id === id ? (antes.find((x) => x.id === id) ?? t) : t)));
      toast.error(ERRO);
      return;
    }
    // O banco criou ou apagou a próxima ocorrência de uma tarefa que se repete.
    if (patch.status !== undefined && atual?.repeat_every) await recarregar();
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = tarefasRef.current;
    const itensAntes = itensRef.current;
    setTarefas((lista) => lista.filter((t) => t.id !== id));
    setItens((lista) => lista.filter((i) => i.task_id !== id));
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) {
      setTarefas(antes);
      setItens(itensAntes);
      toast.error(ERRO);
    }
  };

  // Para "Ver todas as feitas": as fechadas de antes da janela de 14 dias.
  const carregarFechadasAntigas = async () => {
    const t = await fetchAllRows<Task>((from, to) => {
      let q = supabase.from("tasks").select("*").in("status", ["feito", "cancelado"]).lt("completed_at", inicioDaJanela());
      if (projectId) q = q.eq("project_id", projectId);
      return q.order("created_at").order("id").range(from, to);
    });
    if (t.error) {
      toast.error("Não deu para carregar as tarefas.");
      return;
    }
    const conhecidas = new Set(tarefasRef.current.map((x) => x.id));
    const novas = t.data.filter((x) => !conhecidas.has(x.id));
    if (novas.length === 0) return;
    const c = await lerChecklist(novas.map((x) => x.id));
    setTarefas((lista) => [...lista, ...novas]);
    setItens((lista) => [...lista, ...c.data]);
  };

  const adicionarItem = async (taskId: string, content: string) => {
    if (!requireUser(user?.id)) return;
    const position = itensRef.current.filter((i) => i.task_id === taskId).reduce((m, i) => Math.max(m, i.position), -1) + 1;
    const { data, error } = await supabase
      .from("task_checklist_items")
      .insert({ task_id: taskId, content, position })
      .select("*")
      .single();
    if (error || !data) {
      toast.error(ERRO);
      return;
    }
    setItens((lista) => [...lista, data as ChecklistItem]);
  };

  const atualizarItem = async (id: string, patch: Partial<Pick<ChecklistItem, "content" | "done">>) => {
    if (!requireUser(user?.id)) return;
    const antes = itensRef.current;
    setItens((lista) => lista.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    const { error } = await supabase.from("task_checklist_items").update(patch).eq("id", id);
    if (error) {
      setItens(antes);
      toast.error(ERRO);
    }
  };

  // Troca a posição do item com a do vizinho (cima = posição menor).
  const moverItem = async (id: string, direcao: "cima" | "baixo") => {
    if (!requireUser(user?.id)) return;
    const antes = itensRef.current;
    const item = antes.find((i) => i.id === id);
    if (!item) return;
    const irmaos = antes.filter((i) => i.task_id === item.task_id).sort((a, b) => a.position - b.position);
    const idx = irmaos.findIndex((i) => i.id === id);
    const vizinho = irmaos[direcao === "cima" ? idx - 1 : idx + 1];
    if (!vizinho) return;
    setItens((lista) =>
      lista.map((i) => (i.id === item.id ? { ...i, position: vizinho.position } : i.id === vizinho.id ? { ...i, position: item.position } : i)),
    );
    const [a, b] = await Promise.all([
      supabase.from("task_checklist_items").update({ position: vizinho.position }).eq("id", item.id),
      supabase.from("task_checklist_items").update({ position: item.position }).eq("id", vizinho.id),
    ]);
    if (a.error || b.error) {
      setItens(antes);
      toast.error(ERRO);
    }
  };

  const removerItem = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = itensRef.current;
    setItens((lista) => lista.filter((i) => i.id !== id));
    const { error } = await supabase.from("task_checklist_items").delete().eq("id", id);
    if (error) {
      setItens(antes);
      toast.error(ERRO);
    }
  };

  const checklist = agrupar(itens);

  return {
    tarefas, checklist, loading, criar, atualizar, apagar, carregarFechadasAntigas,
    adicionarItem, atualizarItem, moverItem, removerItem, recarregar,
  };
}
