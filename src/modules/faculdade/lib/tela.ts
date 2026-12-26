// O que as telas da FEA dividem.
import { aulasDoDia, botoesDeFalta, paraData, type Aula, type BotaoDeFalta } from "./dias";
import { lerDecimal } from "./medias";
import { horarioDoDia, mesmosBlocos, problemaDoBloco, problemaDosBlocos } from "./horario";
import type { ResumoDeFaltas } from "./faltas";
import type { Avaliacao, Bloco, Entrega, Falta, Materia, Semestre } from "./tipos";

/** Tamanhos dos campos: os mesmos dos `check` do banco (migration 20261226120000_fea_semestre.sql). */
export const LIMITES = { semestre: 60, nome: 120, curto: 40, codigo: 12, turma: 10, professor: 80, sala: 80 };
const AULAS_NO_MAXIMO = 10;

/** O que o banco recusaria (ou contaria errado) no horário de uma matéria. */
export function problemaDoHorario(slots: Bloco[]): string | null {
  const torto = slots.map(problemaDoBloco).find(Boolean);
  if (torto) return torto;
  if (slots.length > AULAS_NO_MAXIMO) return `No máximo ${AULAS_NO_MAXIMO} aulas por matéria.`;
  return problemaDosBlocos(slots);
}

export const HORARIO_PENDENTE = "Toque em Acrescentar horário ou apague o horário.";

/** A turma publicada que está valendo: o código e o horário têm que bater. */
export function turmaMarcada(turmas: Record<string, Bloco[]>, turma: string | null, slots: Bloco[]): string | null {
  return turma && turmas[turma] && mesmosBlocos(turmas[turma], slots) ? turma : null;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "1º de março", a partir de "AAAA-MM-DD". */
export function diaPorExtenso(dia: string): string {
  const [, mes, numero] = dia.split("-").map(Number);
  return `${numero === 1 ? "1º" : numero} de ${MESES[mes - 1]}`;
}

export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const diaDaSemana = (dia: string) => paraData(dia).getDay(); // 0 = domingo
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export const nomeDoDia = (dia: string) => DIAS[diaDaSemana(dia)];
/** "qua", "sáb". */
export const diaAbreviado = (dia: string) => nomeDoDia(dia).slice(0, 3);
const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);
/** "14/04". */
export const diaEMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** "Qua 14", o topo de uma coluna da semana. */
export const rotuloDaColuna = (dia: string) => `${maiuscula(diaAbreviado(dia))} ${Number(dia.slice(8, 10))}`;

export function tituloDaSemana(dias: string[]): string {
  const [primeiro, ultimo] = [dias[0], dias[dias.length - 1]];
  const mesmoMes = primeiro.slice(0, 7) === ultimo.slice(0, 7);
  const de = mesmoMes ? diaPorExtenso(primeiro).split(" de ")[0] : diaPorExtenso(primeiro);
  return `Semana de ${de} a ${diaPorExtenso(ultimo)}`;
}

