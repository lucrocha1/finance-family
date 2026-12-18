import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FolderKanban, ListTodo, MoreHorizontal } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { useToday } from "@/hooks/useToday";
import { LateralDoProjeto } from "../components/LateralDoProjeto";
import { NovaTarefaInput } from "../components/NovaTarefaInput";
import { PainelDaTarefaAberta } from "../components/PainelDaTarefaAberta";
import { ProjetoDialog, type DadosDoProjeto } from "../components/ProjetoDialog";
import { VistaDasTarefas } from "../components/VistaDasTarefas";
import { useAreas } from "../hooks/useAreas";
import { useEntregaveis } from "../hooks/useEntregaveis";
import { useVistaDasTarefas, VISTAS, type Vista } from "../hooks/useEscolhasDaTela";
import { useProjetos } from "../hooks/useProjetos";
import { useTarefaNaRota } from "../hooks/useTarefaNaRota";
import { useTarefas } from "../hooks/useTarefas";
import { formatarData, isoDoDia, textoDoPrazoProjeto } from "../lib/datas";
import { PROJECT_STATUS_LABEL, type Project } from "../lib/tipos";

// Um projeto aberto: topo com as ações, as tarefas dele (lista ou quadro) e, ao lado, progresso, descrição e links.
// Desenho: docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md ("Um projeto aberto").

const COR_DO_PRAZO = { atrasado: "text-destructive", hoje: "text-warning", normal: "" } as const;

const textoDaConclusao = (abertas: number) =>
  abertas === 1
    ? "Ainda há 1 tarefa aberta. Concluir cancela essa tarefa."
    : `Ainda há ${abertas} tarefas abertas. Concluir cancela essas tarefas.`;

const textoDoApagar = (tarefas: number) => {
  if (tarefas === 0) return "Apagar o projeto? Não dá para desfazer.";
  if (tarefas === 1) return "Apagar o projeto e a tarefa dele? Não dá para desfazer.";
  return `Apagar o projeto e as ${tarefas} tarefas dele? Não dá para desfazer.`;
};

