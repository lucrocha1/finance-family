import { useEffect, useMemo, useRef, useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { NotebookText, Plus, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePreferencia } from "@/hooks/usePreferencia";
import { FalhaAoCarregar } from "../components/FalhaAoCarregar";
import { useAssuntos } from "../hooks/useAssuntos";
import { useMaterias } from "../hooks/useMaterias";
import { usePaginas } from "../hooks/usePaginas";
import { caminhoDaPagina, TIPO_LABEL } from "../lib/nomes";
import { montarRede } from "../lib/rede";
import type { Pagina } from "../lib/tipos";

// Notas: a lista das páginas, da editada por último para trás, com busca e filtros.
// Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md ("Notas").

type Vista = "notas" | "tudo";
const TODOS = "todos";
const SEM_MATERIA = "sem";
// No celular a opção tem o tamanho de um toque.
const OPCAO = "min-h-11 md:min-h-0";
const ESPERA_DA_BUSCA_MS = 250;

function quandoMudou(iso: string): string {
  const dias = differenceInCalendarDays(new Date(), parseISO(iso));
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias <= 6) return `há ${dias} dias`;
  return format(parseISO(iso), "dd/MM/yyyy");
}

const NotasPage = () => {
  const navigate = useNavigate();
  const { paginas, links, loading, erro, criar, buscar, recarregar } = usePaginas();
  const { assuntos } = useAssuntos();
  const { materias } = useMaterias();
  const [vistaSalva, salvarVista] = usePreferencia<string>("flow.conhecimento.notas.vista", "notas");
  const vista: Vista = vistaSalva === "tudo" ? "tudo" : "notas";
  const [busca, setBusca] = useState("");
  const [assunto, setAssunto] = useState(TODOS);
  const [tag, setTag] = useState(TODOS);
  const [materia, setMateria] = useState(TODOS);
  const [achados, setAchados] = useState<{ q: string; itens: { id: string; trecho: string }[] } | null>(null);
  const [criando, setCriando] = useState(false);
  const emVoo = useRef(false);

  const q = busca.trim();
  const buscando = q.length >= 2;

  useEffect(() => {
    if (q.length < 2) return;
    let ativo = true;
    const espera = setTimeout(() => {
      void buscar(q).then((itens) => {
        if (ativo) setAchados({ q, itens });
      });
    }, ESPERA_DA_BUSCA_MS);
    return () => {
      ativo = false;
      clearTimeout(espera);
    };
  }, [q, buscar]);

  const ligacoes = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of montarRede(paginas, links).nos) m.set(n.id, n.ligacoes);
    return m;
  }, [paginas, links]);

  const daVista = useMemo(() => paginas.filter((p) => vista === "tudo" || p.kind === "nota"), [paginas, vista]);
  const tagsDisponiveis = useMemo(() => [...new Set(daVista.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b, "pt-BR")), [daVista]);
  const nomeDoAssunto = useMemo(() => new Map(assuntos.map((a) => [a.id, a.name])), [assuntos]);

  const nomeDaMateria = useMemo(() => new Map(materias.map((m) => [m.id, m.short_name])), [materias]);

  const passaNaMateria = (p: Pagina) =>
    materia === TODOS || (materia === SEM_MATERIA ? !p.college_course_id : p.college_course_id === materia);
  const passaNosFiltros = (p: Pagina) =>
    (assunto === TODOS || p.subject_id === assunto) && (tag === TODOS || p.tags.includes(tag)) && passaNaMateria(p);
  const ordenadas = useMemo(() => [...daVista].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [daVista]);

  const trechos = new Map<string, string>();
  let linhas: Pagina[];
  if (buscando) {
    const porId = new Map(daVista.map((p) => [p.id, p]));
    const itens = achados && achados.q === q ? achados.itens : [];
    linhas = [];
    for (const it of itens) {
      const p = porId.get(it.id);
      if (p && passaNosFiltros(p)) {
        linhas.push(p);
        trechos.set(p.id, it.trecho);
      }
    }
  } else {
    linhas = ordenadas.filter(passaNosFiltros);
  }
  const aguardando = buscando && !(achados && achados.q === q);

  const novaNota = async () => {
    if (emVoo.current) return;
    emVoo.current = true;
    setCriando(true);
    try {
      const p = await criar({ kind: "nota" });
      if (p) navigate(caminhoDaPagina(p), { state: { focoNoTitulo: true } });
    } finally {
      emVoo.current = false;
      setCriando(false);
    }
  };

  if (loading) return <PageSkeleton />;
  if (erro) return <FalhaAoCarregar onTentar={recarregar} />;

  const botaoNova = (
    <Button className="rounded-full" disabled={criando} onClick={() => void novaNota()}>
      <Plus aria-hidden="true" /> Nova nota
    </Button>
  );

  const semNotas = { icon: NotebookText, title: "Nenhuma nota ainda", description: "Escreva a primeira e ligue-a às outras páginas com [[títulos]]." };
  if (paginas.length === 0) return <EmptyState {...semNotas} action={botaoNova} />;

  return (
    <div className="space-y-4">
      <PageHeader
        description={`${daVista.length} ${daVista.length === 1 ? "página" : "páginas"}`}
        actions={
          <>
            <SegmentedControl<Vista>
              aria-label="Mostrar"
              value={vista}
              onChange={salvarVista}
              options={[
                { value: "notas", label: "Notas" },
                { value: "tudo", label: "Tudo" },
              ]}
            />
            {botaoNova}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative inline-flex items-center">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar nas notas"
              placeholder="Buscar no título e no texto"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="h-10 w-64 rounded-full border-white/9 bg-white/4 pl-9 pr-4 text-sm"
            />
          </label>
          <Select value={assunto} onValueChange={setAssunto}>
            <SelectTrigger aria-label="Assunto" className="h-10 w-44 rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos os assuntos</SelectItem>
              {assuntos.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={tag} onValueChange={setTag}>
            <SelectTrigger aria-label="Tag" className="h-10 w-40 rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas as tags</SelectItem>
              {tagsDisponiveis.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {materias.length > 0 && (
            <Select value={materia} onValueChange={setMateria}>
              <SelectTrigger aria-label="Matéria" className="h-11 w-48 rounded-full md:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS} className={OPCAO}>
                  Todas as matérias
                </SelectItem>
                <SelectItem value={SEM_MATERIA} className={OPCAO}>
                  Sem matéria
                </SelectItem>
                {materias.map((m) => (
                  <SelectItem key={m.id} value={m.id} className={OPCAO}>
                    {m.short_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </PageHeader>

      {/* Sem notas, mas com livros ou frases: o topo fica, para dar para ver tudo. */}
      {daVista.length === 0 ? (
        <EmptyState compact {...semNotas} />
      ) : linhas.length === 0 ? (
        aguardando ? null : (
          <EmptyState
            compact
            icon={Search}
            title={buscando ? `Nada encontrado para «${q}».` : "Nenhuma página com esses filtros."}
          />
        )
      ) : (
        <ul className="glass divide-y divide-white/6 rounded-xl">
          {linhas.map((p) => {
            const n = ligacoes.get(p.id) ?? 0;
            const assuntoDaLinha = p.subject_id ? nomeDoAssunto.get(p.subject_id) : undefined;
            const materiaDaLinha = p.college_course_id ? nomeDaMateria.get(p.college_course_id) : undefined;
            const meta = [materiaDaLinha, assuntoDaLinha, ...p.tags].filter(Boolean).join(" · ");
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => navigate(caminhoDaPagina(p))}
                  className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-white/4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block truncate text-sm font-medium text-foreground">{p.title}</span>
                    {trechos.has(p.id) && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{trechos.get(p.id)}</span>}
                  </span>
                  {vista === "tudo" && <span className="text-xs text-muted-foreground">{TIPO_LABEL[p.kind]}</span>}
                  {meta && <span className="truncate text-xs text-muted-foreground">{meta}</span>}
                  <span className="tabular-nums text-xs text-muted-foreground">{n} {n === 1 ? "ligação" : "ligações"}</span>
                  <span className="tabular-nums text-xs text-faint">{quandoMudou(p.updated_at)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default NotasPage;