/** "terça e quinta", a partir do horário. */
export function diasDaMateria(slots: Bloco[]): string {
  const nomes = [...new Set(slots.map((b) => b.weekday))].sort((a, b) => a - b).map((d) => DIAS[d % 7]);
  if (nomes.length < 2) return nomes[0] ?? "sem horário";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** O subtítulo da matéria de hoje: a noite de duas aulas, ou os horários. */
export const quandoHoje = (aulas: Pick<Bloco, "start" | "end">[]) =>
  aulas.length === 2 && aulas.every((a) => a.start >= "18:00") ? "2 aulas na mesma noite" : horarioDoDia(aulas);

/**
 * Os botões que sobram depois de marcar `marcadas`. Na noite comum, qualquer falta recolhe os três; fora dela
 * ("a tudo" e um por aula), ficam os das aulas por marcar, para uma não esconder as outras.
 */
export function botoesQueSobram(aulas: Aula[], marcadas: Aula[]): BotaoDeFalta[] {
  const botoes = botoesDeFalta(aulas);
  if (marcadas.length === 0) return botoes;
  if (botoes[0]?.rotulo !== "Faltei a tudo") return [];
  const falta = (a: Aula) => !marcadas.includes(a);
  const varias = aulas.filter(falta).length > 1;
  return botoes.filter((b, i) => (i === 0 ? varias : b.aulas.every(falta)));
}

/** Numa noite de mais de uma matéria, sem ter faltado a tudo, diz de qual foi. */
export function avisoDeFalta(aulas: Aula[], marcadas: Aula[]): string {
  const materias = (lista: Aula[]) => [...new Set(lista.map((a) => a.curto))];
  const quais = marcadas.length < aulas.length && materias(aulas).length > 1 ? ` (${materias(marcadas).join(" e ")})` : "";
  return `Falta registrada: ${contar(marcadas.length, "aula", "aulas")} de hoje${quais}.`;
}

/** Nota com uma casa e vírgula. */
export const notaComVirgula = (n: number) => n.toFixed(1).replace(".", ",");
export const numeroComVirgula = (n: number) => String(n).replace(".", ",");

export const COR_DO_TOM: Record<ResumoDeFaltas["tom"], string> = {
  normal: "text-muted-foreground",
  atencao: "text-warning",
  estourou: "text-destructive",
};

export const enderecoDaTarefa = ({ id, project_id }: Pick<Entrega, "id" | "project_id">) =>
  project_id ? `/tarefas/projetos/${project_id}?tarefa=${id}` : `/tarefas?tarefa=${id}`;

export type EntregaDaTela = {
  tarefa: Entrega & { due_date: string };
  materia: Materia;
  avaliacao: Avaliacao | undefined;
  selo: "Prova" | "Entrega";
};

/**
 * As abertas com prazo das matérias não trancadas, da mais antiga (atrasada) para a frente. A de uma avaliação conta
 * mesmo movida para fora do projeto em Tarefas; a sem nota, só enquanto está no entregável.
 */
export function entregasAbertas(materias: Materia[], entregas: Entrega[], avaliacoes: Avaliacao[]): EntregaDaTela[] {
  return entregas
    .flatMap((t): EntregaDaTela[] => {
      const avaliacao = avaliacoes.find((a) => a.task_id === t.id);
      const dela = (m: Materia) => (avaliacao ? m.id === avaliacao.course_id : !!t.deliverable_id && m.deliverable_id === t.deliverable_id);
      const materia = materias.find((m) => m.result !== "trancada" && dela(m));
      if (!materia || !t.due_date || (t.status !== "a_fazer" && t.status !== "fazendo")) return [];
      return [{ tarefa: { ...t, due_date: t.due_date }, materia, avaliacao, selo: avaliacao?.kind === "prova" ? "Prova" : "Entrega" }];
    })
    .sort((a, b) => a.tarefa.due_date.localeCompare(b.tarefa.due_date));
}

type ComData = Avaliacao & { due_date: string };
/** A que ainda deveria estar em Tarefas: sem nota, com data e de matéria não trancada. */
export const esperaTarefa = (a: Avaliacao, m: Pick<Materia, "result"> | undefined): a is ComData =>
  a.grade === null && !!a.due_date && !!m && m.result !== "trancada";

export type AvaliacaoSemTarefa = { avaliacao: ComData; materia: Materia; situacao: "sem tarefa" | "cancelada" };

/** As que não aparecem nas próximas porque a tarefa foi apagada ou cancelada em Tarefas, por data. */
export function avaliacoesSemTarefa(materias: Materia[], entregas: Entrega[], avaliacoes: Avaliacao[]): AvaliacaoSemTarefa[] {
  return avaliacoes
    .flatMap((a): AvaliacaoSemTarefa[] => {
      const materia = materias.find((m) => m.id === a.course_id);
      if (!materia || !esperaTarefa(a, materia)) return [];
      const situacao = !a.task_id ? "sem tarefa" : entregas.find((t) => t.id === a.task_id)?.status === "cancelado" ? "cancelada" : null;
      return situacao ? [{ avaliacao: a, materia, situacao }] : [];
    })
    .sort((a, b) => a.avaliacao.due_date.localeCompare(b.avaliacao.due_date));
}

/** O que há de errado no peso digitado, contando o das outras avaliações da matéria. */
export function problemaDoPeso(texto: string, outros: number): string | null {
  const peso = lerDecimal(texto);
  if (peso === null || peso <= 0 || peso > 100 || !/^\d+([.,]\d{1,2})?$/.test(texto.trim())) {
    return "O peso vai de mais que 0 até 100, com até duas casas.";
  }
  // Em centésimos, para o ponto flutuante não inventar sobra.
  const sobra = Math.max(0, Math.round((100 - outros) * 100) / 100);
  return peso > sobra ? `Os pesos passam de 100%: sobram ${numeroComVirgula(sobra)}%.` : null;
}

// ---------- A página de uma matéria ----------

/** A nota digitada: vazio é sem nota; torta, diz o porquê. */
export function lerNota(texto: string): { nota: number | null } | { problema: string } {
  if (!texto.trim()) return { nota: null };
  const nota = lerDecimal(texto);
  if (nota === null || nota > 10) return { problema: "A nota vai de 0 a 10." };
  return /^\d+([.,]\d)?$/.test(texto.trim()) ? { nota } : { problema: "A nota tem no máximo uma casa." };
}

/** O limite digitado: vazio volta para a conta. */
export function lerLimite(texto: string): { limite: number | null } | { problema: string } {
  const limpo = texto.trim();
  if (!limpo) return { limite: null };
  return /^\d{1,4}$/.test(limpo) ? { limite: Number(limpo) } : { problema: "O limite é um número inteiro, de 0 para cima." };
}

export function textoDoLimite({ class_credits, absence_limit }: Pick<Materia, "class_credits" | "absence_limit">): string {
  if (absence_limit !== null) return "Limite definido por você. Para voltar à conta, mude o limite e deixe vazio.";
  if (class_credits === 0) return "Sem créditos-aula, não há limite.";
  // Créditos-aula × 15 h ÷ 2 h por aula.
  return `Limite: 30% de ${numeroComVirgula(class_credits * 7.5)} aulas. Se o professor contar diferente, você muda o total.`;
}

/** O que explica por que as faltas são contadas em noites. */
export function textoDaNoite(slots: Bloco[]): string {
  const dias = [...new Set(slots.map((b) => b.weekday))];
  return `Cada ${dias.length === 1 ? DIAS[dias[0] % 7] : "noite"} tem 2 aulas, então uma noite gasta 2 faltas.`;
}

export type DiaComFalta = { dia: string; ids: string[]; texto: string };

/** As faltas de uma matéria, um item por dia, do mais recente para trás. */
export function faltasPorDia(faltas: Falta[]): DiaComFalta[] {
  const dias = [...new Set(faltas.map((f) => f.day))].sort().reverse();
  return dias.map((dia) => {
    const doDia = faltas.filter((f) => f.day === dia).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const horas = doDia.map((f) => f.starts_at);
    const quanto =
      horas.length === 1
        ? `1 aula às ${horas[0]}`
        : horas.length === 2 && horas.every((h) => h >= "18:00")
          ? "noite toda · 2 aulas"
          : `${horas.length} aulas (${horas.join(", ")})`;
    return { dia, ids: doDia.map((f) => f.id), texto: `${diaEMes(dia)} · ${quanto}` };
  });
}

/** Os horários que dá para marcar num dia: os da matéria naquele dia da semana; fora dele, os da semana toda. */
export function aulasParaMarcar(slots: Bloco[], dia: string): Pick<Bloco, "start" | "end">[] {
  const semana = diaDaSemana(dia) || 7;
  const doDia = slots.filter((b) => b.weekday === semana);
  // Pelo começo, que é o que a falta guarda: dois dias no mesmo horário viram uma opção.
  const porComeco = new Map((doDia.length ? doDia : slots).map((b) => [b.start, b]));
  return [...porComeco.values()].sort((a, b) => a.start.localeCompare(b.start));
}

/** Dia de aula desta matéria: no período, fora dos dias sem aula e num dia da semana dela. */
export const ehDiaDaMateria = (s: Semestre, m: Materia, dia: string) =>
  aulasDoDia(s, [{ ...m, result: "cursando" }], dia).length > 0;

/** As tarefas do entregável da matéria, sem as canceladas: abertas primeiro, por prazo (sem prazo no fim). */
export function entregasDaMateria(entregas: Entrega[], { deliverable_id }: Pick<Materia, "deliverable_id">): Entrega[] {
  const ordem = (t: Entrega) => `${t.status === "feito" ? 1 : 0}|${t.due_date ?? "9999"}`;
  return entregas
    .filter((t) => !!deliverable_id && t.deliverable_id === deliverable_id && t.status !== "cancelado")
    .sort((a, b) => ordem(a).localeCompare(ordem(b)));
}

const TELA_DA_PAGINA = { nota: "notas", conteudo: "aprendizado", livro: "livros" };
/** O endereço de uma página do Conhecimento. */
export const enderecoDaPagina = ({ id, kind }: { id: string; kind: keyof typeof TELA_DA_PAGINA }) =>
  `/conhecimento/${TELA_DA_PAGINA[kind]}/${id}`;

/** Só estes viram link na tela. */
export const linkSeguro = (url: string) => /^https?:\/\//i.test(url);
