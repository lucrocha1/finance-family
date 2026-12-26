// Fontes oficiais, lidas em 26/12/2026 (a FEA ainda pode mudar turmas e horários):
// - grade válida de 01/01/2027: https://uspdigital.usp.br/jupiterweb/listarGradeCurricular?codcg=12&codcur=12012&codhab=4&tipo=N
// - horário de 2027/1 (versão de 09/11/2026), achado em https://www.fea.usp.br/administracao/graduacao:
//   https://www.fea.usp.br/sites/default/files/editorial-20261119.1/0bfe02aec7c1e6a98fa1e24bcd5bdaa706b1ab2a741cf3a136b5c08393d0d68c.pdf
// - calendário: https://prg.usp.br/wp-content/uploads/Calendario-Escolar-2027.pdf

// As obrigatórias de Administração noturno. É só o ponto de partida: na tela tudo pode ser editado.
export type MateriaDaGrade = {
  code: string;
  name: string;
  short_name: string;
  class_credits: number;
  work_credits: number;
  semestre: number; // o semestre ideal, de 1 a 10
  pede: string[]; // códigos que precisam vir antes
};

const materia = (
  semestre: number,
  code: string,
  name: string,
  short_name: string,
  class_credits: number,
  work_credits: number,
  pede: string[] = [],
): MateriaDaGrade => ({ code, name, short_name, class_credits, work_credits, semestre, pede });

export const OBRIGATORIAS: MateriaDaGrade[] = [
  materia(1, "EAD0912", "Administração", "Administração", 4, 2),
  materia(1, "EAC0111", "Fundamentos de Contabilidade", "Contabilidade", 4, 0),
  materia(1, "EAE0110", "Fundamentos de Microeconomia", "Microeconomia", 4, 0),
  materia(1, "MAC0113", "Introdução à Computação para Ciências Humanas", "Computação", 4, 0),
  materia(1, "MAT0103", "Matemática para Administração e Contabilidade", "Matemática", 4, 0),
  materia(2, "EAC0205", "Custos para Decisão e Controle", "Custos", 4, 0, ["EAC0111"]),
  materia(2, "EAE0111", "Fundamentos de Macroeconomia", "Macroeconomia", 4, 0, ["EAE0110"]),
  materia(2, "MAE0116", "Noções de Estatística", "Estatística", 4, 0),
  materia(2, "EAD0616", "Teoria das Organizações", "Teoria das Organizações", 2, 1),
  materia(2, "EAD0745", "Marketing I: Conceitos e Estratégias", "Marketing I", 4, 0),
  materia(3, "DFD0123", "Instituições de Direito", "Instituições de Direito", 4, 0),
  materia(3, "EAD0831", "Mercados Financeiros e Matemática Financeira", "Mercados Financeiros", 4, 0),
  materia(3, "EAD0746", "Marketing II", "Marketing II", 4, 2, ["EAD0745"]),
  materia(3, "EAD0756", "Modelos Matemáticos e Estatísticos para Decisão", "Modelos para Decisão", 4, 0, ["MAT0103", "MAE0116"]),
  materia(3, "EAD0757", "Tecnologias Digitais nas Organizações", "Tecnologias Digitais", 4, 0),
  materia(4, "EAD0611", "Estratégia Empresarial", "Estratégia Empresarial", 4, 0, ["EAD0616"]),
  materia(4, "EAD0627", "Organizações e Sociedade", "Organizações e Sociedade", 4, 0),
  materia(4, "EAD0767", "Gestão de Operações", "Operações", 4, 0, ["MAT0103", "MAE0116"]),
  materia(4, "EAD0832", "Finanças Corporativas", "Finanças Corporativas", 4, 0, ["EAD0831", "EAC0205"]),
  materia(4, "DTB0603", "Direito do Trabalho", "Direito do Trabalho", 2, 0),
  materia(4, "PST0294", "Introdução à Psicologia", "Psicologia", 2, 0),
  materia(5, "EAD0617", "Execução da Estratégia: Estrutura e Avaliação", "Execução da Estratégia", 2, 0, ["EAD0611"]),
  materia(5, "EAD0622", "Gestão de Pessoas", "Gestão de Pessoas", 4, 0, ["EAD0627"]),
  materia(5, "EAD0675", "Economia Aplicada para Empresas", "Economia para Empresas", 4, 0, ["EAE0110"]),
  materia(5, "EAD0791", "Ética e Organizações", "Ética e Organizações", 2, 1),
  materia(6, "EAD0668", "Logística e Cadeia de Suprimentos", "Logística", 4, 0, ["EAD0767"]),
  materia(6, "EAD0679", "Mercados e Macroambiente", "Mercados e Macroambiente", 4, 0, ["EAE0110", "EAE0111"]),
  materia(6, "EAD0904", "Solução de Problemas em Negócios", "Solução de Problemas", 4, 2, ["EAD0756", "EAD0757"]),
  materia(7, "DEF0261", "Legislação Tributária", "Legislação Tributária", 2, 0),
  materia(7, "EAD0376", "Economia da Estratégia", "Economia da Estratégia", 4, 0, ["EAD0675", "EAD0679"]),
  materia(8, "1201201", "Empreendedorismo e Inovação", "Empreendedorismo e Inovação", 4, 6),
  materia(8, "EAD0911", "Metodologia da Pesquisa Científica", "Metodologia da Pesquisa", 1, 1),
  materia(9, "EAD0600", "Trabalho de Conclusão de Curso I", "TCC I", 2, 6, ["EAD0911"]),
  materia(9, "EAD0604", "Estágio Supervisionado", "Estágio", 1, 5),
  materia(10, "EAD0601", "Trabalho de Conclusão de Curso II", "TCC II", 2, 6, ["EAD0600"]),
];
