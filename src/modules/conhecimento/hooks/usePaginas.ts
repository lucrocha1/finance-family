import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves, useLista } from "@/hooks/useLista";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { MODELO } from "../editor/modelos";
import { linhaDaOrigem } from "../lib/frases";
import { montarRede, ligacoesDe } from "../lib/rede";
import { proximoSemTitulo, textoSimples } from "../lib/textos";
import type { CamposDaPagina, Link, NovaPagina, Pagina, Previa } from "../lib/tipos";
import { capaDoYoutube } from "../lib/youtube";

type Pagina_<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
const ERRO = "Não deu para salvar. Tente de novo.";
export const PAGINA_COLUNAS =
  "id, kind, title, subject_id, tags, cover, source, status, url, author, quote, place, source_note_id, started_on, finished_on, pages, rating, completed_at, created_at, updated_at";
/** As datas que os gatilhos do banco preenchem quando o status muda. */
const DATAS = ["started_on", "finished_on", "completed_at"];

export function usePaginas() {
  const { user } = useAuth();
  const [paginas, ref, mudar] = useLista<Pagina>();
  const [links, setLinks] = useState<Link[]>([]);
  const [lePaginas, setLePaginas] = useState(false);
  const [leLinks, setLeLinks] = useState(false);
  // A leitura das páginas falhou e nenhuma deu certo ainda: sem isso, a lista vazia pareceria "não há nada".
  const [erro, setErro] = useState(false);
  const leu = useRef(false);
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
      else {
        leu.current = true;
        mudar(() => [...p.data].sort((x, y) => y.updated_at.localeCompare(x.updated_at)));
      }
      setErro(!leu.current);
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
    const { kind, title = proximoSemTitulo, ...campos } = n;
    const enviados = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined));
    const inserir = () =>
      supabase
        .from("notes")
        .insert({
          kind,
          title: typeof title === "function" ? title(ref.current.map((p) => p.title)) : title,
          content: MODELO[kind],
          ...(kind === "conteudo" || kind === "livro" ? { status: "quero" } : {}),
          ...enviados,
        })
        .select(PAGINA_COLUNAS)
        .single();
    let { data, error } = await inserir();
    if (error?.code === "23505" && typeof title === "function") {
      // O nome já é de uma página que a lista não tinha (outra aba, outro aparelho): relê e calcula de novo.
      await recarregar();
      ({ data, error } = await inserir());
    }
    if (error || !data) {
      toast.error(ERRO);
      return null;
    }
    // Uma frase nova conta como ligação da origem dela: as prévias guardadas não valem mais.
    previas.current.clear();
    geracao.current++;
    mudar((l) => [data as Pagina, ...l]);
    return data as Pagina;
  }, [user?.id, ref, mudar, recarregar]);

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
    const { data, error } = await supabase.from("notes").update(envio).eq("id", id).select(DATAS.join(", "));
    if (error) {
      mudar((l) => l.map((p) => (p.id === id ? { ...p, ...desfazer } : p)));
      toast.error(ERRO);
      return false;
    }
    const linha = (data as unknown as Pagina[] | null)?.[0];
    if (linha && campos.status !== undefined) {
      const datas = soAsChaves(linha, DATAS);
      mudar((l) => l.map((p) => (p.id === id ? { ...p, ...datas } : p)));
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
    const montar = (trecho: string, detalhe?: string | null): Previa => ({
      title: pagina.title,
      kind: pagina.kind,
      trecho,
      citadoEm: ligacoesDe(montarRede(ref.current, linksRef.current), id).citadoEm.length,
      ...(detalhe !== undefined ? { detalhe } : {}),
    });
    // A frase já está na lista: não há o que ler.
    if (pagina.kind === "frase") {
      const origem = ref.current.find((p) => p.id === pagina.source_note_id) ?? null;
      return montar(pagina.quote ?? "", linhaDaOrigem(pagina, origem));
    }
    const minha = geracao.current;
    const { data, error } = await supabase.from("notes").select("content").eq("id", id).single();
    if (error || !data) return null;
    const texto = textoSimples((data as { content: string }).content ?? "");
    // O livro sempre tem a linha do autor, mesmo vazia; a nota e o conteúdo, só quando há autor.
    const resultado = montar(texto, pagina.author ?? (pagina.kind === "livro" ? null : undefined));
    if (minha === geracao.current) previas.current.set(id, resultado);
    return resultado;
  }, [ref]);

  const loading = useMemo(() => !(lePaginas && leLinks), [lePaginas, leLinks]);

  return { paginas, links, loading, erro, criar, atualizar, buscar, previa, recarregar };
}
