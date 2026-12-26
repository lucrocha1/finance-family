// O que as telas da FEA dividem.
import { lerDecimal } from "./medias";
import { horarioDoDia, mesmosBlocos, problemaDoBloco, problemaDosBlocos } from "./horario";
import type { ResumoDeFaltas } from "./faltas";
import type { Avaliacao, Bloco, Entrega, Materia } from "./tipos";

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

// Pelos componentes, no fuso local (new Date("AAAA-MM-DD") é UTC).
const diaDaSemana = (dia: string) => {
  const [ano, mes, numero] = dia.split("-").map(Number);
  return new Date(ano, mes - 1, numero).getDay();
};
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

/** As abertas com prazo dos entregáveis das matérias não trancadas, da mais antiga (atrasada) para a frente. */
export function entregasAbertas(materias: Materia[], entregas: Entrega[], avaliacoes: Avaliacao[]): EntregaDaTela[] {
  return entregas
    .flatMap((t): EntregaDaTela[] => {
      const materia = materias.find((m) => m.result !== "trancada" && !!t.deliverable_id && m.deliverable_id === t.deliverable_id);
      if (!materia || !t.due_date || (t.status !== "a_fazer" && t.status !== "fazendo")) return [];
      const avaliacao = avaliacoes.find((a) => a.task_id === t.id);
      return [{ tarefa: { ...t, due_date: t.due_date }, materia, avaliacao, selo: avaliacao?.kind === "prova" ? "Prova" : "Entrega" }];
    })
    .sort((a, b) => a.tarefa.due_date.localeCompare(b.tarefa.due_date));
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
