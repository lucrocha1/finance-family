import { useMemo, useRef } from "react";
import { format } from "date-fns";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves } from "@/hooks/useLista";
import { useToday } from "@/hooks/useToday";
import { semestreDaTela } from "../lib/dias";
import * as banco from "../lib/faculdadeBanco";
import { NAO_ACHOU, SEM_RESPOSTA, falhou, tem, type Falha } from "../lib/faculdadeBanco";
import type { MateriaNova, Rascunho } from "../lib/montar";
import { esperaTarefa } from "../lib/tela";
import type { Avaliacao, Entrega, Falta, Materia, Semestre, TipoDeAvaliacao } from "../lib/tipos";
import { ERRO, useDadosDoBanco, type Mudanca, type Nova } from "./useDadosDoBanco";

export type DadosDaEntrega = {
  courseId: string;
  nome: string;
  data: string | null;
  nota: { tipo: TipoDeAvaliacao; peso: number } | null;
  /** Ao editar, o que ele mexeu desde que a janela abriu; sem isso (criar), tudo vai. */
  mudou?: { nome: boolean; data: boolean };
};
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
  // Sem valor (a matéria acabou de nascer e a rede caiu) ainda não dá para dizer que falta.
  if (materias.some((m) => m.result !== "trancada" && m.deliverable_id === null)) return "apagado";
  return situacao === "pausado" ? "pausado" : "ok";
}

const trocar =
  <K extends "materias" | "avaliacoes" | "tarefas">(lista: K, id: string, campos: Partial<Dados[K][number]>): Mudanca<Dados> =>
  (d) => ({ ...d, [lista]: (d[lista] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...campos } : x)) });

const temLinha = (lista: "semestres" | "materias" | "avaliacoes" | "tarefas", id: string, campos: object = {}) => (d: Dados) =>
  tem((d[lista] as { id: string }[]).find((x) => x.id === id), campos);

const aberta = (t: Entrega) => t.status === "a_fazer" || t.status === "fazendo";
const aulaDa = (f: Omit<Falta, "id">) => `${f.course_id}|${f.day}|${f.starts_at}`;

/**
 * Duas gravações que só valem juntas: se a segunda falha, a primeira é desfeita. As três podem ser pedidas de novo
 * sem dano, então a que fica sem resposta é repetida uma vez.
 */
async function juntas(primeira: () => Promise<Falha | null>, segunda: () => Promise<Falha | null>, desfazer: () => Promise<Falha | null>) {
  const insistir = async (enviar: () => Promise<Falha | null>) => {
    const r = await enviar();
    return r?.erro === SEM_RESPOSTA ? enviar() : r;
  };
  const antes = await insistir(primeira);
  if (antes) return antes;
  const depois = await insistir(segunda);
  if (depois) await insistir(desfazer);
  return depois;
}

const LEITURA_VELHA = "leitura velha";
const LEMBRAR_POR = 5 * 60_000;
/**
 * O semestre que acabou de nascer. Uma leitura sem ele é uma cópia velha (o service worker responde com ela se a
 * rede demora), e mostraria "você ainda não tem semestre". Fica fora do hook porque Montar troca de tela logo depois
 * de começar. Vale por pouco tempo: ele pode ser excluído em outro aparelho.
 */
let recemNascido: { id: string; userId: string | undefined; ate: number; comMaterias: boolean } | null = null;
function leituraVelha({ semestres, materias }: banco.Faculdade, userId: string | undefined): boolean {
  if (!recemNascido || recemNascido.userId !== userId || Date.now() > recemNascido.ate) return false;
  const { id, comMaterias } = recemNascido;
  // As matérias são outra leitura, que pode vir da cópia sozinha.
  if (!semestres.some((s) => s.id === id) || (comMaterias && !materias.some((m) => m.term_id === id))) return true;
  recemNascido = null;
  return false;
}

/** Uma entrega nova que não deu para salvar. */
type Tentativa = {
  nome: string;
  pedido: string;
  id: string; // o da tarefa que ela criaria
  /** Ela pode ter gravado sem a resposta chegar: devolve o que nasceu, ou nada. */
  procurar: () => Promise<Nova<Dados>[] | Falha>;
};

