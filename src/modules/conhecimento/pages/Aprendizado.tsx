import { useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, GraduationCap, MoreHorizontal, Plus, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { KanbanBoard, type KanbanColumn } from "@/components/base/KanbanBoard";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePreferencia } from "@/hooks/usePreferencia";
import { cn } from "@/lib/utils";
import { AssuntosDialog } from "../components/AssuntosDialog";
import { CartaoDeConteudo } from "../components/CartaoDeConteudo";
import { TabelaDeConteudos } from "../components/TabelaDeConteudos";
import { useArquivos } from "../hooks/useArquivos";
import { useAssuntos } from "../hooks/useAssuntos";
import { usePaginas } from "../hooks/usePaginas";
import { caminhoDaPagina, FONTE_LABEL, FONTES, statusLabel, TOM_DO_STATUS } from "../lib/nomes";
import { filtrarPorTitulo } from "../lib/links";
import { montarRede } from "../lib/rede";
import type { Fonte, Pagina, Status } from "../lib/tipos";

// Aprendizado: cursos, vídeos e pesquisas, em galeria por assunto, quadro de status ou tabela.
// Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md ("Aprendizado").

type Vista = "assunto" | "quadro" | "todos";
const VISTAS: Vista[] = ["assunto", "quadro", "todos"];
const SEM_ASSUNTO = "sem";
const STATUS: Status[] = ["quero", "em_andamento", "concluido"];
const CHAVE_VISTA = "flow.conhecimento.aprendizado.vista";
const CHAVE_FECHADOS = "flow.conhecimento.aprendizado.fechados";

