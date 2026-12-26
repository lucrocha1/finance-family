import { useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Network, Plus, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePreferencia } from "@/hooks/usePreferencia";
import { cn } from "@/lib/utils";
import { FalhaAoCarregar } from "../components/FalhaAoCarregar";
import { FormaDoTipo } from "../components/FormaDoTipo";
import { Grafo, type ControlesDoGrafo } from "../components/grafo/Grafo";
import { LateralDoGrafo } from "../components/LateralDoGrafo";
import { useMaterias } from "../hooks/useMaterias";
import { usePaginas } from "../hooks/usePaginas";
import { filtrarPorTitulo } from "../lib/links";
import { caminhoDaPagina, caminhoDoNo, type TipoDeNo } from "../lib/nomes";
import { filtrarRede, ligacoesDe, montarRede, vizinhanca } from "../lib/rede";
import type { TipoDePagina } from "../lib/tipos";

// Grafo: a rede das páginas e das ligações entre elas.
// Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md ("Grafo");
// os livros e as frases, em 2026-12-22-flow-livros-frases-design.md.

type Modo = "tudo" | "ao-redor";
const TIPOS: { value: TipoDeNo; label: string }[] = [
  { value: "nota", label: "Notas" },
  { value: "conteudo", label: "Aprendizado" },
  { value: "livro", label: "Livros" },
  { value: "frase", label: "Frases" },
  { value: "materia", label: "Matérias" },
];
const ESPERA_DA_PREVIA = 120;

// Guarda os tipos escondidos, não os ligados: um tipo novo já aparece para quem tinha escolhido antes.
const tiposVisiveis = (escondidos: string): Set<TipoDeNo> => {
  const fora = escondidos.split(",");
  return new Set(TIPOS.map((t) => t.value).filter((v) => !fora.includes(v)));
};

