import type { useTarefas } from "../hooks/useTarefas";
import type { Area, Project } from "../lib/tipos";
import { PainelTarefa } from "./PainelTarefa";

type ApiDeTarefas = ReturnType<typeof useTarefas>;

// O painel da tarefa aberta pelo endereço (?tarefa=<id>), ligado à leitura e gravação da tela.
export const PainelDaTarefaAberta = ({
  id,
  onFechar,
  api,
  areas,
  projetos,
  hoje,
}: {
  id: string | null;
  onFechar: () => void;
  api: ApiDeTarefas;
  areas: Area[];
  projetos: Project[];
  hoje: string;
}) => {
  const tarefa = id ? (api.tarefas.find((t) => t.id === id) ?? null) : null;
  const itens = tarefa ? (api.checklist.get(tarefa.id) ?? []) : [];
  // Projeto concluído não recebe tarefa nova; o da própria tarefa fica na lista para aparecer no campo.
  const opcoes = projetos.filter((p) => p.status !== "concluido" || p.id === tarefa?.project_id);

  return (
    <PainelTarefa
      tarefa={tarefa}
      checklist={itens}
      areas={areas}
      projetos={opcoes}
      hoje={hoje}
      onOpenChange={(aberto) => {
        if (!aberto) onFechar();
      }}
      // O rascunho gravado ao trocar de tarefa é da anterior: vale o id que o painel manda.
      onChange={(patch, dono) => {
        const alvo = dono ?? tarefa?.id;
        if (alvo) void api.atualizar(alvo, patch);
      }}
      onCancelar={() => {
        if (tarefa) void api.atualizar(tarefa.id, { status: "cancelado" });
      }}
      onApagar={() => {
        if (!tarefa) return;
        onFechar();
        void api.apagar(tarefa.id);
      }}
      onAdicionar={(content) => {
        if (tarefa) void api.adicionarItem(tarefa.id, content);
      }}
      onAlternar={(itemId) => {
        const item = itens.find((i) => i.id === itemId);
        if (item) void api.atualizarItem(itemId, { done: !item.done });
      }}
      onEditar={(itemId, content) => void api.atualizarItem(itemId, { content })}
      onMover={(itemId, direcao) => void api.moverItem(itemId, direcao)}
      onRemover={(itemId) => void api.removerItem(itemId)}
    />
  );
};
