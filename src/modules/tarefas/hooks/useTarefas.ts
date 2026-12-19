import { useCallback, useEffect, useRef, useState } from "react";
import { startOfDay, subDays } from "date-fns";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import type { ChecklistItem, Task, TaskStatus } from "../lib/tipos";
import { soAsChaves, useLista } from "@/hooks/useLista";

const ERRO = "Não deu para salvar. Tente de novo.";
const JANELA_DIAS = 14;
const LOTE_IDS = 150;

export type NovaTarefa = { title: string; area_id?: string | null; project_id?: string | null; deliverable_id?: string | null };
type Opcoes = { projectId?: string };

const inicioDaJanela = () => startOfDay(subDays(new Date(), JANELA_DIAS)).toISOString();
const aberta = (s: TaskStatus) => s === "a_fazer" || s === "fazendo";
const porPosicao = (a: ChecklistItem, b: ChecklistItem) => a.position - b.position;
const porCriacao = (a: Task, b: Task) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

const agrupar = (itens: ChecklistItem[]) => {
  const mapa = new Map<string, ChecklistItem[]>();
  for (const i of itens) mapa.set(i.task_id, [...(mapa.get(i.task_id) ?? []), i]);
  for (const lista of mapa.values()) lista.sort(porPosicao);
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
  const [tarefas, tarefasRef, mudar] = useLista<Task>();
  const [itens, itensRef, mudarItens] = useLista<ChecklistItem>();
  const [loading, setLoading] = useState(true);
  const pedido = useRef(0);
  const reservadas = useRef(new Map<string, number>());
  // Depois de "Ver todas as feitas", toda recarga traz também as fechadas de antes da janela.
  const comAntigas = useRef(false);

  // Devolve se leu as tarefas (uma leitura passada para trás por outra mais nova conta como lida).
  const recarregar = useCallback(async (): Promise<boolean> => {
    const meu = ++pedido.current;
    const t = await fetchAllRows<Task>((from, to) => {
      let q = supabase.from("tasks").select("*");
      if (projectId) q = q.eq("project_id", projectId);
      else if (!comAntigas.current) q = q.or(`status.in.(a_fazer,fazendo),completed_at.gte.${inicioDaJanela()}`);
      return q.order("created_at").order("id").range(from, to);
    });
    if (meu !== pedido.current) return true;
    if (t.error) {
      toast.error("Não deu para carregar as tarefas.");
      setLoading(false);
      return false;
    }
    const c = await lerChecklist(t.data.map((x) => x.id));
    if (meu !== pedido.current) return true;
    if (c.error) toast.error("Não deu para carregar os itens das tarefas.");
    mudar(() => t.data);
    mudarItens(() => c.data);
    reservadas.current.clear();
    setLoading(false);
    return true;
  }, [projectId, mudar, mudarItens]);

  // Trocou de projeto na mesma tela: some o que era do outro e a resposta atrasada dele é ignorada.
  useEffect(() => {
    setLoading(true);
    mudar(() => []);
    mudarItens(() => []);
    void recarregar();
    return () => {
      pedido.current += 1;
    };
  }, [recarregar, mudar, mudarItens]);

  const criar = async (n: NovaTarefa): Promise<Task | null> => {
    if (!requireUser(user?.id)) return null;
    const { data, error } = await supabase
      .from("tasks")
      .insert({ title: n.title, area_id: n.area_id ?? null, project_id: n.project_id ?? projectId ?? null, ...(n.deliverable_id ? { deliverable_id: n.deliverable_id } : {}) })
      .select("*")
      .single();
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    mudar((l) => [...l, data as Task]);
    return data as Task;
  };

  const atualizar = async (id: string, patch: Partial<Task>) => {
    if (!requireUser(user?.id)) return;
    const antes = tarefasRef.current.find((t) => t.id === id);
    if (!antes) return;
    // O banco carimba completed_at ao fechar ou reabrir; na tela vale já (senão a tarefa some das "feitas").
    const local: Partial<Task> = { ...patch };
    if (patch.status !== undefined) {
      if (aberta(patch.status)) local.completed_at = null;
      else if (aberta(antes.status)) local.completed_at = new Date().toISOString();
    }
    mudar((l) => l.map((t) => (t.id === id ? { ...t, ...local } : t)));
    const { data, error } = await supabase.from("tasks").update(patch).eq("id", id).select("*").single();
    if (error) {
      const volta = soAsChaves(antes, Object.keys(local));
      mudar((l) => l.map((t) => (t.id === id ? { ...t, ...volta } : t)));
      toast.error(ERRO);
      return;
    }
    if (patch.status !== undefined && data) {
      const completed_at = (data as Task).completed_at;
      mudar((l) => l.map((t) => (t.id === id ? { ...t, completed_at } : t)));
    }
    // O banco criou ou apagou a próxima ocorrência de uma tarefa que se repete.
    if (patch.status !== undefined && antes.repeat_every) await recarregar();
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const tarefa = tarefasRef.current.find((t) => t.id === id);
    if (!tarefa) return;
    const seusItens = itensRef.current.filter((i) => i.task_id === id);
    mudar((l) => l.filter((t) => t.id !== id));
    mudarItens((l) => l.filter((i) => i.task_id !== id));
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) {
      mudar((l) => (l.some((t) => t.id === id) ? l : [...l, tarefa].sort(porCriacao)));
      mudarItens((l) => [...l, ...seusItens.filter((i) => !l.some((x) => x.id === i.id))]);
      toast.error(ERRO);
    }
  };

  // Para "Ver todas as feitas": passa a ler também as fechadas de antes da janela de 14 dias, agora e em
  // toda recarga. Devolve se leu; se não, a escolha não fica.
  const carregarFechadasAntigas = async (): Promise<boolean> => {
    const antes = comAntigas.current;
    comAntigas.current = true;
    const leu = await recarregar();
    if (!leu) comAntigas.current = antes;
    return leu;
  };

  // Devolve se o item foi gravado.
  const adicionarItem = async (taskId: string, content: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const maior = itensRef.current.filter((i) => i.task_id === taskId).reduce((m, i) => Math.max(m, i.position), -1);
    const position = Math.max(maior, reservadas.current.get(taskId) ?? -1) + 1;
    reservadas.current.set(taskId, position);
    const { data, error } = await supabase.from("task_checklist_items").insert({ task_id: taskId, content, position }).select("*").single();
    if (error || !data) {
      toast.error(ERRO);
      return false;
    }
    mudarItens((l) => [...l, data as ChecklistItem]);
    return true;
  };

  const atualizarItem = async (id: string, patch: Partial<Pick<ChecklistItem, "content" | "done">>) => {
    if (!requireUser(user?.id)) return;
    const antes = itensRef.current.find((i) => i.id === id);
    if (!antes) return;
    mudarItens((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    const { error } = await supabase.from("task_checklist_items").update(patch).eq("id", id);
    if (error) {
      const volta = soAsChaves(antes, Object.keys(patch));
      mudarItens((l) => l.map((i) => (i.id === id ? { ...i, ...volta } : i)));
      toast.error(ERRO);
    }
  };

  // Troca a posição do item com a do vizinho (cima = posição menor). Se as duas forem iguais (sobra de
  // uma falha), a troca não mudaria nada: renumera os irmãos pela ordem da tela.
  const moverItem = async (id: string, direcao: "cima" | "baixo") => {
    if (!requireUser(user?.id)) return;
    const item = itensRef.current.find((i) => i.id === id);
    if (!item) return;
    const irmaos = itensRef.current.filter((i) => i.task_id === item.task_id).sort(porPosicao);
    const idx = irmaos.findIndex((i) => i.id === id);
    const alvo = direcao === "cima" ? idx - 1 : idx + 1;
    const vizinho = irmaos[alvo];
    if (!vizinho) return;
    let novas: Map<string, number>;
    if (vizinho.position === item.position) {
      const ordem = [...irmaos];
      [ordem[idx], ordem[alvo]] = [ordem[alvo], ordem[idx]];
      novas = new Map(ordem.map((i, n) => [i.id, n]));
    } else {
      novas = new Map([[item.id, vizinho.position], [vizinho.id, item.position]]);
    }
    mudarItens((l) => l.map((i) => (novas.has(i.id) ? { ...i, position: novas.get(i.id)! } : i)));
    const rs = await Promise.all([...novas].map(([iid, position]) => supabase.from("task_checklist_items").update({ position }).eq("id", iid)));
    if (rs.some((r) => r.error)) {
      toast.error(ERRO);
      await recarregar();
    }
  };

  const removerItem = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = itensRef.current.find((i) => i.id === id);
    if (!antes) return;
    mudarItens((l) => l.filter((i) => i.id !== id));
    const { error } = await supabase.from("task_checklist_items").delete().eq("id", id);
    if (error) {
      mudarItens((l) => (l.some((i) => i.id === id) ? l : [...l, antes]));
      toast.error(ERRO);
    }
  };

  return {
    tarefas, checklist: agrupar(itens), loading, criar, atualizar, apagar, carregarFechadasAntigas,
    adicionarItem, atualizarItem, moverItem, removerItem, recarregar,
  };
}
