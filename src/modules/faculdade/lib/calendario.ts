// Fontes oficiais, lidas em 26/12/2026 (a FEA ainda pode mudar turmas e horários):
// - grade válida de 01/01/2027: https://uspdigital.usp.br/jupiterweb/listarGradeCurricular?codcg=12&codcur=12012&codhab=4&tipo=N
// - horário de 2027/1 (versão de 09/11/2026), achado em https://www.fea.usp.br/administracao/graduacao:
//   https://www.fea.usp.br/sites/default/files/editorial-20261119.1/0bfe02aec7c1e6a98fa1e24bcd5bdaa706b1ab2a741cf3a136b5c08393d0d68c.pdf
// - calendário: https://prg.usp.br/wp-content/uploads/Calendario-Escolar-2027.pdf

import type { DiaSemAula } from "./tipos";

export type Periodo = { ano: number; metade: 1 | 2; starts_on: string; ends_on: string; days_off: DiaSemAula[] };

// O motivo aparece na tela ("Hoje não tem aula: Semana Santa").
const semAula = (from: string, reason: string, to = from): DiaSemAula => ({ from, to, reason });

export const CALENDARIO: Periodo[] = [
  {
    ano: 2027,
    metade: 1,
    starts_on: "2027-03-01",
    ends_on: "2027-07-07",
    days_off: [
      semAula("2027-03-22", "Semana Santa", "2027-03-27"),
      semAula("2027-04-21", "Tiradentes"),
      semAula("2027-05-01", "Dia do Trabalho"),
      semAula("2027-05-27", "Corpus Christi", "2027-05-29"),
    ],
  },
  {
    ano: 2027,
    metade: 2,
    starts_on: "2027-08-02",
    ends_on: "2027-12-13",
    days_off: [
      semAula("2027-09-06", "Semana da Pátria", "2027-09-11"),
      semAula("2027-10-11", "Nossa Senhora Aparecida", "2027-10-12"),
      semAula("2027-10-28", "Dia do Servidor Público", "2027-10-30"),
      semAula("2027-11-01", "Finados", "2027-11-02"),
      semAula("2027-11-15", "Proclamação da República"),
      semAula("2027-11-20", "Consciência Negra"),
    ],
  },
];
