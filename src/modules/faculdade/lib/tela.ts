// O que as telas da FEA dividem.
import { mesmosBlocos, problemaDoBloco, problemaDosBlocos } from "./horario";
import type { Bloco } from "./tipos";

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