export function useSemestre(alvo: Alvo = {}) {
  const { termId = null, courseId } = alvo;
  const hoje = format(useToday(), "yyyy-MM-dd");
  const userId = useAuth().user?.id;

  const buscar = async (): Promise<Dados | Falha> => {
    const lido = await banco.lerFaculdade();
    if (falhou(lido)) return lido;
    if (leituraVelha(lido, userId)) return { erro: LEITURA_VELHA };
    const s = escolher(lido, { termId, courseId }, hoje);
    if (!s) return { ...lido, leu: true, tarefas: [], ligacao: null };
    const daqui = new Set(lido.materias.filter((m) => m.term_id === s.id).map((m) => m.id));
    const dasAvaliacoes = lido.avaliacoes.flatMap((a) => (daqui.has(a.course_id) && a.task_id ? [a.task_id] : []));
    const emTarefas = await banco.lerTarefas(s.project_id, dasAvaliacoes);
    if (falhou(emTarefas)) return emTarefas;
    return { ...lido, leu: true, tarefas: emTarefas.tarefas, ligacao: { termId: s.id, situacao: emTarefas.situacao } };
  };
  const { dados, visto, naoLeu, recarregar, salvar, esquecer, acao } = useDadosDoBanco(VAZIO, buscar, `${termId}|${courseId}|${hoje}`);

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
  const semSaber = !!naoLeu && (!pronto || dados.semestres.length === 0 || naoLeu.erro === LEITURA_VELHA);
  const erro = semSaber && !naoLeu.tentando;

  /** Uma ação no semestre que está na tela. */
  const noSemestre = (nome: string, args: unknown[], fazer: (s: Semestre) => Promise<boolean>) => {
    const s = escolher(visto.current, { termId, courseId }, hoje);
    // O semestre entra na chave: o mesmo toque em outro, com o primeiro a caminho, é outra ação.
    return acao(nome, [s?.id, ...args], false, async () => {
      if (s) return fazer(s);
      toast.error(ERRO);
      return false;
    });
  };

  // ---------- o semestre ----------

  const comecoSemResposta = useRef(false);
  const comecar = (r: Rascunho) =>
    acao<string | null>("comecar", [r], null, async () => {
      let id: string | null = null;
      // O número já existe depois de uma tentativa sem resposta: foi ela, mesmo que ele tenha mudado algo desde então.
      let repetido = false;
      let jaExistia = false;
      const salvou = await salvar(
        async () => {
          const nasceu = await banco.comecarSemestre(r);
          if (!falhou(nasceu)) {
            id = nasceu;
            recemNascido = { id, userId, ate: Date.now() + LEMBRAR_POR, comMaterias: r.materias.length > 0 };
            return null;
          }
          // O número repetido só pode ser dele se uma tentativa de antes ficou sem resposta: a releitura confere.
          if (nasceu.erro === banco.JA_EXISTE && comecoSemResposta.current) {
            repetido = true;
            return { erro: SEM_RESPOSTA };
          }
          if (nasceu.erro === SEM_RESPOSTA) comecoSemResposta.current = true;
          return nasceu;
        },
        (d) => {
          id = banco.semestreDoRascunho(d, r);
          if (id === null && repetido) {
            id = d.semestres.find((s) => s.number === r.number)?.id ?? null;
            jaExistia = id !== null;
          }
          return id !== null;
        },
      );
      if (salvou) comecoSemResposta.current = false;
      if (salvou && jaExistia) toast.info("O semestre já tinha sido criado. Confira as turmas.");
      return salvou ? id : null;
    });

  // Editar as datas e excluir só mudam a tela depois de gravar: as datas escolhem qual semestre aparece, e a
  // página de uma matéria excluída diria "não encontrada" antes da hora.
  const editarSemestre = (p: Partial<Pick<Semestre, "name" | "starts_on" | "ends_on" | "days_off">>) =>
    noSemestre("editarSemestre", [p], (s) => {
      const campos = p.name === undefined ? p : { ...p, name: p.name.trim() };
      return salvar(() => banco.atualizar("college_terms", s.id, campos), temLinha("semestres", s.id, campos));
    });

  const excluirSemestre = (comProjeto: boolean) =>
    noSemestre("excluirSemestre", [comProjeto], (s) => {
      const tarefas = visto.current.tarefas.map((t) => t.id);
      return salvar(
        () => banco.excluirSemestre(s.id, comProjeto, s.project_id),
        (d) => !temLinha("semestres", s.id)(d),
        {
          aoGravar: () => {
            if (recemNascido?.id === s.id) recemNascido = null;
            esquecer(...tarefas);
          },
        },
      );
    });

  const ligarATarefas = () =>
    noSemestre("ligarATarefas", [], (s) =>
      salvar(
        async () => {
          const r = await banco.ligarSemestre(s.id);
          return falhou(r) ? r : null;
        },
        (d) => {
          const semestre = d.semestres.find((x) => x.id === s.id);
          const materias = d.materias.filter((m) => m.term_id === s.id);
          if (!semestre || d.ligacao?.termId !== s.id || estadoDoProjeto(semestre, materias, d.ligacao.situacao) === "apagado") return false;
          return !d.avaliacoes.some((a) => !a.task_id && esperaTarefa(a, materias.find((m) => m.id === a.course_id)));
        },
      ),
    );

  const retomarProjeto = () =>
    noSemestre("retomarProjeto", [], (s) =>
      salvar(
        async () => (s.project_id ? banco.atualizar("projects", s.project_id, { status: "em_andamento" }) : { erro: NAO_ACHOU }),
        (d) => d.ligacao?.termId === s.id && d.ligacao.situacao === "em_andamento",
        { mudanca: (d) => ({ ...d, ligacao: d.ligacao && { ...d.ligacao, situacao: "em_andamento" } }) },
      ),
    );

  // ---------- as matérias ----------

  const materiaQueFalhou = useRef<{ termId: string; nome: string; pedido: string; id: string } | null>(null);
  const criarMateria = (m: MateriaNova) =>
    noSemestre("criarMateria", [m], async (s) => {
      const irmas = visto.current.materias.filter((x) => x.term_id === s.id);
      const position = Math.max(-1, ...irmas.map((x) => x.position)) + 1;
      const [nome, pedido] = [m.name.trim(), JSON.stringify(m)];
      // A de antes, tentada de novo, continua com o mesmo id: ela pode ter gravado. Se já apareceu na tela, só o
      // pedido idêntico é ela; outro, mesmo com o nome igual, é outra matéria.
      const antes = materiaQueFalhou.current;
      const eDeNovo = antes?.termId === s.id && (antes.pedido === pedido || (antes.nome === nome && !irmas.some((x) => x.id === antes.id)));
      const id = eDeNovo ? antes.id : crypto.randomUUID();
      let nasceu: Materia | null = null;
      const salvou = await salvar(
        async () => {
          const r = await banco.inserirMateria(id, s.id, position, m);
          if (falhou(r)) return r;
          nasceu = r;
          return null;
        },
        temLinha("materias", id, banco.camposDaMateria(m)),
        { novas: () => (nasceu ? [["materias", nasceu]] : []) },
      );
      materiaQueFalhou.current = salvou ? null : { termId: s.id, nome, pedido, id };
      return salvou;
    });

  const editarMateria = (id: string, p: Partial<Materia>) =>
    acao("editarMateria", [id, p], false, () => {
      const campos = banco.camposDaMateria(p);
      const mudanca = trocar("materias", id, campos);
      const antes = visto.current.materias.find((m) => m.id === id);
      const gravarCampos = () => banco.atualizar("college_courses", id, campos);
      const destrancou = antes?.result === "trancada" && campos.result === "cursando";
      if (!destrancou) return salvar(gravarCampos, temLinha("materias", id, campos), { mudanca });
      // A prova que ganhou data com a matéria trancada só ganha a tarefa ao ligar de novo.
      const ligar = async () => {
        const r = await banco.ligarSemestre(antes.term_id);
        return falhou(r) ? r : null;
      };
      const desfazer = () => banco.atualizar("college_courses", id, soAsChaves(antes, Object.keys(campos)));
      const ligada = (d: Dados) =>
        d.materias.some((m) => m.id === id && m.deliverable_id) &&
        !d.avaliacoes.some((a) => a.course_id === id && a.due_date && a.grade === null && !a.task_id);
      return salvar(() => juntas(gravarCampos, ligar, desfazer), (d) => temLinha("materias", id, campos)(d) && ligada(d), { mudanca });
    });

  const excluirMateria = (id: string) =>
    acao("excluirMateria", [id], false, () =>
      salvar(
        () => banco.apagar("college_courses", id),
        (d) => !temLinha("materias", id)(d),
        { aoGravar: () => esquecer(id) },
      ),
    );

  // ---------- as faltas ----------

  const marcarFaltas = (dia: string, aulas: { courseId: string; start: string }[]) =>
    acao("marcarFaltas", [dia, aulas], false, () => {
      const novas = aulas.map((a) => ({ course_id: a.courseId, day: dia, starts_at: a.start }));
      const queFaltam = (d: Dados) => {
        const ja = new Set(d.faltas.map(aulaDa));
        return novas.filter((f) => !ja.has(aulaDa(f)));
      };
      return salvar(
        () => banco.marcarFaltas(novas),
        (d) => queFaltam(d).length === 0,
        // Até a releitura trazer o id do banco, vale a própria aula.
        { mudanca: (d) => ({ ...d, faltas: [...d.faltas, ...queFaltam(d).map((f) => ({ ...f, id: aulaDa(f) }))] }) },
      );
    });

  const desmarcarFaltas = (ids: string[]) =>
    acao("desmarcarFaltas", [ids], false, () => {
      const naTela = visto.current.faltas.filter((f) => ids.includes(f.id) || ids.includes(aulaDa(f)));
      // Marcada há pouco e tirada da tela por uma releitura velha: o id provisório já diz qual é a aula.
      const sumidas = ids.flatMap((id) => {
        const [course_id, day, starts_at] = id.split("|");
        return starts_at && !naTela.some((f) => aulaDa(f) === id) ? [{ course_id, day, starts_at }] : [];
      });
      const saem = [...naTela, ...sumidas];
      const aulas = new Set(saem.map(aulaDa));
      return salvar(
        () => banco.desmarcarFaltas(saem),
        (d) => !d.faltas.some((f) => aulas.has(aulaDa(f))),
        { mudanca: (d) => ({ ...d, faltas: d.faltas.filter((f) => !aulas.has(aulaDa(f))) }) },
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

  const criarTarefa = async (id: string, courseId: string, title: string, due_date: string | null): Promise<Entrega | Falha> => {
    const materia = visto.current.materias.find((m) => m.id === courseId);
    const semestre = visto.current.semestres.find((s) => s.id === materia?.term_id);
    if (!materia || !semestre) return { erro: NAO_ACHOU };
    const { project_id } = semestre;
    const { deliverable_id } = materia;
    if (project_id && deliverable_id) {
      const r = await banco.inserirTarefa(id, { title, due_date, project_id, deliverable_id });
      if (!falhou(r) || r.erro !== banco.SEM_DESTINO) return r;
    }
    // O projeto ou o entregável foi apagado em Tarefas, talvez em outra aba: refaz e tenta só mais uma vez.
    const destino = await banco.religar(semestre.id, courseId);
    return falhou(destino) ? destino : banco.inserirTarefa(id, { title, due_date, ...destino });
  };

  /** A tarefa que o banco criou junto com a avaliação. */
  const tarefaDa = (a: Avaliacao): Nova<Dados>[] => {
    const materia = visto.current.materias.find((m) => m.id === a.course_id);
    const semestre = visto.current.semestres.find((s) => s.id === materia?.term_id);
    if (!a.task_id || !semestre) return [];
    const { project_id } = semestre;
    return [["tarefas", { id: a.task_id, title: a.name, status: "a_fazer", due_date: a.due_date, project_id, deliverable_id: materia.deliverable_id } as Entrega]];
  };

  /**
   * Cria a avaliação; com `tarefaId`, é a tarefa que passa a valer nota. O banco grava a data na tarefa: se ele não
   * mexeu nela (`dataDe`), vale a que a tarefa tem agora, e não a de quando a janela abriu.
   */
  const criarAvaliacao = (envio: banco.AvaliacaoParaSalvar, eEla: (a: Avaliacao) => boolean, dataDe: string | null = null) => {
    let nasceu: Avaliacao | null = null;
    return salvar(
      async () => {
        if (dataDe) {
          const tarefa = await banco.acharTarefa(dataDe);
          if (falhou(tarefa)) return tarefa;
          if (!tarefa) return { erro: NAO_ACHOU };
          envio.data = tarefa.due_date; // `eEla` confere por ela
        }
        const r = await banco.salvarAvaliacao(envio);
        if (falhou(r)) return r;
        nasceu = r;
        return null;
      },
      (d) => d.avaliacoes.some(eEla),
      { novas: () => (nasceu ? [["avaliacoes", nasceu], ...tarefaDa(nasceu)] : []) },
    );
  };
  /** Uma avaliação nova não leva id: ela é a igual ao pedido que não estava na tela antes. */
  const igualENova = (envio: banco.AvaliacaoParaSalvar) => {
    const conhecidas = new Set(visto.current.avaliacoes.map((a) => a.id));
    return (a: Avaliacao) => !conhecidas.has(a.id) && tem(a, banco.camposDaAvaliacao(envio));
  };
  const paraSalvar = (d: DadosDaEntrega, id: string | null, tarefaId: string | null): banco.AvaliacaoParaSalvar | null =>
    d.nota && { id, courseId: d.courseId, nome: d.nome.trim(), tipo: d.nota.tipo, peso: d.nota.peso, data: d.data, tarefaId };

  /** `novas`: a entrega que está no banco, mas ainda não na tela. */
  const mudarEntrega = async (d: DadosDaEntrega, alvoDaEntrega: AlvoDaEntrega, novas?: () => Nova<Dados>[]): Promise<boolean> => {
    const nome = d.nome.trim();
    const mudou = d.mudou ?? { nome: true, data: true };
    const naTarefa = { ...(mudou.nome && { title: nome }), ...(mudou.data && { due_date: d.data }) };
    const { avaliacao, idDaAvaliacao, idDaTarefa, tarefa } = resolver(alvoDaEntrega);

    const envio = paraSalvar(d, idDaAvaliacao, idDaAvaliacao ? null : idDaTarefa);
    if (envio && !idDaAvaliacao) return criarAvaliacao(envio, igualENova(envio), mudou.data ? null : idDaTarefa);
    if (envio) {
      const { course_id: _materia, due_date, ...resto } = banco.camposDaAvaliacao(envio);
      const campos = mudou.data ? { ...resto, due_date } : resto;
      // Como no banco: o nome da tarefa só acompanha se ainda era o da avaliação.
      const title = tarefa?.title === avaliacao?.name ? nome : tarefa?.title;
      const naTela = { title, ...(mudou.data && { due_date: d.data }) };
      return salvar(
        async () => {
          // A função grava a data na tarefa: sem ele mexer nela, só as colunas da avaliação.
          if (!mudou.data) return banco.atualizar("college_assessments", idDaAvaliacao, campos);
          const r = await banco.salvarAvaliacao(envio);
          return falhou(r) ? r : null;
        },
        temLinha("avaliacoes", idDaAvaliacao, campos),
        { novas, mudanca: (x) => trocar("tarefas", idDaTarefa, naTela)(trocar("avaliacoes", idDaAvaliacao, campos)(x)) },
      );
    }

    if (idDaAvaliacao) {
      // Sem tarefa, tirar a nota perderia a prova inteira.
      if (!idDaTarefa) {
        toast.error(ERRO);
        return false;
      }
      const colunas = Object.keys(naTarefa);
      // Sem nada a gravar na tarefa, ainda é preciso saber se ela existe.
      const naTarefaPrimeiro = async () => {
        if (colunas.length) return banco.atualizar("tasks", idDaTarefa, naTarefa);
        const r = await banco.acharTarefa(idDaTarefa);
        return falhou(r) ? r : r ? null : { erro: NAO_ACHOU };
      };
      const desfazer = async () => (colunas.length ? banco.atualizar("tasks", idDaTarefa, soAsChaves(tarefa ?? {}, colunas)) : null);
      // A tarefa primeiro: se ela já não existe, a avaliação fica.
      return salvar(
        () => juntas(naTarefaPrimeiro, () => banco.excluirAvaliacao(idDaAvaliacao, false, null), desfazer),
        (x) => !temLinha("avaliacoes", idDaAvaliacao)(x) && temLinha("tarefas", idDaTarefa, naTarefa)(x),
        {
          novas,
          aoGravar: () => esquecer(idDaAvaliacao),
          mudanca: (x) => {
            const depois = trocar("tarefas", idDaTarefa, naTarefa)(x);
            return { ...depois, avaliacoes: depois.avaliacoes.filter((a) => a.id !== idDaAvaliacao) };
          },
        },
      );
    }

    if (Object.keys(naTarefa).length === 0) return true;
    return salvar(() => banco.atualizar("tasks", idDaTarefa, naTarefa), temLinha("tarefas", idDaTarefa, naTarefa), {
      novas,
      mudanca: trocar("tarefas", idDaTarefa, naTarefa),
    });
  };

  const procurarAvaliacao = async (courseId: string, qual: (a: Avaliacao) => boolean): Promise<Nova<Dados>[] | Falha> => {
    const r = await banco.acharAvaliacao(courseId, qual);
    if (falhou(r)) return r;
    return r ? [["avaliacoes", r], ...tarefaDa(r)] : [];
  };
  const procurarTarefa = async (id: string): Promise<Nova<Dados>[] | Falha> => {
    const r = await banco.acharTarefa(id);
    if (falhou(r)) return r;
    return r ? [["tarefas", r]] : [];
  };

  // Por matéria, a última entrega nova que não deu para salvar.
  const queFalharam = useRef(new Map<string, Tentativa>());
  const criarEntrega = async (d: DadosDaEntrega): Promise<boolean> => {
    const [nome, pedido] = [d.nome.trim(), JSON.stringify(d)];
    const anterior = queFalharam.current.get(d.courseId);
    const antes = anterior?.nome === nome ? anterior : undefined;
    const achadas = antes ? await antes.procurar() : [];
    if (falhou(achadas)) {
      toast.error(ERRO);
      return false;
    }
    // Ela tinha gravado: salvar de novo é mudar essa. Mas, se já apareceu na tela, só o pedido idêntico é ela;
    // outro, mesmo com o nome igual, é outra entrega.
    const jaAparece = achadas.some(([lista, { id }]) => (visto.current[lista] as { id: string }[]).some((x) => x.id === id));
    if (achadas.length > 0 && (antes.pedido === pedido || !jaAparece)) {
      const idEm = (qual: keyof Dados) => achadas.find(([lista]) => lista === qual)?.[1].id;
      const [avaliacaoId, tarefaId] = [idEm("avaliacoes"), idEm("tarefas")];
      const mudou = await mudarEntrega(d, { avaliacaoId, tarefaId }, () => achadas);
      const procurar = () => (avaliacaoId ? procurarAvaliacao(d.courseId, (a) => a.id === avaliacaoId) : procurarTarefa(tarefaId));
      if (mudou) queFalharam.current.delete(d.courseId);
      else queFalharam.current.set(d.courseId, { ...antes, pedido, procurar });
      return mudou;
    }

    const id = antes && achadas.length === 0 ? antes.id : crypto.randomUUID();
    const envio = paraSalvar(d, null, null);
    const eEla = envio && igualENova(envio);
    let nasceu: Entrega | null = null;
    const salvou = envio
      ? await criarAvaliacao(envio, eEla)
      : await salvar(
          async () => {
            const r = await criarTarefa(id, d.courseId, nome, d.data);
            if (falhou(r)) return r;
            nasceu = r;
            return null;
          },
          temLinha("tarefas", id),
          { novas: () => (nasceu ? [["tarefas", nasceu]] : []) },
        );
    const procurar = () => (envio ? procurarAvaliacao(d.courseId, eEla) : procurarTarefa(id));
    if (salvou) queFalharam.current.delete(d.courseId);
    else queFalharam.current.set(d.courseId, { nome, pedido, id, procurar });
    return salvou;
  };

  const salvarEntrega = (d: DadosDaEntrega, alvoDaEntrega: AlvoDaEntrega) =>
    acao("salvarEntrega", [d, alvoDaEntrega], false, () =>
      alvoDaEntrega.avaliacaoId || alvoDaEntrega.tarefaId ? mudarEntrega(d, alvoDaEntrega) : criarEntrega(d),
    );

  /** `comTarefa` só vale para a que tem nota; a comum é a própria tarefa. */
  const excluirEntrega = (alvoDaEntrega: AlvoDaEntrega, comTarefa: boolean) =>
    acao("excluirEntrega", [alvoDaEntrega, comTarefa], false, async () => {
      const { idDaAvaliacao, idDaTarefa } = resolver(alvoDaEntrega);
      const vaiATarefa = comTarefa || !idDaAvaliacao;
      // As tarefas lidas são as do semestre da tela: se ele trocar no meio, a falta dela ali não prova nada.
      const termo = escolher(visto.current, { termId, courseId }, hoje)?.id;
      return salvar(
        async () => {
          if (idDaAvaliacao) return banco.excluirAvaliacao(idDaAvaliacao, comTarefa, idDaTarefa);
          return idDaTarefa ? banco.apagar("tasks", idDaTarefa) : { erro: NAO_ACHOU };
        },
        (d) =>
          !temLinha("avaliacoes", idDaAvaliacao)(d) &&
          !(vaiATarefa && idDaTarefa && (d.ligacao?.termId !== termo || temLinha("tarefas", idDaTarefa)(d))),
        {
          aoGravar: () => esquecer(idDaAvaliacao, vaiATarefa ? idDaTarefa : null),
          mudanca: (d) => ({
            ...d,
            avaliacoes: d.avaliacoes.filter((a) => a.id !== idDaAvaliacao),
            tarefas: vaiATarefa ? d.tarefas.filter((t) => t.id !== idDaTarefa) : d.tarefas,
          }),
        },
      );
    });

  const lancarNota = (avaliacaoId: string, nota: number | null) =>
    acao("lancarNota", [avaliacaoId, nota], false, () =>
      salvar(() => banco.atualizar("college_assessments", avaliacaoId, { grade: nota }), temLinha("avaliacoes", avaliacaoId, { grade: nota }), {
        mudanca: (d) => {
          // Como no banco: a primeira nota conclui a tarefa aberta; corrigir ou apagar não mexe nela.
          const antes = d.avaliacoes.find((a) => a.id === avaliacaoId);
          const tarefa = antes?.grade === null && nota !== null ? d.tarefas.find((t) => t.id === antes.task_id && aberta(t)) : undefined;
          const comNota = trocar("avaliacoes", avaliacaoId, { grade: nota })(d);
          return tarefa ? trocar("tarefas", tarefa.id, { status: "feito" })(comNota) : comNota;
        },
      }),
    );

  const mudarSituacao = (tarefaId: string, status: Entrega["status"]) =>
    acao("mudarSituacao", [tarefaId, status], false, () =>
      salvar(() => banco.atualizar("tasks", tarefaId, { status }), temLinha("tarefas", tarefaId, { status }), {
        mudanca: trocar("tarefas", tarefaId, { status }),
      }),
    );
  const concluirEntrega = (tarefaId: string, feita: boolean) => mudarSituacao(tarefaId, feita ? "feito" : "a_fazer");
  const voltarAValer = (tarefaId: string) => mudarSituacao(tarefaId, "a_fazer");

  return {
    carregando: !erro && (!pronto || semSaber),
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
