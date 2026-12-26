import { useEffect, useRef, useState, type ComponentProps } from "react";
import { format } from "date-fns";
import { ArrowLeft, CloudOff, GraduationCap, MoreHorizontal, Plus } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { AvisoDeTarefas } from "../components/AvisoDeTarefas";
import { FormularioDaMateria } from "../components/FormularioDaMateria";
import { JanelaDaEntrega } from "../components/JanelaDaEntrega";
import { AnotacoesDaMateria } from "../components/materia/AnotacoesDaMateria";
import { EntregasDaMateria } from "../components/materia/EntregasDaMateria";
import { ExcluirMateriaDialog } from "../components/materia/ExcluirMateriaDialog";
import { FaltasDaMateria } from "../components/materia/FaltasDaMateria";
import { NotasDaMateria } from "../components/materia/NotasDaMateria";
import { SobreAMateria } from "../components/materia/SobreAMateria";
import { useAnotacoes } from "../hooks/useAnotacoes";
import { useEnvioUnico } from "../hooks/useEnvioUnico";
import { useSemestre, type AlvoDaEntrega } from "../hooks/useSemestre";
import { resumoDasFaltas } from "../lib/faltas";
import { textoDoHorario } from "../lib/horario";
import { contar, ehDiaDaMateria, entregasDaMateria } from "../lib/tela";
import type { Materia, Semestre, Situacao, TipoDeMateria } from "../lib/tipos";

const TIPO: Record<TipoDeMateria, string> = { obrigatoria: "obrigatória", eletiva: "eletiva", livre: "livre", extra: "extra" };
const SITUACAO: Record<Situacao, [string, string]> = {
  cursando: ["Cursando", "text-data"],
  aprovada: ["Aprovada", "text-success"],
  reprovada: ["Reprovada", "text-destructive"],
  trancada: ["Trancada", "text-muted-foreground"],
};

const sobreAMateria = (m: Materia) =>
  [
    m.code,
    m.class_code && `turma ${m.class_code}`,
    textoDoHorario(m.slots),
    contar(m.class_credits, "crédito-aula", "créditos-aula"),
    m.work_credits > 0 && contar(m.work_credits, "crédito-trabalho", "créditos-trabalho"),
    TIPO[m.kind],
  ]
    .filter(Boolean)
    .join(" · ");

type Props = { api: ReturnType<typeof useSemestre>; semestre: Semestre; materia: Materia; onExcluir(): Promise<boolean> };

