import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { CloudOff, GraduationCap, MoreHorizontal, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToday } from "@/hooks/useToday";
import { AvaliacoesSemTarefa } from "../components/AvaliacoesSemTarefa";
import { AvisoDeTarefas } from "../components/AvisoDeTarefas";
import { EditarSemestreDialog } from "../components/EditarSemestreDialog";
import { ExcluirSemestreDialog } from "../components/ExcluirSemestreDialog";
import { FormularioDaMateria } from "../components/FormularioDaMateria";
import { HojeNaFaculdade } from "../components/HojeNaFaculdade";
import { JanelaDaEntrega } from "../components/JanelaDaEntrega";
import { ProximasEntregas } from "../components/ProximasEntregas";
import { SemanaDaFaculdade } from "../components/SemanaDaFaculdade";
import { TabelaDeMaterias } from "../components/TabelaDeMaterias";
import { useSemestre } from "../hooks/useSemestre";
import { avaliacoesSemTarefa, contar, diaPorExtenso, entregasAbertas } from "../lib/tela";

type Janela = "entrega" | "materia" | "editar" | "excluir";

// Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md ("Semestre").
const SemestrePage = () => {
  // O semestre escolhido fica no endereço: voltar de uma matéria cai nele. Sem ele, ou com um que não existe, o de hoje.
  const [params, setParams] = useSearchParams();
  const termId = params.get("semestre");
  const escolherSemestre = (id: string | null) => setParams(id ? { semestre: id } : {}, { replace: true });
  // Se ele saiu da tela antes de a exclusão terminar, não é puxado de volta.
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);
  const [janela, setJanela] = useState<{ qual: Janela; termId: string } | null>(null);
  const hoje = format(useToday(), "yyyy-MM-dd");
  const api = useSemestre({ termId });
  const { semestre, materias, faltas, avaliacoes, entregas, projeto } = api;
  // Cada janela vale para o semestre em que foi aberta: se a tela passa a outro (excluído em outro aparelho, virada
  // do dia), ela fecha, ou agiria sobre o errado.
  if (janela && janela.termId !== semestre?.id) setJanela(null);

  if (api.carregando) return <PageSkeleton />;
  // Antes do vazio: sem conseguir ler, não dá para dizer que ele não tem semestre.
  if (api.erro) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir o semestre."
        action={
          <Button type="button" variant="outline" className="h-11" onClick={() => void api.recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }
  if (!semestre) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Seu 1º semestre começa em 1º de março de 2027"
        description="Confirme as matérias e as turmas em que foi matriculado."
        action={
          <Button asChild className="h-11">
            <Link to="/fea/montar">Montar o semestre</Link>
          </Button>
        }
      />
    );
  }

  const cursadas = materias.filter((m) => m.result !== "trancada");
  const creditos = cursadas.reduce((soma, m) => soma + m.class_credits, 0);
  const abertas = entregasAbertas(materias, entregas, avaliacoes);
  const concluido = projeto === "concluido";
  const abrir = (qual: Janela) => setJanela({ qual, termId: semestre.id });
  const aberta = (qual: Janela) => janela?.qual === qual;
  const fechar = () => setJanela(null);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Depois do fim das aulas, projeto concluído é o normal: basta dizer por que o botão está desligado. */}
      {concluido && hoje >= semestre.ends_on ? (
        <p className="text-sm text-muted-foreground">
          O projeto deste semestre está concluído em Tarefas. Reabra lá para criar outra prova ou entrega.
        </p>
      ) : (
        <AvisoDeTarefas projeto={projeto} onLigar={api.ligarATarefas} onRetomar={api.retomarProjeto} />
      )}
      {/* Um aviso por vez: com o projeto apagado, pausado ou concluído, o de cima já explica. */}
      {projeto === "ok" && (
        <AvaliacoesSemTarefa itens={avaliacoesSemTarefa(materias, entregas, avaliacoes)} onLigar={api.ligarATarefas} />
      )}

      <PageHeader
        title={semestre.name}
        description={`Aulas de ${diaPorExtenso(semestre.starts_on)} a ${diaPorExtenso(semestre.ends_on)} · ${contar(cursadas.length, "matéria", "matérias")} · ${contar(creditos, "crédito-aula", "créditos-aula")}`}
        actions={
          <>
            <Button type="button" className="h-11 rounded-full" disabled={concluido} onClick={() => abrir("entrega")}>
              <Plus aria-hidden="true" />
              Nova prova ou entrega
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-full" aria-label="Opções do semestre">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="[&>*]:min-h-11">
                <DropdownMenuItem onSelect={() => abrir("editar")}>Editar semestre</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => abrir("materia")}>Acrescentar matéria</DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/fea/montar">Montar o próximo semestre</Link>
                </DropdownMenuItem>
                <DropdownMenuItem className="text-destructive" onSelect={() => abrir("excluir")}>
                  Excluir semestre
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        {api.semestres.length > 1 && (
          <select
            aria-label="Semestre"
            value={semestre.id}
            onChange={(e) => escolherSemestre(e.target.value)}
            className="h-11 w-fit max-w-full rounded-full border border-input bg-background px-4 text-sm text-foreground"
          >
            {api.semestres.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
      </PageHeader>

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[1fr_1.35fr]">
        <HojeNaFaculdade
          semestre={semestre}
          materias={materias}
          faltas={faltas}
          entregas={abertas}
          hoje={hoje}
          onMarcar={api.marcarFaltas}
          onDesmarcar={api.desmarcarFaltas}
        />
        <ProximasEntregas
          entregas={abertas}
          hoje={hoje}
          projetoId={semestre.project_id}
          onConcluir={(id) => api.concluirEntrega(id, true)}
          onReabrir={(id) => void api.concluirEntrega(id, false)}
        />
      </div>
      <TabelaDeMaterias materias={materias} faltas={faltas} avaliacoes={avaliacoes} entregas={abertas} hoje={hoje} />
      <SemanaDaFaculdade key={semestre.id} semestre={semestre} materias={materias} entregas={abertas} hoje={hoje} />

      <JanelaDaEntrega
        aberta={aberta("entrega")}
        materias={materias}
        avaliacoes={avaliacoes}
        inicial={{}}
        projetoConcluido={concluido}
        onSalvar={api.salvarEntrega}
        onFechar={fechar}
      />
      <FormularioDaMateria aberta={aberta("materia")} starts_on={semestre.starts_on} onSalvar={api.criarMateria} onFechar={fechar} />
      <EditarSemestreDialog aberta={aberta("editar")} semestre={semestre} onSalvar={api.editarSemestre} onFechar={fechar} />
      <ExcluirSemestreDialog
        aberta={aberta("excluir")}
        semestre={semestre}
        tarefas={entregas.filter((t) => t.project_id === semestre.project_id).length}
        onExcluir={async (comProjeto) => {
          const excluiu = await api.excluirSemestre(comProjeto);
          if (excluiu && naTela.current) escolherSemestre(null);
          return excluiu;
        }}
        onFechar={fechar}
      />
    </div>
  );
};

export default SemestrePage;
