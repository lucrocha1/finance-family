import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderKanban, Plus } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useToday } from "@/hooks/useToday";
import { AreasDaTela } from "../components/AreasDaTela";
import { CartaoProjeto } from "../components/CartaoProjeto";
import { ProjetoDialog, type DadosDoProjeto } from "../components/ProjetoDialog";
import { useAreas } from "../hooks/useAreas";
import { useAreaEscolhida } from "../hooks/useEscolhasDaTela";
import { useProjetos } from "../hooks/useProjetos";
import { useTarefas } from "../hooks/useTarefas";
import { isoDoDia } from "../lib/datas";
import { ordenarProjetos } from "../lib/projetos";
import type { Task } from "../lib/tipos";

// Projetos: cartões dos ativos (em andamento, planejados, pausados) ou dos concluídos.
// Desenho: docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md ("Projetos").

type Aba = "ativos" | "concluidos";

const ProjetosPage = () => {
  const hoje = isoDoDia(useToday());
  const navigate = useNavigate();
  const areasApi = useAreas();
  const projetosApi = useProjetos();
  // As tarefas soltas: apagar uma área diz quantas ficam sem ela.
  const tarefasApi = useTarefas();
  const [areaId, escolherArea] = useAreaEscolhida(areasApi.areas);
  const [aba, setAba] = useState<Aba>("ativos");
  const [criando, setCriando] = useState(false);

  const tarefasPorProjeto = useMemo(() => {
    const mapa = new Map<string, Task[]>();
    for (const t of projetosApi.tarefasDeProjetos) {
      if (t.project_id) mapa.set(t.project_id, [...(mapa.get(t.project_id) ?? []), t]);
    }
    return mapa;
  }, [projetosApi.tarefasDeProjetos]);

  if (areasApi.loading || projetosApi.loading) return <PageSkeleton />;

  const lista = ordenarProjetos(projetosApi.projetos, aba).filter((p) => areaId === null || p.area_id === areaId);

  const criar = async (dados: DadosDoProjeto) => {
    const novo = await projetosApi.criar(dados);
    if (!novo) return;
    setCriando(false);
    navigate(`/tarefas/projetos/${novo.id}`);
  };

  const botaoNovoProjeto = (
    <Button size="pill" onClick={() => setCriando(true)}>
      <Plus aria-hidden="true" />
      Novo projeto
    </Button>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        actions={
          <>
            <SegmentedControl<Aba>
              aria-label="Situação dos projetos"
              value={aba}
              onChange={setAba}
              options={[
                { value: "ativos", label: "Ativos" },
                { value: "concluidos", label: "Concluídos" },
              ]}
            />
            {botaoNovoProjeto}
          </>
        }
      >
        <AreasDaTela
          api={areasApi}
          selecionada={areaId}
          onSelecionar={escolherArea}
          tarefas={tarefasApi.tarefas}
          projetos={projetosApi.projetos}
          onApagou={() => {
            void projetosApi.recarregar();
            void tarefasApi.recarregar();
          }}
        />
      </PageHeader>

      {lista.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => (
            <CartaoProjeto
              key={p.id}
              projeto={p}
              area={areasApi.areas.find((a) => a.id === p.area_id) ?? null}
              tarefas={tarefasPorProjeto.get(p.id) ?? []}
              hoje={hoje}
            />
          ))}
        </div>
      ) : projetosApi.projetos.length === 0 ? (
        <EmptyState icon={FolderKanban} title="Nenhum projeto ainda" action={botaoNovoProjeto} />
      ) : (
        <EmptyState icon={FolderKanban} title={aba === "concluidos" ? "Nenhum projeto concluído" : "Nenhum projeto por aqui"} />
      )}

      <ProjetoDialog open={criando} onOpenChange={setCriando} areas={areasApi.areas} onCriarArea={areasApi.criar} onSalvar={criar} />
    </div>
  );
};

export default ProjetosPage;
