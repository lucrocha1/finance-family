import { subDays } from "date-fns";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves, useLista } from "@/hooks/useLista";
import { useToday } from "@/hooks/useToday";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { isoDoDia, normalizarDias } from "../lib/dias";
import { ordenarHabitos } from "../lib/habitos";
import type { Habit, HabitDay, ParteDoDia, SituacaoDoDia } from "../lib/tipos";
import { useCronometro } from "./useCronometro";

const ERRO = "Não deu para salvar. Tente de novo.";
const ERRO_MEDITACAO = "Já há um hábito ligado à meditação.";
const COLUNAS = "id, name, weekdays, part_of_day, position, metric, link_path, archived_at, created_at";
const COLUNAS_DIA = "id, habit_id, day, status";
const DIAS_LIDOS = 34;

export type NovoHabito = { name: string; weekdays?: number[]; part_of_day?: ParteDoDia; metric?: "meditacao" | null };

const jaLigado = (error: unknown) => (error as { code?: string } | null)?.code === "23505";

export function useHabitos() {
  const { user } = useAuth();
  const hoje = useToday();
  const { versao } = useCronometro();
  const [todos, refHabitos, mudarHabitos] = useLista<Habit>();
  const [dias, refDias, mudarDias] = useLista<HabitDay>();
  const [leuHabitos, setLeuHabitos] = useState(false);
  const [leuDias, setLeuDias] = useState(false);
  const loading = !(leuHabitos && leuDias);
  // Última chamada de `marcar` por (hábito, dia): só ela aplica ou desfaz o seu resultado.
  const marcas = useRef(new Map<string, number>());
  const pedidoHabitos = useRef(0);
  const pedidoDias = useRef(0);
  const desde = isoDoDia(subDays(hoje, DIAS_LIDOS));

  const recarregarHabitos = useCallback(async () => {
    const meu = ++pedidoHabitos.current;
    const { data, error } = await supabase.from("habits").select(COLUNAS).order("position").order("created_at");
    if (meu !== pedidoHabitos.current) return;
    if (error) toast.error("Não deu para carregar os hábitos.");
    else mudarHabitos(() => (data ?? []) as Habit[]);
    setLeuHabitos(true);
  }, [mudarHabitos]);

  const recarregarDias = useCallback(async () => {
    const meu = ++pedidoDias.current;
    const { data, error } = await supabase.from("habit_days").select(COLUNAS_DIA).gte("day", desde);
    if (meu !== pedidoDias.current) return;
    if (error) toast.error("Não deu para carregar as marcações.");
    else mudarDias(() => (data ?? []) as HabitDay[]);
    setLeuDias(true);
  }, [desde, mudarDias]);

  const recarregar = useCallback(async () => {
    await Promise.all([recarregarHabitos(), recarregarDias()]);
  }, [recarregarHabitos, recarregarDias]);

  useEffect(() => {
    void recarregarHabitos();
  }, [recarregarHabitos]);

  // A meditação marca o hábito pelo banco: relê as marcações a cada mudança do cronômetro e na virada do dia.
  useEffect(() => {
    void recarregarDias();
  }, [recarregarDias, versao]);

  const habitos = useMemo(() => ordenarHabitos(todos.filter((h) => !h.archived_at)), [todos]);
  const arquivados = useMemo(() => todos.filter((h) => h.archived_at).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [todos]);

  const criar = async (n: NovoHabito): Promise<Habit | null> => {
    if (!requireUser(user?.id)) return null;
    const parte = n.part_of_day ?? "manha";
    const position = refHabitos.current.filter((h) => !h.archived_at && h.part_of_day === parte).reduce((m, h) => Math.max(m, h.position), -1) + 1;
    const linha = {
      name: n.name,
      position,
      part_of_day: parte,
      ...(n.weekdays ? { weekdays: normalizarDias(n.weekdays) } : {}),
      ...(n.metric !== undefined ? { metric: n.metric } : {}),
    };
    const { data, error } = await supabase.from("habits").insert(linha).select(COLUNAS).single();
    if (error || !data) {
      toast.error(jaLigado(error) ? ERRO_MEDITACAO : ERRO);
      return null;
    }
    mudarHabitos((l) => [...l, data as Habit]);
    return data as Habit;
  };

  const atualizar = async (id: string, patch: Partial<Habit>): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = refHabitos.current.find((h) => h.id === id);
    if (!antes) return false;
    const envio = patch.weekdays ? { ...patch, weekdays: normalizarDias(patch.weekdays) } : patch;
    const desfazer = soAsChaves(antes, Object.keys(envio));
    mudarHabitos((l) => l.map((h) => (h.id === id ? { ...h, ...envio } : h)));
    const { error } = await supabase.from("habits").update(envio).eq("id", id);
    if (error) {
      mudarHabitos((l) => l.map((h) => (h.id === id ? { ...h, ...desfazer } : h)));
      toast.error(jaLigado(error) ? ERRO_MEDITACAO : ERRO);
      return false;
    }
    return true;
  };

  const arquivar = async (id: string) => {
    await atualizar(id, { archived_at: new Date().toISOString() });
  };

  const desarquivar = async (id: string) => {
    await atualizar(id, { archived_at: null });
  };

  const apagar = async (id: string) => {
    if (!requireUser(user?.id)) return;
    const antes = refHabitos.current.find((h) => h.id === id);
    if (!antes) return;
    const diasDele = refDias.current.filter((d) => d.habit_id === id);
    mudarHabitos((l) => l.filter((h) => h.id !== id));
    mudarDias((l) => l.filter((d) => d.habit_id !== id));
    const { error } = await supabase.from("habits").delete().eq("id", id);
    if (error) {
      mudarHabitos((l) => (l.some((h) => h.id === id) ? l : [...l, antes]));
      mudarDias((l) => [...l, ...diasDele.filter((d) => !l.some((x) => x.id === d.id))]);
      toast.error(ERRO);
    }
  };

  // "A fazer" é a falta da linha: apaga. Feito e fazendo gravam por (habit_id, day).
  const marcar = async (habitId: string, dia: string, situacao: SituacaoDoDia) => {
    if (!requireUser(user?.id)) return;
    const mesmo = (d: HabitDay) => d.habit_id === habitId && d.day === dia;
    const chave = `${habitId}|${dia}`;
    const meu = (marcas.current.get(chave) ?? 0) + 1;
    marcas.current.set(chave, meu);
    const aindaMinha = () => marcas.current.get(chave) === meu;
    const antes = refDias.current.find(mesmo);
    const volta = () => {
      if (!aindaMinha()) return;
      mudarDias((l) => (antes ? [...l.filter((d) => !mesmo(d)), antes] : l.filter((d) => !mesmo(d))));
    };
    if (situacao === "a_fazer") {
      mudarDias((l) => l.filter((d) => !mesmo(d)));
      const { error } = await supabase.from("habit_days").delete().eq("habit_id", habitId).eq("day", dia);
      if (error) {
        volta();
        toast.error(ERRO);
      }
      return;
    }
    const otimista: HabitDay = { id: antes?.id ?? `novo-${habitId}-${dia}`, habit_id: habitId, day: dia, status: situacao };
    mudarDias((l) => [...l.filter((d) => !mesmo(d)), otimista]);
    const { data, error } = await supabase
      .from("habit_days")
      .upsert({ habit_id: habitId, day: dia, status: situacao }, { onConflict: "habit_id,day" })
      .select(COLUNAS_DIA)
      .single();
    if (error) {
      volta();
      toast.error(ERRO);
      return;
    }
    // Põe a linha do servidor na lista (mesmo que uma releitura tenha tirado a otimista); uma marca mais nova vale mais.
    if (data && aindaMinha()) mudarDias((l) => [...l.filter((d) => !mesmo(d)), data as HabitDay]);
  };

  // Total de dias feitos (a lista só guarda 34 dias): é o número da confirmação de apagar.
  const contarFeitos = async (habitId: string): Promise<number | null> => {
    const { count, error } = await supabase.from("habit_days").select("id", { count: "exact", head: true }).eq("habit_id", habitId).eq("status", "feito");
    return error ? null : (count ?? 0);
  };

  return { habitos, arquivados, dias, loading, criar, atualizar, arquivar, desarquivar, apagar, marcar, contarFeitos, recarregar };
}
