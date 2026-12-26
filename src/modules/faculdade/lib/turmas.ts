// Fontes oficiais, lidas em 26/12/2026 (a FEA ainda pode mudar turmas e horários):
// - grade válida de 01/01/2027: https://uspdigital.usp.br/jupiterweb/listarGradeCurricular?codcg=12&codcur=12012&codhab=4&tipo=N
// - horário de 2027/1 (versão de 09/11/2026), achado em https://www.fea.usp.br/administracao/graduacao:
//   https://www.fea.usp.br/sites/default/files/editorial-20261119.1/0bfe02aec7c1e6a98fa1e24bcd5bdaa706b1ab2a741cf3a136b5c08393d0d68c.pdf
// - calendário: https://prg.usp.br/wp-content/uploads/Calendario-Escolar-2027.pdf

import type { Bloco, DiaDaSemana } from "./tipos";

// Os dois blocos da noite.
const primeira = (weekday: DiaDaSemana): Bloco => ({ weekday, start: "19:30", end: "21:10" });
const segunda = (weekday: DiaDaSemana): Bloco => ({ weekday, start: "21:20", end: "23:00" });
const noite = (weekday: DiaDaSemana) => [primeira(weekday), segunda(weekday)];

// Computação e Matemática trocam os blocos de terça e quinta: a mesma turma nas duas não bate.
const tercaCedo = [primeira(2), segunda(4)];
const tercaTarde = [segunda(2), primeira(4)];

// Período ("ano/metade") -> código -> turma -> blocos. A FEA só publicou o 1º semestre de 2027.
export const TURMAS: Record<string, Record<string, Record<string, Bloco[]>>> = {
  "2027/1": {
    EAD0912: { "21": noite(5), "22": noite(5) },
    EAC0111: { "29": noite(3), "30": noite(3) },
    EAE0110: { "29": noite(1) },
    MAC0113: { "21": tercaCedo, "22": tercaTarde },
    MAT0103: { "21": tercaTarde, "22": tercaCedo },
  },
};