const GrafoPage = () => {
  const navigate = useNavigate();
  const { paginas, links, loading, erro, criar, previa, recarregar } = usePaginas();
  const { materias } = useMaterias();
  const [modoSalvo, salvarModo] = usePreferencia<string>("flow.conhecimento.grafo.modo", "tudo");
  const [escondidos, salvarEscondidos] = usePreferencia<string>("flow.conhecimento.grafo.escondidos", "");
  const [niveis, setNiveis] = useState<1 | 2>(1);
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [pairada, setPairada] = useState<string | null>(null);
  const [trecho, setTrecho] = useState<{ id: string; texto: string } | null>(null);
  const controles = useRef<ControlesDoGrafo>(null);
  const [criando, setCriando] = useState(false);
  const criandoEmVoo = useRef(false);

  const modo: Modo = modoSalvo === "ao-redor" ? "ao-redor" : "tudo";
  const tipos = useMemo(() => tiposVisiveis(escondidos), [escondidos]);

  const completa = useMemo(() => montarRede(paginas, links, materias), [paginas, links, materias]);
  const temMateria = completa.nos.some((n) => n.kind === "materia");
  const porTipo = useMemo(() => filtrarRede(completa, tipos), [completa, tipos]);
  const sumiu = selecionada !== null && !porTipo.nos.some((n) => n.id === selecionada);
  const ativa = sumiu ? null : selecionada;
  const aoRedor = modo === "ao-redor";
  const rede = useMemo(
    () => (aoRedor && ativa !== null ? vizinhanca(porTipo, ativa, niveis) : porTipo),
    [aoRedor, ativa, porTipo, niveis],
  );
  const destaque = useMemo(
    () => {
      if (busca.trim() === "") return undefined;
      // A busca é de páginas: a matéria não acende.
      return new Set(filtrarPorTitulo(rede.nos.filter((n) => n.kind !== "materia"), busca).map((n) => n.id));
    },
    [rede, busca],
  );

  const emFoco = pairada ?? ativa;
  const noEmFoco = emFoco === null ? null : (completa.nos.find((n) => n.id === emFoco) ?? null);
  const idDoFoco = noEmFoco?.id ?? null;
  // Só de passagem (prévia) espera um pouco; a selecionada carrega já. A função vem por ref: a
  // identidade dela não pode recomeçar a busca.
  const soDePassagem = pairada !== null && pairada !== ativa;
  const previaRef = useRef(previa);
  previaRef.current = previa;
  useEffect(() => {
    if (idDoFoco === null) return;
    let vivo = true;
    const buscar = () =>
      void previaRef.current(idDoFoco).then((p) => {
        if (!vivo || !p) return;
        setTrecho((atual) => (atual && atual.id === idDoFoco && atual.texto === p.trecho ? atual : { id: idDoFoco, texto: p.trecho }));
      });
    const espera = soDePassagem ? setTimeout(buscar, ESPERA_DA_PREVIA) : null;
    if (espera === null) buscar();
    return () => {
      vivo = false;
      if (espera !== null) clearTimeout(espera);
    };
  }, [idDoFoco, soDePassagem]);

  const ligacoes = useMemo(() => (idDoFoco ? ligacoesDe(completa, idDoFoco) : { ligaPara: [], citadoEm: [] }), [completa, idDoFoco]);
  const nosPorId = useMemo(() => new Map(completa.nos.map((n) => [n.id, n])), [completa]);
  const comoNos = (ids: string[]) => ids.flatMap((id) => nosPorId.get(id) ?? []);

  const alternarTipo = (t: TipoDeNo) => {
    const novo = new Set(tipos);
    if (novo.has(t)) novo.delete(t);
    else novo.add(t);
    salvarEscondidos(TIPOS.filter((x) => !novo.has(x.value)).map((x) => x.value).join(","));
  };

  // Uma criação por vez (clique duplo não cria duas); a página nova abre com o foco no título.
  const novaPagina = async (kind: TipoDePagina) => {
    if (criandoEmVoo.current) return;
    criandoEmVoo.current = true;
    setCriando(true);
    try {
      const p = await criar({ kind });
      if (p) navigate(caminhoDaPagina(p), { state: { focoNoTitulo: true } });
    } finally {
      criandoEmVoo.current = false;
      setCriando(false);
    }
  };

  if (loading) return <PageSkeleton />;
  if (erro) return <FalhaAoCarregar onTentar={recarregar} />;

  if (paginas.length === 0) {
    return (
      <EmptyState
        icon={Network}
        title="Nada no Second Brain ainda"
        description="Crie páginas e ligue-as com [[títulos]] para ver a rede aparecer."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button className="rounded-full" disabled={criando} onClick={() => void novaPagina("nota")}>
              <Plus aria-hidden="true" /> Nova nota
            </Button>
            <Button variant="outline" className="rounded-full" disabled={criando} onClick={() => void novaPagina("conteudo")}>
              <Plus aria-hidden="true" /> Novo conteúdo
            </Button>
          </div>
        }
      />
    );
  }

  const escolher = (id: string | null) => setSelecionada(id);
  const quantasPaginas = rede.nos.filter((n) => n.kind !== "materia").length;
  const botaoDeZoom = "flex size-9 items-center justify-center rounded-full bg-white/6 text-foreground transition-colors hover:bg-white/10";

  return (
    <div className="flex min-h-[560px] flex-col gap-4 lg:h-[calc(100dvh-7rem)]">
      <PageHeader
        description={`${quantasPaginas} ${quantasPaginas === 1 ? "página" : "páginas"} · ${rede.arestas.length} ${rede.arestas.length === 1 ? "ligação" : "ligações"}`}
        actions={
          <>
            <SegmentedControl<Modo>
              aria-label="Mostrar"
              value={modo}
              onChange={salvarModo}
              options={[
                { value: "tudo", label: "Tudo" },
                { value: "ao-redor", label: "Ao redor da selecionada" },
              ]}
            />
            {aoRedor && (
              <SegmentedControl<"1" | "2">
                aria-label="Profundidade"
                size="sm"
                value={String(niveis) as "1" | "2"}
                onChange={(v) => setNiveis(v === "2" ? 2 : 1)}
                options={[
                  { value: "1", label: "1 nível" },
                  { value: "2", label: "2 níveis" },
                ]}
              />
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative inline-flex items-center">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar no Second Brain"
              placeholder="Buscar página"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="h-10 w-56 rounded-full border-white/9 bg-white/4 pl-9 pr-4 text-sm"
            />
          </label>
          <div role="group" aria-label="Tipos" className="flex flex-wrap gap-1.5">
            {TIPOS.filter((t) => t.value !== "materia" || temMateria).map((t) => {
              const ligado = tipos.has(t.value);
              return (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={ligado}
                  onClick={() => alternarTipo(t.value)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors",
                    t.value === "materia" && "h-11 md:h-8",
                    ligado ? "bg-white/10 text-foreground" : "bg-white/4 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <FormaDoTipo kind={t.value} className={ligado ? "bg-foreground/70" : "bg-muted-foreground/50"} />
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" aria-label="Afastar" className={botaoDeZoom} onClick={() => controles.current?.zoom(-1)}>
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <button type="button" aria-label="Aproximar" className={botaoDeZoom} onClick={() => controles.current?.zoom(1)}>
              <Plus aria-hidden="true" className="size-4" />
            </button>
            <button type="button" aria-label="Centralizar" className={botaoDeZoom} onClick={() => controles.current?.centralizar()}>
              <Crosshair aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </PageHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <section aria-label="Second Brain" className="glass-card relative min-h-[420px] min-w-0 flex-1 overflow-hidden rounded-xl">
          {aoRedor && ativa === null && (
            <p className="absolute left-4 top-3 z-10 text-xs text-muted-foreground">Escolha uma página no Second Brain.</p>
          )}
          {/* No celular a altura vem do min-h, que não vale para o h-full do desenho: ele ocupa o painel por aqui. */}
          <div className="absolute inset-0">
            <Grafo
              ref={controles}
              rede={rede}
              selecionada={ativa}
              centro={aoRedor ? ativa : null}
              destaque={destaque}
              onSelecionar={escolher}
              onPairar={setPairada}
              onAbrir={(id) => {
                const n = nosPorId.get(id);
                if (n) navigate(caminhoDoNo(n));
              }}
              aria-label="Second Brain"
            />
          </div>
        </section>
        <div className="flex min-h-0 flex-col lg:w-80 lg:shrink-0">
          <LateralDoGrafo
            no={noEmFoco}
            previa={pairada !== null && pairada !== ativa}
            trecho={trecho && trecho.id === idDoFoco ? trecho.texto : null}
            ligaPara={comoNos(ligacoes.ligaPara)}
            citadoEm={comoNos(ligacoes.citadoEm)}
            onSelecionar={escolher}
            onAbrir={(n) => navigate(caminhoDoNo(n))}
          />
        </div>
      </div>
    </div>
  );
};

export default GrafoPage;
