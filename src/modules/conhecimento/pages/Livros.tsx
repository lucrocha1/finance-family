import { useCallback, useMemo, useState } from "react";
import { BookOpen, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { KanbanBoard, type KanbanColumn } from "@/components/base/KanbanBoard";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePreferencia } from "@/hooks/usePreferencia";
import { cn } from "@/lib/utils";
import { CampoDeBusca } from "../components/CampoDeBusca";
import { CapaDoLivro } from "../components/CapaDoLivro";
import { ChipDeFiltro } from "../components/ChipDeFiltro";
import { ContadorDeLivros } from "../components/ContadorDeLivros";
import { FalhaAoCarregar } from "../components/FalhaAoCarregar";
import { LivroNaEstante, ResumoDoLivro } from "../components/LivroNaEstante";
import { MenuDeAssuntos } from "../components/MenuDeAssuntos";
import { NovoLivroDialog } from "../components/NovoLivroDialog";
import { SecaoRecolhivel } from "../components/SecaoRecolhivel";
import { TabelaDeLivros } from "../components/TabelaDeLivros";
import { useArquivos } from "../hooks/useArquivos";
import { useAssuntos } from "../hooks/useAssuntos";
import { usePaginas } from "../hooks/usePaginas";
import { useSecoesFechadas } from "../hooks/useSecoesFechadas";
import { diaDeSaoPaulo } from "../lib/dia";
import { contadorDosLivros, filtrarLivros, ordenarEstante } from "../lib/livros";
import { caminhoDaPagina, ESTANTE, statusLabel, TOM_DO_STATUS } from "../lib/nomes";
import type { Pagina, Status } from "../lib/tipos";

// Livros: a estante, o quadro de status ou a tabela, com o contador em cima.
// Desenho: docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md ("Livros").

type Vista = "estante" | "quadro" | "tabela";
const VISTAS: Vista[] = ["estante", "quadro", "tabela"];
const STATUS: Status[] = ["quero", "em_andamento", "concluido"];
const CHAVE_VISTA = "flow.conhecimento.livros.vista";
const CHAVE_FECHADOS = "flow.conhecimento.livros.fechados";

// Classes escritas por inteiro, para o Tailwind achar no código.
const PONTO = { warning: "bg-warning", data: "bg-data", success: "bg-success" } as const;

