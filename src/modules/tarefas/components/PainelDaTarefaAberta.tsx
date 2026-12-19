import { useEffect } from "react";

import type { useTarefas } from "../hooks/useTarefas";
import type { Area, Deliverable, Project } from "../lib/tipos";
import { PainelTarefa } from "./PainelTarefa";

type ApiDeTarefas = ReturnType<typeof useTarefas>;

// O painel da tarefa aberta pelo endereço (?tarefa=<id>), ligado à leitura e gravação da tela.
export const PainelDaTarefaAberta = ({
  id,
  onFechar,
  onNaoAchou,
  api,
  areas,
  projetos,
  entregaveis,
  hoje,
}: {
  id: string | null;
  onFechar: () => void;
  /** O endereço aponta para uma tarefa que a tela não tem (apagada, fechada há muito, id quebrado). */
  onNaoAchou: () => void;
  api: ApiDeTarefas;
  areas: Area[];
  projetos: Project[];
  entregaveis: Deliverable[];
  hoje: string;
}) => {
  const tarefa = id ? (api.tarefas.find((t) => t.id === id) ?? null) : null;
  const itens = tarefa ? (api.checklist.get(tarefa.id) ?? []) : [];
  // Projeto concluído não recebe tarefa nova; o da própria tarefa fica na lista para aparecer no campo.
  const opcoes = projetos.filter((p) => p.status !== "concluido" || p.id === tarefa?.project_id);

  // A tela só monta o painel com as tarefas já lidas: id sem tarefa é um endereço que não leva a nada.
  const naoAchou = id !== null && tarefa === null;
  useEffect(() => {
    if (naoAchou) onNaoAchou();
  }, [naoAchou, onNaoAchou]);

  return (
    <PainelTarefa
      tarefa={tarefa}
      checklist={itens}
      areas={areas}
      projetos={opcoes}
      entregaveis={entregaveis}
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
      onAdicionar={(content) => (tarefa ? api.adicionarItem(tarefa.id, content) : Promise.resolve(false))}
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
