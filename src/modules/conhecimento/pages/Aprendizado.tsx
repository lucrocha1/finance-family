import { useCallback, useMemo, useRef, useState } from "react";
import { GraduationCap, Plus, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { KanbanBoard, type KanbanColumn } from "@/components/base/KanbanBoard";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePreferencia } from "@/hooks/usePreferencia";
import { CampoDeBusca } from "../components/CampoDeBusca";
import { CartaoDeConteudo } from "../components/CartaoDeConteudo";
import { ChipDeFiltro } from "../components/ChipDeFiltro";
import { FalhaAoCarregar } from "../components/FalhaAoCarregar";
import { MenuDeAssuntos } from "../components/MenuDeAssuntos";
import { SecaoRecolhivel } from "../components/SecaoRecolhivel";
import { TabelaDeConteudos } from "../components/TabelaDeConteudos";
import { useArquivos } from "../hooks/useArquivos";
import { useAssuntos } from "../hooks/useAssuntos";
import { usePaginas } from "../hooks/usePaginas";
import { useSecoesFechadas } from "../hooks/useSecoesFechadas";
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

const AprendizadoPage = () => {
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const { paginas, links, loading, erro, criar, atualizar, recarregar } = usePaginas();
  const { assuntos, renomear, apagar, reordenar } = useAssuntos();
  const { urlDe } = useArquivos();
  const [vistaSalva, salvarVista] = usePreferencia<string>(CHAVE_VISTA, "assunto");
  const { fechadas, alternar } = useSecoesFechadas(CHAVE_FECHADOS);
  const [busca, setBusca] = useState("");
  const [fonte, setFonte] = useState<Fonte | null>(null);
  const [criando, setCriando] = useState(false);
  const emVoo = useRef(false);

  const vistaEscolhida: Vista = VISTAS.includes(vistaSalva as Vista) ? (vistaSalva as Vista) : "assunto";
  // No celular não há Quadro: a vista salva continua, mas a tela mostra por assunto.
  const vista: Vista = mobile && vistaEscolhida === "quadro" ? "assunto" : vistaEscolhida;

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
  if (erro) return <FalhaAoCarregar onTentar={recarregar} />;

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
            <MenuDeAssuntos paginas={paginas} assuntos={assuntos} renomear={renomear} apagar={apagar} reordenar={reordenar} />
            {botaoNovo}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <CampoDeBusca rotulo="Buscar por título" placeholder="Buscar por título" valor={busca} onMudar={setBusca} />
          <span className="ml-1 text-xs text-muted-foreground">Fonte</span>
          <ChipDeFiltro ativo={fonte === null} onClick={() => setFonte(null)}>Todas</ChipDeFiltro>
          {FONTES.map((f) => (
            <ChipDeFiltro key={f} ativo={fonte === f} onClick={() => setFonte(fonte === f ? null : f)}>
              {FONTE_LABEL[f]}
            </ChipDeFiltro>
          ))}
        </div>
      </PageHeader>

      {visiveis.length === 0 ? (
        <EmptyState compact icon={Search} title="Nenhum conteúdo com esses filtros." />
      ) : vista === "assunto" ? (
        <div className="space-y-3">
          {grupos.map((g) => (
            <SecaoRecolhivel key={g.id} nome={g.nome} total={g.itens.length} aberta={!fechadas.has(g.id)} onAlternar={() => alternar(g.id)}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
                {g.itens.map((p) => (
                  <CartaoDeConteudo key={p.id} pagina={p} urlDe={urlDaCapa} ligacoes={ligacoes.get(p.id) ?? 0} />
                ))}
              </div>
            </SecaoRecolhivel>
          ))}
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
              className="glass-inner block rounded-lg p-3 transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
    </div>
  );
};

export default AprendizadoPage;
