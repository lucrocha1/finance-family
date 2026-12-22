import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves, useLista } from "@/hooks/useLista";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { MODELO } from "../editor/modelos";
import { montarRede, ligacoesDe } from "../lib/rede";
import { proximoSemTitulo, textoSimples } from "../lib/textos";
import type { CamposDaPagina, Link, Pagina, Previa, TipoDePagina } from "../lib/tipos";
import { capaDoYoutube } from "../lib/youtube";

type Pagina_<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
const ERRO = "Não deu para salvar. Tente de novo.";
export const PAGINA_COLUNAS = "id, kind, title, subject_id, tags, cover, source, status, url, completed_at, created_at, updated_at";

export type NovaPagina = { kind: TipoDePagina; title?: string; subject_id?: string | null };

export function usePaginas() {
  const { user } = useAuth();
  const [paginas, ref, mudar] = useLista<Pagina>();
  const [links, setLinks] = useState<Link[]>([]);
  const [lePaginas, setLePaginas] = useState(false);
  const [leLinks, setLeLinks] = useState(false);
  const pedidoPaginas = useRef(0);
  const pedidoLinks = useRef(0);
  const previas = useRef(new Map<string, Previa>());
  const linksRef = useRef<Link[]>([]);
  // Muda a cada recarregar: uma prévia que começou antes não grava o que leu.
  const geracao = useRef(0);

  const recarregar = useCallback(async () => {
    previas.current.clear();
    geracao.current++;
    const a = ++pedidoPaginas.current;
    const b = ++pedidoLinks.current;
    const [p, l] = await Promise.all([
      fetchAllRows<Pagina>((from, to) => supabase.from("notes").select(PAGINA_COLUNAS).order("id").range(from, to) as unknown as Pagina_<Pagina>),
      fetchAllRows<Link>((from, to) =>
        supabase.from("note_links").select("from_note_id, to_title").order("from_note_id").order("to_title").range(from, to) as unknown as Pagina_<Link>,
      ),
    ]);
    if (a === pedidoPaginas.current) {
      if (p.error) toast.error("Não deu para carregar as páginas.");
      else mudar(() => [...p.data].sort((x, y) => y.updated_at.localeCompare(x.updated_at)));
      setLePaginas(true);
    }
    if (b === pedidoLinks.current) {
      if (l.error) toast.error("Não deu para carregar as ligações.");
      else {
        linksRef.current = l.data;
        setLinks(linksRef.current);
      }
      setLeLinks(true);
    }
  }, [mudar]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const criar = useCallback(async (n: NovaPagina): Promise<Pagina | null> => {
    if (!requireUser(user?.id)) return null;
    const linha = {
      kind: n.kind,
      title: n.title ?? proximoSemTitulo(ref.current.map((p) => p.title)),
      content: MODELO[n.kind],
      ...(n.kind === "conteudo" ? { status: "quero" } : {}),
      ...(n.subject_id !== undefined ? { subject_id: n.subject_id } : {}),
    };
    const { data, error } = await supabase.from("notes").insert(linha).select(PAGINA_COLUNAS).single();
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    mudar((l) => [data as Pagina, ...l]);
    return data as Pagina;
  }, [user?.id, ref, mudar]);

  const atualizar = useCallback(async (id: string, campos: Partial<CamposDaPagina>): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const antes = ref.current.find((p) => p.id === id);
    if (!antes) return false;
    const envio: Partial<CamposDaPagina> = { ...campos };
    if (campos.url && !antes.cover && campos.cover === undefined) {
      const capa = capaDoYoutube(campos.url);
      if (capa) envio.cover = capa;
    }
    const desfazer = soAsChaves(antes, Object.keys(envio));
    mudar((l) => l.map((p) => (p.id === id ? { ...p, ...envio } : p)));
    previas.current.clear();
    geracao.current++;
    const { error } = await supabase.from("notes").update(envio).eq("id", id);
    if (error) {
      mudar((l) => l.map((p) => (p.id === id ? { ...p, ...desfazer } : p)));
      toast.error(ERRO);
      return false;
    }
    previas.current.clear();
    geracao.current++;
    return true;
  }, [user?.id, ref, mudar]);

  const buscar = useCallback(async (q: string): Promise<{ id: string; trecho: string }[]> => {
    const { data, error } = await supabase.rpc("search_notes", { p_q: q });
    if (error) {
      toast.error("Não deu para buscar.");
      return [];
    }
    return (data ?? []) as { id: string; trecho: string }[];
  }, []);

  const previa = useCallback(async (id: string): Promise<Previa | null> => {
    const guardada = previas.current.get(id);
    if (guardada) return guardada;
    const pagina = ref.current.find((p) => p.id === id);
    if (!pagina) return null;
    const minha = geracao.current;
    const { data, error } = await supabase.from("notes").select("content").eq("id", id).single();
    if (error || !data) return null;
    const rede = montarRede(ref.current, linksRef.current);
    const resultado: Previa = {
      title: pagina.title,
      kind: pagina.kind,
      trecho: textoSimples((data as { content: string }).content ?? ""),
      citadoEm: ligacoesDe(rede, id).citadoEm.length,
    };
    if (minha === geracao.current) previas.current.set(id, resultado);
    return resultado;
  }, [ref]);

  const loading = useMemo(() => !(lePaginas && leLinks), [lePaginas, leLinks]);

  return { paginas, links, loading, criar, atualizar, buscar, previa, recarregar };
}
