import { useMemo } from "react";
import { format } from "date-fns";

import { toast } from "@/components/ui/sonner";
import { soAsChaves } from "@/hooks/useLista";
import { useToday } from "@/hooks/useToday";
import { semestreDaTela } from "../lib/dias";
import * as banco from "../lib/faculdadeBanco";
import { NAO_ACHOU, falhou, type Falha } from "../lib/faculdadeBanco";
import type { MateriaNova, Rascunho } from "../lib/montar";
import type { Avaliacao, Entrega, Falta, Materia, Semestre, TipoDeAvaliacao } from "../lib/tipos";
import { ERRO, useDadosDoBanco, type Mudanca } from "./useDadosDoBanco";

export type DadosDaEntrega = { courseId: string; nome: string; data: string | null; nota: { tipo: TipoDeAvaliacao; peso: number } | null };
export type AlvoDaEntrega = { avaliacaoId?: string; tarefaId?: string }; // vazio = nova
export type EstadoDoProjeto = "ok" | "apagado" | "pausado" | "concluido"; // "apagado" também quando falta o entregável de uma matéria não trancada

type Alvo = { termId?: string | null; courseId?: string };
type Dados = banco.Faculdade & {
  leu: boolean;
  tarefas: Entrega[];
  /** De qual semestre são as tarefas, e a situação do projeto dele em Tarefas (nula se não existe). */
  ligacao: { termId: string; situacao: string | null } | null;
};
const VAZIO: Dados = { leu: false, semestres: [], materias: [], faltas: [], avaliacoes: [], tarefas: [], ligacao: null };

function escolher({ semestres, materias }: banco.Faculdade, { termId, courseId }: Alvo, hoje: string): Semestre | null {
  const pedido = materias.find((m) => m.id === courseId)?.term_id ?? termId;
  return semestres.find((s) => s.id === pedido) ?? semestreDaTela(semestres, hoje);
}

// Concluído vem antes do entregável que falta: ligar criaria tarefa aberta num projeto concluído.
function estadoDoProjeto(semestre: Semestre, materias: Materia[], situacao: string | null): EstadoDoProjeto {
  if (!semestre.project_id || situacao === null) return "apagado";
  if (situacao === "concluido") return "concluido";
  if (materias.some((m) => m.result !== "trancada" && !m.deliverable_id)) return "apagado";
  return situacao === "pausado" ? "pausado" : "ok";
}

const trocar =
  <K extends "materias" | "avaliacoes" | "tarefas">(lista: K, id: string, campos: Partial<Dados[K][number]>): Mudanca<Dados> =>
  (d) => ({ ...d, [lista]: (d[lista] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...campos } : x)) });

const aberta = (t: Entrega) => t.status === "a_fazer" || t.status === "fazendo";
const aulaDa = (f: Omit<Falta, "id">) => `${f.course_id}|${f.day}|${f.starts_at}`;

/** Duas gravações que só valem juntas: se a segunda falha, a primeira é desfeita. */
async function juntas(primeira: () => Promise<Falha | null>, segunda: () => Promise<Falha | null>, desfazer: () => Promise<unknown>) {
  const antes = await primeira();
  if (antes) return antes;
  const depois = await segunda();
  if (depois) await desfazer();
  return depois;
}