function lerFechados(salvo: string): string[] {
  try {
    const v: unknown = JSON.parse(salvo);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const AprendizadoPage = () => {
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const { paginas, links, loading, criar, atualizar } = usePaginas();
  const { assuntos, renomear, apagar, reordenar } = useAssuntos();
  const { urlDe } = useArquivos();
  const [vistaSalva, salvarVista] = usePreferencia<string>(CHAVE_VISTA, "assunto");
  const [fechadosSalvos, salvarFechados] = usePreferencia<string>(CHAVE_FECHADOS, "[]");
  const [busca, setBusca] = useState("");
  const [fonte, setFonte] = useState<Fonte | null>(null);
  const [assuntosAbertos, setAssuntosAbertos] = useState(false);
  const [criando, setCriando] = useState(false);
  const emVoo = useRef(false);

  const vistaEscolhida: Vista = VISTAS.includes(vistaSalva as Vista) ? (vistaSalva as Vista) : "assunto";
  // No celular não há Quadro: a vista salva continua, mas a tela mostra por assunto.
  const vista: Vista = mobile && vistaEscolhida === "quadro" ? "assunto" : vistaEscolhida;
  const fechados = useMemo(() => new Set(lerFechados(fechadosSalvos)), [fechadosSalvos]);

  const urlDaCapa = useCallback((src: string | null) => urlDe(src), [urlDe]);

  const conteudos = useMemo(
    () => paginas.filter((p) => p.kind === "conteudo").sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [paginas],
  );
  const visiveis = useMemo(
    () => filtrarPorTitulo(conteudos.filter((p) => fonte === null || p.source === fonte), busca),
    [conteudos, fonte, busca],
  );
  const ligacoes = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of montarRede(paginas, links).nos) m.set(n.id, n.ligacoes);
    return m;
  }, [paginas, links]);
  const nomeDoAssunto = useMemo(() => new Map(assuntos.map((a) => [a.id, a.name])), [assuntos]);
  const paginasPorAssunto = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of paginas) if (p.subject_id) m.set(p.subject_id, (m.get(p.subject_id) ?? 0) + 1);
    return m;
  }, [paginas]);

  const grupos = useMemo(() => {
    const porAssunto = new Map<string, Pagina[]>();
    for (const p of visiveis) {
      const id = p.subject_id && nomeDoAssunto.has(p.subject_id) ? p.subject_id : SEM_ASSUNTO;
      porAssunto.set(id, [...(porAssunto.get(id) ?? []), p]);
    }
    return [...assuntos.map((a) => ({ id: a.id, nome: a.name })), { id: SEM_ASSUNTO, nome: "Sem assunto" }]
      .map((g) => ({ ...g, itens: porAssunto.get(g.id) ?? [] }))
      .filter((g) => g.itens.length > 0);
  }, [visiveis, assuntos, nomeDoAssunto]);

  const colunas = useMemo<KanbanColumn<Pagina>[]>(
    () =>
      STATUS.map((s) => ({
        id: s,
        title: statusLabel("conteudo", s),
        tone: TOM_DO_STATUS[s],
        items: visiveis.filter((p) => (p.status ?? "quero") === s),
      })),
    [visiveis],
  );

  const alternarGrupo = (id: string) => {
    const novo = new Set(fechados);
    if (!novo.delete(id)) novo.add(id);
    salvarFechados(JSON.stringify([...novo]));
  };

  const novoConteudo = async () => {
    if (emVoo.current) return;
    emVoo.current = true;
    setCriando(true);
    try {
      const p = await criar({ kind: "conteudo" });
      if (p) navigate(caminhoDaPagina(p), { state: { focoNoTitulo: true } });
    } finally {
      emVoo.current = false;
      setCriando(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const botaoNovo = (
    <Button className="rounded-full" disabled={criando} onClick={() => void novoConteudo()}>
      <Plus aria-hidden="true" /> Novo conteúdo
    </Button>
  );

  if (conteudos.length === 0) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Nenhum conteúdo ainda"
        description="Guarde cursos, vídeos, artigos e pesquisas que você estuda, com o que aprendeu."
        action={botaoNovo}
      />
    );
  }

  const opcoesDeVista: { value: Vista; label: string }[] = [
    { value: "assunto", label: "Por assunto" },
    ...(mobile ? [] : [{ value: "quadro" as const, label: "Quadro" }]),
    { value: "todos", label: "Todos" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        description="Cursos, vídeos e pesquisas que você estuda fora da faculdade."
        actions={
          <>
            <SegmentedControl<Vista> aria-label="Ver" value={vista} onChange={salvarVista} options={opcoesDeVista} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full" aria-label="Mais opções">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setAssuntosAbertos(true)}>Assuntos</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {botaoNovo}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative inline-flex items-center">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <input
              type="search"
              aria-label="Buscar por título"
              placeholder="Buscar por título"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="h-10 w-56 rounded-full border border-white/9 bg-white/4 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-data"
            />
          </label>
          <span className="ml-1 text-xs text-muted-foreground">Fonte</span>
          <button
            type="button"
            aria-pressed={fonte === null}
            onClick={() => setFonte(null)}
            className={cn(
              "h-8 rounded-full border border-white/9 px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data",
              fonte === null ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Todas
          </button>
          {FONTES.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={fonte === f}
              onClick={() => setFonte(fonte === f ? null : f)}
              className={cn(
                "h-8 rounded-full border border-white/9 px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data",
                fonte === f ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {FONTE_LABEL[f]}
            </button>
          ))}
        </div>
      </PageHeader>

      {visiveis.length === 0 ? (
        <EmptyState compact icon={Search} title="Nenhum conteúdo com esses filtros." />
      ) : vista === "assunto" ? (
        <div className="space-y-3">
          {grupos.map((g) => {
            const aberto = !fechados.has(g.id);
            return (
              <section key={g.id} aria-label={g.nome} className="glass flex flex-col gap-3 rounded-xl px-4 pb-4 pt-3">
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() => alternarGrupo(g.id)}
                  className="flex items-center gap-2 self-start rounded-md py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
                >
                  <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !aberto && "-rotate-90")} />
                  {`${g.nome} · ${g.itens.length}`}
                </button>
                {aberto && (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
                    {g.itens.map((p) => (
                      <CartaoDeConteudo key={p.id} pagina={p} urlDe={urlDaCapa} ligacoes={ligacoes.get(p.id) ?? 0} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : vista === "quadro" ? (
        <KanbanBoard
          aria-label="Quadro de conteúdos"
          columns={colunas}
          getKey={(p) => p.id}
          onMove={(id, para) => void atualizar(id, { status: para as Status })}
          renderCard={(p) => (
            <Link
              to={caminhoDaPagina(p)}
              draggable={false}
              className="glass-inner block rounded-lg p-3 transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
            >
              <span className="block text-sm font-medium text-foreground">{p.title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {[p.source ? FONTE_LABEL[p.source] : null, p.subject_id ? nomeDoAssunto.get(p.subject_id) : null].filter(Boolean).join(" · ")}
              </span>
            </Link>
          )}
        />
      ) : (
        <TabelaDeConteudos paginas={visiveis} nomeDoAssunto={nomeDoAssunto} ligacoes={ligacoes} />
      )}

      <AssuntosDialog
        aberto={assuntosAbertos}
        onFechar={() => setAssuntosAbertos(false)}
        assuntos={assuntos}
        paginasPorAssunto={paginasPorAssunto}
        onRenomear={renomear}
        onReordenar={reordenar}
        onApagar={apagar}
      />
    </div>
  );
};

export default AprendizadoPage;
