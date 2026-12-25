import { useMemo, useRef, useState } from "react";
import { Plus, Quote, Search } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { CampoDeBusca } from "../components/CampoDeBusca";
import { CartaoDeFrase } from "../components/CartaoDeFrase";
import { ChipDeFiltro } from "../components/ChipDeFiltro";
import { FalhaAoCarregar } from "../components/FalhaAoCarregar";
import { FraseDoDia } from "../components/FraseDoDia";
import { LateralDaFrase } from "../components/LateralDaFrase";
import { NovaFraseDialog } from "../components/NovaFraseDialog";
import { useAssuntos } from "../hooks/useAssuntos";
import { usePaginas } from "../hooks/usePaginas";
import { diaDeSaoPaulo } from "../lib/dia";
import { filtrarFrases, fraseDoDia, novaFrase, type DadosDaFrase, type FiltroDeFrases } from "../lib/frases";
import { normalizarTitulo } from "../lib/links";
import { contarCitacoes } from "../lib/rede";
import type { Pagina } from "../lib/tipos";

// Frases: a do dia, os cartões e, no computador, a escolhida ao lado.
// Desenho: docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md ("Frases").

const FILTROS: { valor: FiltroDeFrases; label: string }[] = [
  { valor: "todas", label: "Todas" },
  { valor: "livros", label: "De livros" },
  { valor: "conteudos", label: "De conteúdos" },
  { valor: "soltas", label: "Soltas" },
];

const FrasesPage = () => {
  const mobile = useIsMobile();
  const { paginas, links, loading, erro, criar, recarregar } = usePaginas();
  const { assuntos } = useAssuntos();
  const [filtro, setFiltro] = useState<FiltroDeFrases>("todas");
  const [busca, setBusca] = useState("");
  // Quantas vezes "Outra" foi tocado: vale só enquanto a tela está aberta.
  const [passo, setPasso] = useState(0);
  const [escolhidaId, setEscolhidaId] = useState<string | null>(null);
  const [novaAberta, setNovaAberta] = useState(false);
  const botaoDeNova = useRef<HTMLButtonElement>(null);

  const hoje = diaDeSaoPaulo();
  const porId = useMemo(() => new Map(paginas.map((p) => [p.id, p])), [paginas]);
  const frases = useMemo(() => paginas.filter((p) => p.kind === "frase"), [paginas]);
  const visiveis = useMemo(() => filtrarFrases(paginas, filtro, busca), [paginas, filtro, busca]);
  const citacoes = useMemo(() => contarCitacoes(links), [links]);
  const doDia = useMemo(() => fraseDoDia(frases, hoje, passo), [frases, hoje, passo]);
  const temOutra = useMemo(() => fraseDoDia(frases, hoje, passo + 1) !== doDia, [frases, hoje, passo, doDia]);

  if (loading) return <PageSkeleton />;
  if (erro) return <FalhaAoCarregar onTentar={recarregar} />;

  const origemDe = (f: Pagina) => (f.source_note_id ? (porId.get(f.source_note_id) ?? null) : null);
  const citam = (f: Pagina) => citacoes.get(normalizarTitulo(f.title)) ?? 0;
  // A escolhida continua ao lado quando sai do filtro. Some só se deixou de existir.
  const escolhida = frases.find((f) => f.id === escolhidaId) ?? null;
  const guardar = async (d: DadosDaFrase) =>
    (await criar(novaFrase(d, d.source_note_id ? (porId.get(d.source_note_id) ?? null) : null))) !== null;

  const botaoNova = (
    <Button ref={botaoDeNova} className="rounded-full" onClick={() => setNovaAberta(true)}>
      <Plus aria-hidden="true" /> Nova frase
    </Button>
  );

  // A janela fica fora do "vazio ou lista": a primeira frase não pode remontá-la no meio da gravação.
  return (
    <>
      {frases.length === 0 ? (
        <EmptyState
          icon={Quote}
          title="Nenhuma frase ainda"
          description="Guarde as frases que ficaram com você: de livros, cursos, vídeos ou de alguém."
          action={botaoNova}
        />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <PageHeader
              description="Frases que ficaram com você: de livros, cursos, vídeos ou de alguém."
              actions={botaoNova}
            />
            {doDia && (
              <FraseDoDia
                frase={doDia}
                origem={origemDe(doDia)}
                hoje={hoje}
                onOutra={temOutra ? () => setPasso((p) => p + 1) : undefined}
                onVer={mobile ? undefined : () => setEscolhidaId(doDia.id)}
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <CampoDeBusca rotulo="Buscar nas frases" placeholder="Buscar nas frases" valor={busca} onMudar={setBusca} />
              {FILTROS.map((f) => (
                <ChipDeFiltro key={f.valor} ativo={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
                  {f.label}
                </ChipDeFiltro>
              ))}
            </div>
            {visiveis.length === 0 ? (
              <EmptyState compact icon={Search} title="Nenhuma frase encontrada." />
            ) : (
              <ul aria-label="Frases" className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3">
                {visiveis.map((f) => (
                  <li key={f.id} className="min-w-0">
                    <CartaoDeFrase
                      frase={f}
                      origem={origemDe(f)}
                      citam={citam(f)}
                      escolhida={f.id === escolhidaId}
                      onEscolher={mobile ? undefined : () => setEscolhidaId(f.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!mobile && (
            <aside
              aria-label="Frase escolhida"
              className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-3rem)] lg:w-80 lg:shrink-0 lg:overflow-y-auto xl:w-96"
            >
              {escolhida ? (
                <LateralDaFrase
                  key={escolhida.id}
                  frase={escolhida}
                  origem={origemDe(escolhida)}
                  assunto={assuntos.find((a) => a.id === escolhida.subject_id)?.name ?? null}
                  citam={citam(escolhida)}
                />
              ) : (
                <p className="glass rounded-xl p-4.5 text-sm text-muted-foreground">Escolha uma frase para ver de onde ela veio e quem a cita.</p>
              )}
              <section aria-label="Como citar numa página" className="glass flex flex-col gap-1.5 rounded-xl p-4">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Como citar numa página</h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Digite <span className="tabular-nums text-foreground/90">[[</span> e o começo da frase. Ela entra inteira, com a origem embaixo, e
                  continua ligada: corrigir a frase aqui muda em todas as páginas.
                </p>
              </section>
            </aside>
          )}
        </div>
      )}
      <NovaFraseDialog aberto={novaAberta} botao={botaoDeNova} paginas={paginas} onGuardar={guardar} onFechar={() => setNovaAberta(false)} />
    </>
  );
};

export default FrasesPage;