// Só junta as peças. Sai da tela junto com a matéria, e as janelas com ela.
const Conteudo = ({ api, semestre, materia, onExcluir }: Props) => {
  const hoje = format(useToday(), "yyyy-MM-dd");
  const paginas = useAnotacoes(materia);
  const trancando = useEnvioUnico();
  // A janela guarda o que abriu como estava: a avaliação pode sair da lista antes de o banco responder.
  const [entrega, setEntrega] = useState<ComponentProps<typeof JanelaDaEntrega>["inicial"] | null>(null);
  const [janela, setJanela] = useState<"editar" | "excluir" | null>(null);

  const faltas = api.faltas.filter((f) => f.course_id === materia.id);
  const avaliacoes = api.avaliacoes.filter((a) => a.course_id === materia.id);
  const trancada = materia.result === "trancada";
  const concluido = api.projeto === "concluido";
  const [situacao, cor] = SITUACAO[materia.result];

  const abrirEntrega = ({ avaliacaoId, tarefaId, valeNota }: AlvoDaEntrega & { valeNota?: boolean }) => {
    const avaliacao = avaliacoes.find((a) => a.id === avaliacaoId);
    const tarefa = api.entregas.find((t) => t.id === (avaliacao ? avaliacao.task_id : tarefaId));
    setEntrega({ courseId: materia.id, avaliacao, tarefa, valeNota });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Depois do fim das aulas, projeto concluído é o normal. */}
      <AvisoDeTarefas
        projeto={concluido && hoje >= semestre.ends_on ? "ok" : api.projeto}
        onLigar={api.ligarATarefas}
        onRetomar={api.retomarProjeto}
      />

      <Link to={`/fea?semestre=${semestre.id}`} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {semestre.name}
      </Link>
      <PageHeader
        // No celular o nome inteiro da matéria precisa caber: o título quebra em vez de cortar.
        className="[&_h2]:whitespace-normal [&_h2]:[overflow-wrap:anywhere]"
        title={materia.name}
        description={sobreAMateria(materia)}
        actions={
          <>
            {!trancada && (
              <Button type="button" className="h-11 rounded-full" disabled={concluido} onClick={() => abrirEntrega({})}>
                <Plus aria-hidden="true" />
                Nova prova ou entrega
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full" aria-label="Opções da matéria">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="[&>*]:min-h-11">
                <DropdownMenuItem onSelect={() => setJanela("editar")}>Editar</DropdownMenuItem>
                <DropdownMenuItem
                  // Destrancar cria as tarefas que faltam, e um projeto concluído não recebe tarefa aberta.
                  disabled={trancando.enviando || (trancada && concluido)}
                  onSelect={() =>
                    void trancando.enviar(() => api.editarMateria(materia.id, { result: trancada ? "cursando" : "trancada" }))
                  }
                >
                  {trancada ? "Destrancar" : "Trancar"}
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onSelect={() => setJanela("excluir")}>
                  Excluir
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className={cn("rounded-full bg-white/8 px-3 py-1 text-xs", cor)}>{situacao}</span>
          {concluido && <p className="text-xs text-muted-foreground">Para criar ou fazer voltar a valer, reabra o projeto em Tarefas.</p>}
        </div>
      </PageHeader>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <NotasDaMateria
            avaliacoes={avaliacoes}
            tarefas={api.entregas}
            reprovaPorFalta={resumoDasFaltas(materia, faltas.length).tom === "estourou"}
            projetoConcluido={concluido}
            trancada={trancada}
            onEditar={(avaliacaoId) => abrirEntrega({ avaliacaoId })}
            onLancar={api.lancarNota}
            onVoltar={api.voltarAValer}
            onExcluir={(avaliacaoId, comTarefa) => api.excluirEntrega({ avaliacaoId }, comTarefa)}
          />
          <AnotacoesDaMateria paginas={paginas} aulaDeHoje={ehDiaDaMateria(semestre, materia, hoje) && !trancada ? hoje : null} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FaltasDaMateria
            semestre={semestre}
            materia={materia}
            faltas={faltas}
            hoje={hoje}
            onMarcar={(dia, comecos) => api.marcarFaltas(dia, comecos.map((start) => ({ courseId: materia.id, start })))}
            onApagar={api.desmarcarFaltas}
            onLimite={(absence_limit) => api.editarMateria(materia.id, { absence_limit })}
          />
          <EntregasDaMateria
            entregas={entregasDaMateria(api.entregas, materia)}
            avaliacoes={avaliacoes}
            hoje={hoje}
            projetoId={semestre.project_id}
            projetoConcluido={concluido}
            trancada={trancada}
            onConcluir={api.concluirEntrega}
            onAbrir={abrirEntrega}
          />
          <SobreAMateria materia={materia} paginas={paginas} />
        </div>
      </div>

      <JanelaDaEntrega
        aberta={!!entrega}
        materias={api.materias}
        avaliacoes={api.avaliacoes}
        inicial={entrega ?? {}}
        projetoConcluido={concluido}
        onSalvar={api.salvarEntrega}
        onFechar={() => setEntrega(null)}
      />
      <FormularioDaMateria
        aberta={janela === "editar"}
        inicial={materia}
        starts_on={semestre.starts_on}
        onSalvar={(m) => api.editarMateria(materia.id, m)}
        onFechar={() => setJanela(null)}
      />
      <ExcluirMateriaDialog aberta={janela === "excluir"} nome={materia.short_name} onExcluir={onExcluir} onFechar={() => setJanela(null)} />
    </div>
  );
};

// Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md ("Uma matéria").
const Pagina = ({ id }: { id: string }) => {
  const api = useSemestre({ courseId: id });
  const navigate = useNavigate();
  // Excluída por ele, a matéria some antes de a tela sair: não é "não encontrada".
  const saindo = useRef(false);
  // Se ele saiu da tela antes de a exclusão terminar, não é puxado de volta.
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  if (api.carregando) return <PageSkeleton />;
  if (api.erro) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir a matéria."
        action={
          <Button type="button" variant="outline" className="h-11" onClick={() => void api.recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }
  const materia = api.materias.find((m) => m.id === id);
  if (!materia || !api.semestre) {
    if (saindo.current) return <PageSkeleton />;
    return (
      <EmptyState
        icon={GraduationCap}
        title="Matéria não encontrada"
        action={
          <Button asChild className="h-11">
            <Link to="/fea">Ver o semestre</Link>
          </Button>
        }
      />
    );
  }

  const excluir = async () => {
    const volta = `/fea?semestre=${materia.term_id}`;
    saindo.current = true;
    const excluiu = await api.excluirMateria(id);
    if (!excluiu) saindo.current = false;
    else if (naTela.current) navigate(volta, { replace: true });
    return excluiu;
  };
  return <Conteudo api={api} semestre={api.semestre} materia={materia} onExcluir={excluir} />;
};

const MateriaPage = () => {
  const { id = "" } = useParams();
  // Outra matéria é outra tela: nada aberto na anterior sobra.
  return <Pagina key={id} id={id} />;
};

export default MateriaPage;