const LivrosPage = () => {
  const mobile = useIsMobile();
  const { paginas, loading, erro, criar, atualizar, recarregar } = usePaginas();
  const { assuntos, renomear, apagar, reordenar } = useAssuntos();
  const { urlDe } = useArquivos();
  const [vistaSalva, salvarVista] = usePreferencia<string>(CHAVE_VISTA, "estante");
  const { fechadas, alternar } = useSecoesFechadas(CHAVE_FECHADOS);
  const [busca, setBusca] = useState("");
  const [assunto, setAssunto] = useState<string | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);

  const vistaEscolhida: Vista = VISTAS.includes(vistaSalva as Vista) ? (vistaSalva as Vista) : "estante";
  // No celular não há Quadro: a vista salva continua, mas a tela mostra a Estante.
  const vista: Vista = mobile && vistaEscolhida === "quadro" ? "estante" : vistaEscolhida;

  const urlDaCapa = useCallback((src: string | null) => urlDe(src), [urlDe]);

  const ano = Number(diaDeSaoPaulo().slice(0, 4));
  const contagem = useMemo(() => contadorDosLivros(paginas, ano), [paginas, ano]);
  const livros = useMemo(() => paginas.filter((p) => p.kind === "livro"), [paginas]);
  const assuntosComLivro = useMemo(() => assuntos.filter((a) => livros.some((l) => l.subject_id === a.id)), [assuntos, livros]);
  // O assunto escolhido pode ficar sem livro (ou ser apagado): sem o chip, não há como tirar o filtro.
  const assuntoAtivo = assuntosComLivro.some((a) => a.id === assunto) ? assunto : null;
  const visiveis = useMemo(() => filtrarLivros(livros, busca, assuntoAtivo), [livros, busca, assuntoAtivo]);
  // As três vistas na mesma ordem: a da Estante.
  const secoes = useMemo(() => ESTANTE.map((s) => ({ ...s, itens: ordenarEstante(visiveis, s.status) })), [visiveis]);
  const frasesPorLivro = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of paginas) if (p.kind === "frase" && p.source_note_id) m.set(p.source_note_id, (m.get(p.source_note_id) ?? 0) + 1);
    return m;
  }, [paginas]);
  const colunas = useMemo<KanbanColumn<Pagina>[]>(
    () =>
      STATUS.map((s) => ({
        id: s,
        title: statusLabel("livro", s),
        tone: TOM_DO_STATUS[s],
        items: secoes.find((g) => g.status === s)!.itens,
      })),
    [secoes],
  );

  if (loading) return <PageSkeleton />;
  if (erro) return <FalhaAoCarregar onTentar={recarregar} />;

  const botaoNovo = (
    <Button className="rounded-full" onClick={() => setNovoAberto(true)}>
      <Plus aria-hidden="true" /> Novo livro
    </Button>
  );

  const opcoesDeVista: { value: Vista; label: string }[] = [
    { value: "estante", label: "Estante" },
    ...(mobile ? [] : [{ value: "quadro" as const, label: "Quadro" }]),
    { value: "tabela", label: "Tabela" },
  ];

  // A janela fica fora do "vazio ou estante": o primeiro livro não pode remontá-la no meio da gravação.
  return (
    <>
      {livros.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Nenhum livro ainda"
          description="Guarde os livros que quer ler, está lendo e já leu, com as anotações de cada um."
          action={botaoNovo}
        />
      ) : (
        <div className="space-y-4">
          <PageHeader
            description="Os livros que você quer ler, está lendo e já leu, com as anotações e as frases de cada um."
            actions={
              <>
                <SegmentedControl<Vista> aria-label="Ver" value={vista} onChange={salvarVista} options={opcoesDeVista} />
                <MenuDeAssuntos paginas={paginas} assuntos={assuntos} renomear={renomear} apagar={apagar} reordenar={reordenar} />
                {botaoNovo}
              </>
            }
          />
          <ContadorDeLivros contagem={contagem} ano={ano} />
          <div className="flex flex-wrap items-center gap-2">
            <CampoDeBusca rotulo="Buscar livro ou autor" placeholder="Livro ou autor" valor={busca} onMudar={setBusca} />
            {assuntosComLivro.length > 0 && (
              <>
                <span className="ml-1 text-xs text-muted-foreground">Assunto</span>
                <ChipDeFiltro ativo={assuntoAtivo === null} onClick={() => setAssunto(null)}>Todos</ChipDeFiltro>
                {assuntosComLivro.map((a) => (
                  <ChipDeFiltro key={a.id} ativo={assuntoAtivo === a.id} onClick={() => setAssunto(assuntoAtivo === a.id ? null : a.id)}>
                    {a.name}
                  </ChipDeFiltro>
                ))}
              </>
            )}
          </div>

          {visiveis.length === 0 ? (
            <EmptyState compact icon={Search} title="Nenhum livro com esses filtros." />
          ) : vista === "estante" ? (
            <div className="space-y-3">
              {secoes
                .filter((s) => s.itens.length > 0)
                .map((s) => (
                  <SecaoRecolhivel
                    key={s.status}
                    nome={s.label}
                    total={s.itens.length}
                    aberta={!fechadas.has(s.status)}
                    onAlternar={() => alternar(s.status)}
                    marca={<span aria-hidden="true" className={cn("size-2 rounded-full", PONTO[TOM_DO_STATUS[s.status]])} />}
                  >
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-x-4 gap-y-5">
                      {s.itens.map((l) => (
                        <LivroNaEstante key={l.id} livro={l} urlDe={urlDaCapa} />
                      ))}
                    </div>
                  </SecaoRecolhivel>
                ))}
            </div>
          ) : vista === "quadro" ? (
            <KanbanBoard
              aria-label="Quadro de livros"
              columns={colunas}
              getKey={(l) => l.id}
              onMove={(id, para) => void atualizar(id, { status: para as Status })}
              renderCard={(l) => (
                <Link
                  to={caminhoDaPagina(l)}
                  draggable={false}
                  className="glass-inner flex gap-2.5 rounded-lg p-2.5 transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <CapaDoLivro pagina={l} urlDe={urlDaCapa} className="w-10 shrink-0 self-start rounded-sm" />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="line-clamp-3 break-words text-sm font-medium leading-snug text-foreground">{l.title}</span>
                    {l.author && <span className="truncate text-xs text-muted-foreground">{l.author}</span>}
                    <ResumoDoLivro livro={l} />
                  </span>
                </Link>
              )}
            />
          ) : (
            <TabelaDeLivros livros={secoes.flatMap((s) => s.itens)} frases={frasesPorLivro} />
          )}
        </div>
      )}
      <NovoLivroDialog aberto={novoAberto} onFechar={() => setNovoAberto(false)} paginas={paginas} criar={criar} />
    </>
  );
};

export default LivrosPage;
