import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { normalizarTitulo } from "../lib/links";
import { ligarPrimeiraMencao, trechoEmVolta } from "../lib/textos";
import type { Citacao, TipoDePagina } from "../lib/tipos";

type Linha = { id: string; title: string; kind: TipoDePagina; content: string | null };

export function useCitacoes(pagina: { id: string; title: string } | null) {
  const { user } = useAuth();
  const [citadoEm, setCitadoEm] = useState<Citacao[]>([]);
  const [mencoes, setMencoes] = useState<Citacao[]>([]);
  const [loading, setLoading] = useState(pagina !== null);
  const pedido = useRef(0);
  const id = pagina?.id ?? null;
  const title = pagina?.title ?? "";
  const avisouErro = useRef(false);
  const tituloRef = useRef(title);
  tituloRef.current = title;

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    if (!id) {
      setCitadoEm([]);
      setMencoes([]);
      setLoading(false);
      return;
    }
    const titulo = tituloRef.current;
    const lerCitacoes = async (): Promise<Citacao[]> => {
      const { data: links, error } = await supabase.from("note_links").select("from_note_id").eq("to_title", normalizarTitulo(titulo));
      if (error) throw error;
      const ids = Array.from(new Set(((links ?? []) as { from_note_id: string }[]).map((l) => l.from_note_id))).filter((x) => x !== id);
      if (ids.length === 0) return [];
      const { data, error: e2 } = await supabase.from("notes").select("id, title, kind, content").in("id", ids);
      if (e2) throw e2;
      return ((data ?? []) as Linha[]).map((n) => ({
        id: n.id,
        title: n.title,
        kind: n.kind,
        trecho: trechoEmVolta(n.content ?? "", titulo) ?? "",
      }));
    };
    const lerMencoes = async (): Promise<Citacao[]> => {
      const { data, error } = await supabase.rpc("note_unlinked_mentions", { p_note_id: id });
      if (error) throw error;
      return (data ?? []) as Citacao[];
    };
    try {
      const [a, b] = await Promise.all([lerCitacoes(), lerMencoes()]);
      if (meu !== pedido.current) return;
      setCitadoEm(a);
      setMencoes(b);
    } catch {
      if (meu !== pedido.current) return;
      if (!avisouErro.current) {
        avisouErro.current = true;
        toast.error("Não deu para carregar as citações.");
      }
    }
    if (meu === pedido.current) setLoading(false);
  }, [id]);

  // Troca de página: lê na hora e mostra "carregando".
  useEffect(() => {
    avisouErro.current = false;
    setLoading(id !== null);
    void recarregar();
  }, [id, recarregar]);

  // Título digitado: espera parar de digitar e mantém as listas na tela enquanto isso.
  const tituloLido = useRef(title);
  useEffect(() => {
    if (tituloLido.current === title) return;
    const t = setTimeout(() => {
      tituloLido.current = title;
      void recarregar();
    }, 300);
    return () => clearTimeout(t);
  }, [title, recarregar]);

  const ligar = useCallback(async (outra: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const titulo = tituloRef.current;
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const { data: lida, error } = await supabase.from("notes").select("content, updated_at").eq("id", outra).single();
      if (error || !lida) break;
      const { content, updated_at } = lida as { content: string | null; updated_at: string };
      const novo = ligarPrimeiraMencao(content ?? "", titulo);
      if (novo === null) {
        toast.error("A menção não está mais lá.");
        await recarregar();
        return false;
      }
      const { data, error: e2 } = await supabase
        .from("notes")
        .update({ content: novo })
        .eq("id", outra)
        .eq("updated_at", updated_at)
        .select("updated_at");
      if (e2) break;
      if (data && data.length > 0) {
        await recarregar();
        return true;
      }
    }
    toast.error("Não deu para ligar. Tente de novo.");
    return false;
  }, [user?.id, recarregar]);

  return { citadoEm, mencoes, loading, ligar, recarregar };
}
