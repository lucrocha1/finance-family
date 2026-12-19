import { useMemo, useState } from "react";
import { ListTodo, Plus, Search } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToday } from "@/hooks/useToday";
import { AreasDaTela } from "../components/AreasDaTela";
import { FiltroDePeriodo } from "../components/FiltroDePeriodo";
import { NovaTarefaInput } from "../components/NovaTarefaInput";
import { PainelDaTarefaAberta } from "../components/PainelDaTarefaAberta";
import { VistaDasTarefas } from "../components/VistaDasTarefas";
import { useAreas } from "../hooks/useAreas";
import { useEntregaveis } from "../hooks/useEntregaveis";
import { useAreaEscolhida, usePeriodoEscolhido, useVistaDasTarefas, VISTAS, type Vista } from "../hooks/useEscolhasDaTela";
import { useProjetos } from "../hooks/useProjetos";
import { useItemNaRota } from "@/hooks/useItemNaRota";
import { useTarefas } from "../hooks/useTarefas";
import { isoDoDia } from "../lib/datas";
import { agruparAbertas, filtrarTarefas } from "../lib/filtros";
import { filtrarPorPeriodo, intervaloDoPeriodo } from "../lib/periodo";
import type { Task } from "../lib/tipos";

// Tarefas: todas as tarefas soltas e as dos projetos em andamento ou planejados, por data.
// Desenho: docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md ("Tarefas").

const TODOS = "todos";
const SEM = "sem";

const TarefasPage = () => {
  const hoje = isoDoDia(useToday());
  const areasApi = useAreas();
  const projetosApi = useProjetos();
  const entregaveisApi = useEntregaveis();
  const tarefasApi = useTarefas();
  const { vista, mudarVista, temQuadro } = useVistaDasTarefas();
  const [areaId, escolherArea] = useAreaEscolhida(areasApi.areas);
  const [periodo, escolherPeriodo] = usePeriodoEscolhido();
  const painel = useItemNaRota("tarefa");
  const [projetoEscolhido, setProjetoEscolhido] = useState(TODOS);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const [todasAsFeitas, setTodasAsFeitas] = useState(false);

  const projetosPorId = useMemo(() => new Map(projetosApi.projetos.map((p) => [p.id, p])), [projetosApi.projetos]);
  const nomesDasAreas = useMemo(() => new Map(areasApi.areas.map((a) => [a.id, a.name])), [areasApi.areas]);

  const nomesDosEntregaveis = useMemo(() => new Map(entregaveisApi.entregaveis.map((e) => [e.id, e.name])), [entregaveisApi.entregaveis]);

  if (areasApi.loading || projetosApi.loading || tarefasApi.loading || entregaveisApi.loading) return <PageSkeleton />;

  // O filtro de projeto mostra só os em andamento e os planejados; um que saiu da lista volta para Todos.
  const projetosDoFiltro = projetosApi.projetos.filter((p) => p.status === "em_andamento" || p.status === "planejado");
  const projeto =
    projetoEscolhido === TODOS || projetoEscolhido === SEM || projetosDoFiltro.some((p) => p.id === projetoEscolhido)
      ? projetoEscolhido
      : TODOS;
  const filtradas = filtrarPorPeriodo(
    filtrarTarefas(tarefasApi.tarefas, projetosPorId, { areaId, projeto, busca }),
    intervaloDoPeriodo(periodo, hoje),
    hoje,
  );
  const grupos = agruparAbertas(filtradas, hoje);
  const abertas = grupos.reduce((n, g) => n + g.tarefas.length, 0);
  const paraHoje = grupos.filter((g) => g.id === "atrasadas" || g.id === "hoje").reduce((n, g) => n + g.tarefas.length, 0);

  const contextoDe = (t: Task) => {
    if (t.project_id) {
      const nome = projetosPorId.get(t.project_id)?.name ?? null;
      const entregavel = t.deliverable_id ? nomesDosEntregaveis.get(t.deliverable_id) : null;
      return nome && entregavel ? `${nome} · ${entregavel}` : nome;
    }
    return t.area_id ? (nomesDasAreas.get(t.area_id) ?? null) : null;
  };

  // A tarefa nasce com a área e o projeto do filtro. Se não gravar, o campo volta com o texto.
  const criarTarefa = async (title: string) => {
    const nova = await tarefasApi.criar({ title, area_id: areaId, project_id: projeto === TODOS || projeto === SEM ? null : projeto });
    if (!nova) throw new Error("A tarefa não foi criada.");
  };

  // Só passa a mostrar todas quando as antigas chegaram; se a leitura falhar, o botão fica.
  const verTodasAsFeitas = async () => {
    if (await tarefasApi.carregarFechadasAntigas()) setTodasAsFeitas(true);
  };

  const botaoNovaTarefa = (
    <Button size="pill" onClick={() => setCriando(true)}>
      <Plus aria-hidden="true" />
      Nova tarefa
    </Button>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        description={
          <>
            <span className="tabular-nums text-foreground">{abertas}</span> {abertas === 1 ? "aberta" : "abertas"} ·{" "}
            <span className="tabular-nums text-foreground">{paraHoje}</span> para hoje
          </>
        }
        actions={
          <>
            {temQuadro && <SegmentedControl<Vista> aria-label="Vista" value={vista} onChange={mudarVista} options={VISTAS} />}
            {botaoNovaTarefa}
          </>
        }
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 lg:flex-1">
            <AreasDaTela
              api={areasApi}
              selecionada={areaId}
              onSelecionar={escolherArea}
              tarefas={tarefasApi.tarefas}
              projetos={projetosApi.projetos}
              onApagou={() => {
                void tarefasApi.recarregar();
                void projetosApi.recarregar();
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FiltroDePeriodo periodo={periodo} hoje={hoje} onChange={escolherPeriodo} />
            <Select value={projeto} onValueChange={setProjetoEscolhido}>
              <SelectTrigger aria-label="Projeto" className="h-9 w-auto min-w-40 gap-1.5 rounded-full">
                <span className="text-muted-foreground">Projeto:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos</SelectItem>
                <SelectItem value={SEM}>Sem projeto</SelectItem>
                {projetosDoFiltro.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Buscar tarefa"
                placeholder="Buscar…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="h-9 w-48 rounded-full pl-9"
              />
            </div>
          </div>
        </div>
      </PageHeader>

      {criando && <NovaTarefaInput autoFocus onCriar={criarTarefa} onFechar={() => setCriando(false)} />}

      <VistaDasTarefas
        vista={vista}
        tarefas={filtradas}
        hoje={hoje}
        checklist={tarefasApi.checklist}
        contextoDe={contextoDe}
        onAtualizar={(id, patch) => void tarefasApi.atualizar(id, patch)}
        onAbrir={(t) => painel.abrir(t.id)}
        feitas={todasAsFeitas ? "todas" : "recentes"}
        onVerTodasFeitas={todasAsFeitas ? undefined : () => void verTodasAsFeitas()}
        className="glass-card rounded-xl p-3 md:p-4"
        vazio={
          <EmptyState
            icon={ListTodo}
            title={periodo.tipo === "todas" ? "Nenhuma tarefa por aqui" : "Nenhuma tarefa neste período"}
            action={!criando && botaoNovaTarefa}
          />
        }
      />

      <PainelDaTarefaAberta
        id={painel.aberta}
        onFechar={painel.fechar}
        onNaoAchou={painel.tirar}
        api={tarefasApi}
        areas={areasApi.areas}
        projetos={projetosApi.projetos}
        entregaveis={entregaveisApi.entregaveis}
        hoje={hoje}
      />
    </div>
  );
};

export default TarefasPage;