export function useSemestre(alvo: Alvo = {}) {
  const { termId = null, courseId } = alvo;
  const hoje = format(useToday(), "yyyy-MM-dd");

  const buscar = async (): Promise<Dados | Falha> => {
    const lido = await banco.lerFaculdade();
    if (falhou(lido)) return lido;
    const s = escolher(lido, { termId, courseId }, hoje);
    if (!s) return { ...lido, leu: true, tarefas: [], ligacao: null };
    const daqui = new Set(lido.materias.filter((m) => m.term_id === s.id).map((m) => m.id));
    const dasAvaliacoes = lido.avaliacoes.flatMap((a) => (daqui.has(a.course_id) && a.task_id ? [a.task_id] : []));
    const emTarefas = await banco.lerTarefas(s.project_id, dasAvaliacoes);
    if (falhou(emTarefas)) return emTarefas;
    return { ...lido, leu: true, tarefas: emTarefas.tarefas, ligacao: { termId: s.id, situacao: emTarefas.situacao } };
  };
  const { dados, visto, naoLeu, reler, recarregar, gravar, salvar, acao } = useDadosDoBanco(VAZIO, buscar, `${termId}|${courseId}|${hoje}`);

  const daTela = useMemo(() => {
    const semestre = escolher(dados, { termId, courseId }, hoje);
    const materias = dados.materias.filter((m) => m.term_id === semestre?.id);
    const daqui = new Set(materias.map((m) => m.id));
    // As tarefas chegam depois do resto quando ele troca de semestre: as do outro não podem aparecer.
    const ligacao = dados.ligacao?.termId === semestre?.id ? dados.ligacao : null;
    return {
      pronto: dados.leu && (!semestre || ligacao !== null),
      semestre,
      materias,
      faltas: dados.faltas.filter((f) => daqui.has(f.course_id)),
      avaliacoes: dados.avaliacoes.filter((a) => daqui.has(a.course_id)),
      entregas: ligacao ? dados.tarefas : [],
      projeto: semestre && ligacao ? estadoDoProjeto(semestre, materias, ligacao.situacao) : ("ok" as const),
    };
  }, [dados, termId, courseId, hoje]);
  const { pronto, ...oDaTela } = daTela;
  // Sem conseguir ler, lista vazia não quer dizer "nenhum semestre": ele montaria outro por cima.
  const erro = naoLeu && (!pronto || dados.semestres.length === 0);

  const semestreAtual = () => escolher(visto.current, { termId, courseId }, hoje);
  /** Grava no semestre que está na tela. */
  const noSemestre = (gravarEm: (s: Semestre) => Promise<Falha | null>) => {
    const s = semestreAtual();
    return async (): Promise<Falha | null> => (s ? gravarEm(s) : { erro: NAO_ACHOU });
  };

  // ---------- o semestre ----------

  const comecar = (r: Rascunho) =>
    acao<string | null>("comecar", [r], null, async () => {
      const id = await gravar(() => banco.comecarSemestre(r));
      if (falhou(id)) {
        toast.error(ERRO);
        return null;
      }
      await reler();
      return id;
    });

  // Editar as datas e excluir só mudam a tela depois de gravar: as datas escolhem qual semestre aparece, e a
  // página de uma matéria excluída diria "não encontrada" antes da hora.
  const editarSemestre = (p: Partial<Pick<Semestre, "name" | "starts_on" | "ends_on" | "days_off">>) =>
    acao("editarSemestre", [p], false, () => {
      const campos = p.name === undefined ? p : { ...p, name: p.name.trim() };
      return salvar(noSemestre((s) => banco.atualizar("college_terms", s.id, campos)));
    });

  const excluirSemestre = (comProjeto: boolean) =>
    acao("excluirSemestre", [comProjeto], false, () => salvar(noSemestre((s) => banco.excluirSemestre(s.id, comProjeto))));

  const ligarATarefas = () =>
    acao("ligarATarefas", [], false, () =>
      salvar(
        noSemestre(async (s) => {
          const r = await banco.ligarSemestre(s.id);
          return falhou(r) ? r : null;
        }),
      ),
    );

  const retomarProjeto = () =>
    acao("retomarProjeto", [], false, () =>
      salvar(
        noSemestre(async (s) => (s.project_id ? banco.atualizar("projects", s.project_id, { status: "em_andamento" }) : { erro: NAO_ACHOU })),
        (d) => ({ ...d, ligacao: d.ligacao && { ...d.ligacao, situacao: "em_andamento" } }),
      ),
    );

  // ---------- as matérias ----------

  const criarMateria = (m: MateriaNova) =>
    acao("criarMateria", [m], false, () =>
      salvar(
        noSemestre((s) => {
          const irmas = visto.current.materias.filter((x) => x.term_id === s.id);
          return banco.inserirMateria(s.id, Math.max(-1, ...irmas.map((x) => x.position)) + 1, m);
        }),
      ),
    );

  const editarMateria = (id: string, p: Partial<Materia>) =>
    acao("editarMateria", [id, p], false, () => {
      const campos = banco.camposDaMateria(p);
      const antes = visto.current.materias.find((m) => m.id === id);
      const gravarCampos = () => banco.atualizar("college_courses", id, campos);
      const destrancou = antes?.result === "trancada" && campos.result === "cursando";
      if (!destrancou) return salvar(gravarCampos, trocar("materias", id, campos));
      // A prova que ganhou data com a matéria trancada só ganha a tarefa ao ligar de novo.
      const ligar = async () => {
        const r = await banco.ligarSemestre(antes.term_id);
        return falhou(r) ? r : null;
      };
      const desfazer = () => banco.atualizar("college_courses", id, soAsChaves(antes, Object.keys(campos)));
      return salvar(() => juntas(gravarCampos, ligar, desfazer), trocar("materias", id, campos));
    });

  const excluirMateria = (id: string) => acao("excluirMateria", [id], false, () => salvar(() => banco.apagar("college_courses", id)));

  // ---------- as faltas ----------

  const marcarFaltas = (dia: string, aulas: { courseId: string; start: string }[]) =>
    acao("marcarFaltas", [dia, aulas], false, () => {
      const novas = aulas.map((a) => ({ course_id: a.courseId, day: dia, starts_at: a.start }));
      return salvar(
        () => banco.marcarFaltas(novas),
        (d) => {
          const ja = new Set(d.faltas.map(aulaDa));
          // Até a releitura trazer o id do banco, vale a própria aula.
          return { ...d, faltas: [...d.faltas, ...novas.filter((f) => !ja.has(aulaDa(f))).map((f) => ({ ...f, id: aulaDa(f) }))] };
        },
      );
    });

  const desmarcarFaltas = (ids: string[]) =>
    acao("desmarcarFaltas", [ids], false, () => {
      const saem = visto.current.faltas.filter((f) => ids.includes(f.id) || ids.includes(aulaDa(f)));
      const aulas = new Set(saem.map(aulaDa));
      return salvar(
        () => banco.desmarcarFaltas(saem),
        (d) => ({ ...d, faltas: d.faltas.filter((f) => !aulas.has(aulaDa(f))) }),
      );
    });

  // ---------- as provas e entregas ----------

  /** A avaliação e a tarefa de uma entrega, a partir do id de qualquer uma das duas. */
  const resolver = ({ avaliacaoId, tarefaId }: AlvoDaEntrega) => {
    const { avaliacoes, tarefas } = visto.current;
    const avaliacao = avaliacoes.find((a) => (avaliacaoId ? a.id === avaliacaoId : !!tarefaId && a.task_id === tarefaId));
    const idDaTarefa = avaliacao ? avaliacao.task_id : tarefaId;
    return {
      avaliacao,
      // O id pedido vale mesmo fora da tela: excluída em outra aba, ela não pode virar uma nova nem uma entrega comum.
      idDaAvaliacao: avaliacaoId ?? avaliacao?.id ?? null,
      idDaTarefa: idDaTarefa ?? null,
      tarefa: tarefas.find((t) => t.id === idDaTarefa),
    };
  };

  const criarTarefa = async (courseId: string, title: string, due_date: string | null): Promise<Falha | null> => {
    const materia = visto.current.materias.find((m) => m.id === courseId);
    const semestre = visto.current.semestres.find((s) => s.id === materia?.term_id);
    if (!materia || !semestre) return { erro: NAO_ACHOU };
    const { project_id } = semestre;
    const { deliverable_id } = materia;
    if (project_id && deliverable_id) {
      const r = await banco.inserirTarefa({ title, due_date, project_id, deliverable_id });
      if (r?.erro !== banco.SEM_DESTINO) return r;
    }
    // O projeto ou o entregável foi apagado em Tarefas, talvez em outra aba: refaz e tenta só mais uma vez.
    const destino = await banco.religar(semestre.id, courseId);
    return falhou(destino) ? destino : banco.inserirTarefa({ title, due_date, ...destino });
  };

  const salvarEntrega = (d: DadosDaEntrega, alvoDaEntrega: AlvoDaEntrega) =>
    acao("salvarEntrega", [d, alvoDaEntrega], false, async () => {
      const nome = d.nome.trim();
      const naTarefa = { title: nome, due_date: d.data };
      const { avaliacao, idDaAvaliacao, idDaTarefa, tarefa } = resolver(alvoDaEntrega);

      if (d.nota) {
        const { tipo, peso } = d.nota;
        const envio = { courseId: d.courseId, nome, tipo, peso, data: d.data };
        if (!idDaAvaliacao) return salvar(() => banco.salvarAvaliacao({ ...envio, id: null, tarefaId: idDaTarefa }));
        // Como no banco: o nome da tarefa só acompanha se ainda era o da avaliação.
        const title = tarefa?.title === avaliacao?.name ? nome : tarefa?.title;
        const campos = { name: nome, kind: tipo, weight: peso, due_date: d.data };
        return salvar(
          () => banco.salvarAvaliacao({ ...envio, id: idDaAvaliacao, tarefaId: null }),
          (x) => trocar("tarefas", idDaTarefa, { title, due_date: d.data })(trocar("avaliacoes", idDaAvaliacao, campos)(x)),
        );
      }

      if (idDaAvaliacao) {
        // Sem tarefa, tirar a nota perderia a prova inteira.
        if (!idDaTarefa) {
          toast.error(ERRO);
          return false;
        }
        // A tarefa primeiro: se ela já não existe, a avaliação fica.
        return salvar(
          () =>
            juntas(
              () => banco.atualizar("tasks", idDaTarefa, naTarefa),
              () => banco.excluirAvaliacao(idDaAvaliacao, false),
              () => banco.atualizar("tasks", idDaTarefa, { title: tarefa?.title, due_date: tarefa?.due_date }),
            ),
          (x) => {
            const depois = trocar("tarefas", idDaTarefa, naTarefa)(x);
            return { ...depois, avaliacoes: depois.avaliacoes.filter((a) => a.id !== idDaAvaliacao) };
          },
        );
      }

      if (idDaTarefa) return salvar(() => banco.atualizar("tasks", idDaTarefa, naTarefa), trocar("tarefas", idDaTarefa, naTarefa));
      return salvar(() => criarTarefa(d.courseId, nome, d.data));
    });

  /** `comTarefa` só vale para a que tem nota; a comum é a própria tarefa. */
  const excluirEntrega = (alvoDaEntrega: AlvoDaEntrega, comTarefa: boolean) =>
    acao("excluirEntrega", [alvoDaEntrega, comTarefa], false, async () => {
      const { idDaAvaliacao, idDaTarefa } = resolver(alvoDaEntrega);
      const semATarefa: Mudanca<Dados> = (d) => ({ ...d, tarefas: d.tarefas.filter((t) => t.id !== idDaTarefa) });
      if (idDaAvaliacao) {
        return salvar(
          () => banco.excluirAvaliacao(idDaAvaliacao, comTarefa),
          (d) => ({ ...(comTarefa ? semATarefa(d) : d), avaliacoes: d.avaliacoes.filter((a) => a.id !== idDaAvaliacao) }),
        );
      }
      return salvar(async () => (idDaTarefa ? banco.apagar("tasks", idDaTarefa) : { erro: NAO_ACHOU }), semATarefa);
    });

  const lancarNota = (avaliacaoId: string, nota: number | null) =>
    acao("lancarNota", [avaliacaoId, nota], false, () =>
      salvar(
        () => banco.atualizar("college_assessments", avaliacaoId, { grade: nota }),
        (d) => {
          // Como no banco: a primeira nota conclui a tarefa aberta; corrigir ou apagar não mexe nela.
          const antes = d.avaliacoes.find((a) => a.id === avaliacaoId);
          const tarefa = antes?.grade === null && nota !== null ? d.tarefas.find((t) => t.id === antes.task_id && aberta(t)) : undefined;
          const comNota = trocar("avaliacoes", avaliacaoId, { grade: nota })(d);
          return tarefa ? trocar("tarefas", tarefa.id, { status: "feito" })(comNota) : comNota;
        },
      ),
    );

  const mudarSituacao = (tarefaId: string, status: Entrega["status"]) =>
    acao("mudarSituacao", [tarefaId, status], false, () =>
      salvar(() => banco.atualizar("tasks", tarefaId, { status }), trocar("tarefas", tarefaId, { status })),
    );
  const concluirEntrega = (tarefaId: string, feita: boolean) => mudarSituacao(tarefaId, feita ? "feito" : "a_fazer");
  const voltarAValer = (tarefaId: string) => mudarSituacao(tarefaId, "a_fazer");

  return {
    carregando: !pronto && !erro,
    erro,
    recarregar,
    semestres: dados.semestres,
    ...oDaTela,
    comecar,
    editarSemestre,
    excluirSemestre,
    criarMateria,
    editarMateria,
    excluirMateria,
    marcarFaltas,
    desmarcarFaltas,
    salvarEntrega,
    excluirEntrega,
    lancarNota,
    concluirEntrega,
    voltarAValer,
    ligarATarefas,
    retomarProjeto,
  };
}