const ProjetoPage = () => {
  const { id = "" } = useParams();
  const hoje = isoDoDia(useToday());
  const navigate = useNavigate();
  const areasApi = useAreas();
  const projetosApi = useProjetos();
  const tarefasApi = useTarefas({ projectId: id });
  const entregaveisApi = useEntregaveis({ projectId: id });
  const { vista, mudarVista, temQuadro } = useVistaDasTarefas();
  const painel = useTarefaNaRota();
  const [editando, setEditando] = useState(false);
  const [confirmandoConclusao, setConfirmandoConclusao] = useState(false);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  // O [+] de um grupo: o campo de nova tarefa daquele entregável (`null` = o grupo "Sem entregável").
  const [novaEm, setNovaEm] = useState<{ id: string | null } | null>(null);

  if (areasApi.loading || projetosApi.loading || tarefasApi.loading || entregaveisApi.loading) return <PageSkeleton />;

  const projeto = projetosApi.projetos.find((p) => p.id === id);
  if (!projeto) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Projeto não encontrado"
        description="Ele pode ter sido apagado."
        action={
          <Button asChild variant="outline" size="pill">
            <Link to="/tarefas/projetos">Ver os projetos</Link>
          </Button>
        }
      />
    );
  }

  // Uma tarefa levada para outro projeto pelo painel sai daqui na hora.
  const tarefas = tarefasApi.tarefas.filter((t) => t.project_id === id);
  const abertas = tarefas.filter((t) => t.status === "a_fazer" || t.status === "fazendo").length;
  const area = areasApi.areas.find((a) => a.id === projeto.area_id);
  const concluido = projeto.status === "concluido";
  const prazo = projeto.due_date && !concluido ? textoDoPrazoProjeto(projeto.due_date, hoje) : null;
  const atualizar = (patch: Partial<Project>) => void projetosApi.atualizar(id, patch);

  // Concluir cancela as tarefas abertas no banco: a lista relê depois.
  const concluirAgora = async () => {
    const canceladas = await projetosApi.concluir(id);
    if (canceladas === null) return;
    toast.success("Projeto concluído.");
    await tarefasApi.recarregar();
  };
  const pedirConclusao = () => {
    if (abertas > 0) setConfirmandoConclusao(true);
    else void concluirAgora();
  };

  // Concluído pelo Editar passa pela mesma conclusão (e pela confirmação, se houver tarefas abertas).
  // Se não gravar, o diálogo fica aberto com o que foi digitado.
  const salvarEdicao = async (dados: DadosDoProjeto) => {
    const concluindo = dados.status === "concluido" && !concluido;
    const gravou = await projetosApi.atualizar(id, concluindo ? { ...dados, status: projeto.status } : dados);
    if (!gravou) return;
    setEditando(false);
    if (concluindo) pedirConclusao();
  };

  const apagarProjeto = async () => {
    await projetosApi.apagar(id);
    navigate("/tarefas/projetos", { replace: true });
  };

  const criarTarefa = async (title: string, deliverable_id?: string) => {
    const nova = await tarefasApi.criar(deliverable_id ? { title, deliverable_id } : { title });
    if (!nova) throw new Error("A tarefa não foi criada.");
  };

  const entregaveis = entregaveisApi.entregaveis;
  const nomeDoEntregavel = (e: { id: string | null }) => entregaveis.find((x) => x.id === e.id)?.name;
  const novaNoEntregavel = novaEm && (novaEm.id === null || nomeDoEntregavel(novaEm) !== undefined) ? novaEm : null;
  const nomesDosEntregaveis = new Map(entregaveis.map((e) => [e.id, e.name]));

  const criarEntregavel = async (name: string, due_date?: string | null) => {
    const novo = await entregaveisApi.criar(id, name);
    if (novo && due_date) await entregaveisApi.atualizar(novo.id, { due_date });
  };
  // O banco deixa as tarefas do entregável sem ele: a lista relê.
  const apagarEntregavel = async (entregavelId: string) => {
    await entregaveisApi.apagar(entregavelId);
    await tarefasApi.recarregar();
  };

  return (
    <div className="space-y-5">
      <Link
        to="/tarefas/projetos"
        className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span aria-hidden="true">←</span>
        Projetos
      </Link>

      <PageHeader
        title={projeto.name}
        description={
          <>
            {area?.name ?? "Sem área"} · {PROJECT_STATUS_LABEL[projeto.status]}
            {projeto.due_date && (
              <>
                {" "}
                · prazo <span className="tabular-nums">{formatarData(projeto.due_date, hoje)}</span>
              </>
            )}
            {prazo && (
              <>
                {" "}
                · <span className={COR_DO_PRAZO[prazo.tom]}>{prazo.texto}</span>
              </>
            )}
          </>
        }
        actions={
          <>
            <Button variant="outline" size="pill" onClick={() => setEditando(true)}>
              Editar
            </Button>
            {concluido ? (
              <Button variant="outline" size="pill" onClick={() => atualizar({ status: "em_andamento" })}>
                Reabrir
              </Button>
            ) : (
              <Button variant="outline" size="pill" onClick={pedirConclusao}>
                Concluir
              </Button>
            )}
            {/* Sem modal: o menu abre a confirmação de apagar, e o modal dos dois juntos prende o clique na tela. */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon-pill" aria-label="Mais ações">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {projeto.status === "pausado" && (
                  <DropdownMenuItem onSelect={() => atualizar({ status: "em_andamento" })}>Retomar</DropdownMenuItem>
                )}
                {(projeto.status === "em_andamento" || projeto.status === "planejado") && (
                  <DropdownMenuItem onSelect={() => atualizar({ status: "pausado" })}>Pausar</DropdownMenuItem>
                )}
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmandoApagar(true)}>
                  Apagar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {projeto.status === "pausado" && (
        <p className="rounded-lg bg-white/4 px-3 py-2 text-sm text-muted-foreground">
          Pausado: as tarefas deste projeto não aparecem em Tarefas.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="tarefas-do-projeto" className="glass-card min-w-0 space-y-3 rounded-xl p-3 md:p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id="tarefas-do-projeto" className="text-sm font-semibold">
              Tarefas
            </h3>
            {temQuadro && <SegmentedControl<Vista> size="sm" aria-label="Vista" value={vista} onChange={mudarVista} options={VISTAS} />}
          </div>
          {/* Projeto concluído não recebe tarefa nova (reabrir volta o campo). */}
          {!concluido && <NovaTarefaInput placeholder="Nova tarefa neste projeto" onCriar={(title) => criarTarefa(title)} />}
          {!concluido && novaNoEntregavel && (
            <NovaTarefaInput
              key={novaNoEntregavel.id ?? "sem"}
              autoFocus
              placeholder={novaNoEntregavel.id ? `Nova tarefa em ${nomeDoEntregavel(novaNoEntregavel)}` : "Nova tarefa sem entregável"}
              onCriar={(title) => criarTarefa(title, novaNoEntregavel.id ?? undefined)}
              onFechar={() => setNovaEm(null)}
            />
          )}
          <VistaDasTarefas
            vista={vista}
            tarefas={tarefas}
            hoje={hoje}
            checklist={tarefasApi.checklist}
            contextoDe={(t) => (t.deliverable_id ? (nomesDosEntregaveis.get(t.deliverable_id) ?? null) : null)}
            onAtualizar={(tarefaId, patch) => void tarefasApi.atualizar(tarefaId, patch)}
            onAbrir={(t) => painel.abrir(t.id)}
            feitas="todas"
            entregaveis={entregaveis}
            onNovaNoEntregavel={concluido ? undefined : (entregavelId) => setNovaEm({ id: entregavelId })}
            vazio={<EmptyState compact icon={ListTodo} title="Nenhuma tarefa por aqui" />}
          />
        </section>

        <LateralDoProjeto
          projeto={projeto}
          tarefas={tarefas}
          onChange={atualizar}
          entregaveis={{
            entregaveis,
            hoje,
            somenteLeitura: concluido,
            onCriar: (name, due_date) => void criarEntregavel(name, due_date),
            onAtualizar: (entregavelId, patch) => void entregaveisApi.atualizar(entregavelId, patch),
            onMover: (entregavelId, direcao) => void entregaveisApi.mover(entregavelId, direcao),
            onApagar: (entregavelId) => void apagarEntregavel(entregavelId),
          }}
        />
      </div>

      <ProjetoDialog
        open={editando}
        onOpenChange={setEditando}
        areas={areasApi.areas}
        inicial={projeto}
        onCriarArea={areasApi.criar}
        onSalvar={salvarEdicao}
      />

      <AlertDialog open={confirmandoConclusao} onOpenChange={setConfirmandoConclusao}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{projeto.name}</AlertDialogTitle>
            <AlertDialogDescription>{textoDaConclusao(abertas)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void concluirAgora()}>Concluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmandoApagar} onOpenChange={setConfirmandoApagar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{projeto.name}</AlertDialogTitle>
            <AlertDialogDescription>{textoDoApagar(tarefas.length)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => void apagarProjeto()}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PainelDaTarefaAberta
        id={painel.aberta}
        onFechar={painel.fechar}
        onNaoAchou={painel.tirar}
        api={tarefasApi}
        areas={areasApi.areas}
        projetos={projetosApi.projetos}
        entregaveis={entregaveis}
        hoje={hoje}
      />
    </div>
  );
};

export default ProjetoPage;
