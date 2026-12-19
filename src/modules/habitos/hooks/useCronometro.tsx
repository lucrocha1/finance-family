import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fimDaMeditacaoVencida, formatarDuracao, segundosDoRegistro } from "../lib/metricas";
import type { Metrica, MetricEntry } from "../lib/tipos";

const PARADO: Record<Metrica, string> = { trabalho: "Trabalho parado", estudo: "Estudo parado", meditacao: "Meditação parada" };
const ERRO = "Não deu para salvar. Tente de novo.";
export const COLUNAS_REGISTRO = "id, metric, day, started_at, ended_at, planned_minutes, value, created_at";

type Cronometro = {
  rodando: MetricEntry | null;
  agoraMs: number;
  /** Cresce a cada mudança do cronômetro; as listas que dependem dele (marcações, registros) relêem. */
  versao: number;
  iniciar(metric: Metrica, plannedMinutes?: number | null): Promise<MetricEntry | null>;
  parar(): Promise<void>;
  cancelar(): Promise<void>;
  recarregar(): Promise<void>;
};

const Contexto = createContext<Cronometro | null>(null);

// O tempo é sempre agora − started_at: nada é contado em memória, então fechar o app ou trocar de aparelho
// não perde nada. O provedor só guarda o registro rodando (lido do banco) e um relógio de 1 s.
export function CronometroProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [rodando, setRodando] = useState<MetricEntry | null>(null);
  const [agoraMs, setAgoraMs] = useState(() => Date.now());
  const [versao, setVersao] = useState(0);
  const ref = useRef<MetricEntry | null>(null);
  const pedido = useRef(0);
  const jaLeu = useRef(false);
  // Id da meditação vencida que já está sendo fechada: o relógio não dispara o fechamento de novo.
  const fechando = useRef<string | null>(null);
  // Id da meditação vencida cujo fechamento falhou: o relógio não insiste a cada segundo; uma releitura
  // aceita limpa isto e tenta de novo.
  const falhou = useRef<string | null>(null);

  const definir = useCallback((e: MetricEntry | null) => {
    ref.current = e;
    setRodando(e);
  }, []);
  const subir = useCallback(() => setVersao((v) => v + 1), []);

  // Quem vê primeiro a meditação vencida grava início + minutos (em qualquer tela). O `is null` faz o
  // segundo fechamento (parar() da aba, outro aparelho) não ter efeito.
  const fecharVencida = useCallback(
    async (e: MetricEntry, fim: string) => {
      if (fechando.current === e.id) return;
      fechando.current = e.id;
      try {
        const { error } = await supabase.from("metric_entries").update({ ended_at: fim }).eq("id", e.id).is("ended_at", null);
        if (error) {
          falhou.current = e.id;
          toast.error(ERRO);
          return;
        }
        falhou.current = null;
        ++pedido.current;
        if (ref.current?.id === e.id) definir(null);
        subir();
      } finally {
        fechando.current = null;
      }
    },
    [definir, subir],
  );

  // `subirSempre`: o app voltou a aparecer (visibilidade/foco); outro aparelho pode ter mexido nas marcações
  // e nos registros sem trocar o cronômetro, então as listas relêem mesmo que o rodando seja o mesmo.
  const ler = useCallback(async (subirSempre: boolean) => {
    const meu = ++pedido.current;
    const { data, error } = await supabase
      .from("metric_entries")
      .select(COLUNAS_REGISTRO)
      .is("ended_at", null)
      .not("started_at", "is", null)
      .limit(1);
    if (meu !== pedido.current || error) return;
    const agora = Date.now();
    setAgoraMs(agora);
    const lido = ((data ?? []) as MetricEntry[])[0] ?? null;
    const antes = ref.current;
    falhou.current = null;
    const fim = lido ? fimDaMeditacaoVencida(lido, agora) : null;
    if (lido && fim) {
      jaLeu.current = true;
      definir(lido);
      await fecharVencida(lido, fim);
      return;
    }
    definir(lido);
    if (jaLeu.current && (subirSempre || (antes?.id ?? null) !== (lido?.id ?? null))) subir();
    jaLeu.current = true;
  }, [definir, fecharVencida, subir]);
  const recarregar = useCallback(() => ler(false), [ler]);

  useEffect(() => {
    void ler(false);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void ler(true);
    };
    const aoFocar = () => void ler(true);
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoFocar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoFocar);
    };
  }, [ler]);

  // O relógio só anda enquanto há um rodando; na virada da meditação com tempo, fecha ali mesmo.
  const idRodando = rodando?.id ?? null;
  useEffect(() => {
    if (!idRodando) return;
    setAgoraMs(Date.now());
    const t = setInterval(() => {
      const agora = Date.now();
      setAgoraMs(agora);
      const atual = ref.current;
      const fim = atual ? fimDaMeditacaoVencida(atual, agora) : null;
      if (atual && fim && falhou.current !== atual.id) void fecharVencida(atual, fim);
    }, 1000);
    return () => clearInterval(t);
  }, [idRodando, fecharVencida]);

  const iniciar = useCallback(
    async (metric: Metrica, plannedMinutes?: number | null): Promise<MetricEntry | null> => {
      if (!requireUser(user?.id)) return null;
      const antes = ref.current;
      const { data, error } = await supabase.rpc("start_metric_timer", { p_metric: metric, p_planned_minutes: plannedMinutes ?? null });
      if (error) {
        if ((error as { code?: string }).code === "23505") {
          toast.error("Já tem um cronômetro rodando.");
          await recarregar();
        } else {
          toast.error(ERRO);
        }
        return null;
      }
      const novo = data as MetricEntry;
      ++pedido.current;
      fechando.current = null;
      const agora = Date.now();
      setAgoraMs(agora);
      definir(novo);
      subir();
      if (antes) toast(`${PARADO[antes.metric]}: ${formatarDuracao(segundosDoRegistro(antes, agora))}`);
      return novo;
    },
    [user?.id, recarregar, definir, subir],
  );

  const parar = useCallback(async () => {
    if (!requireUser(user?.id)) return;
    const e = ref.current;
    if (!e) return;
    const agora = Date.now();
    // Relógio do aparelho atrasado em relação ao servidor: o fim fica pelo menos 1 s depois do início.
    const minimo = e.started_at ? Date.parse(e.started_at) + 1000 : agora;
    const fim = fimDaMeditacaoVencida(e, agora) ?? new Date(Math.max(agora, minimo)).toISOString();
    ++pedido.current;
    fechando.current = e.id;
    definir(null);
    const { error } = await supabase.from("metric_entries").update({ ended_at: fim }).eq("id", e.id).is("ended_at", null);
    fechando.current = null;
    if (error) {
      if (!ref.current) definir(e);
      toast.error(ERRO);
      return;
    }
    // Uma releitura que começou durante a gravação pode ter lido o registro ainda aberto: descarta e,
    // se uma já tinha voltado com ele, tira do selo.
    ++pedido.current;
    if (ref.current?.id === e.id) definir(null);
    subir();
  }, [user?.id, definir, subir]);

  const cancelar = useCallback(async () => {
    if (!requireUser(user?.id)) return;
    const e = ref.current;
    if (!e) return;
    ++pedido.current;
    fechando.current = e.id;
    definir(null);
    const { error } = await supabase.from("metric_entries").delete().eq("id", e.id).is("ended_at", null);
    fechando.current = null;
    if (error) {
      if (!ref.current) definir(e);
      toast.error(ERRO);
      return;
    }
    ++pedido.current;
    if (ref.current?.id === e.id) definir(null);
    subir();
  }, [user?.id, definir, subir]);

  const valor = useMemo(
    () => ({ rodando, agoraMs, versao, iniciar, parar, cancelar, recarregar }),
    [rodando, agoraMs, versao, iniciar, parar, cancelar, recarregar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCronometro(): Cronometro {
  const c = useContext(Contexto);
  if (!c) throw new Error("useCronometro precisa estar dentro do CronometroProvider.");
  return c;
}
