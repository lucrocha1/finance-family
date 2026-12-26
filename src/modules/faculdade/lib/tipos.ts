// Os campos têm o nome das colunas do banco; dia é "AAAA-MM-DD" e hora é "HH:MM".
export type DiaDaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = segunda, 7 = domingo
export type Bloco = { weekday: DiaDaSemana; start: string; end: string };
export type DiaSemAula = { from: string; to: string; reason: string };
export type LinkDaMateria = { label: string; url: string };
export type TipoDeMateria = "obrigatoria" | "eletiva" | "livre" | "extra";
export type Situacao = "cursando" | "aprovada" | "reprovada" | "trancada";

export type Semestre = {
  id: string;
  number: number;
  name: string;
  starts_on: string;
  ends_on: string;
  days_off: DiaSemAula[];
  project_id: string | null;
};

export type Materia = {
  id: string;
  term_id: string;
  code: string | null;
  name: string;
  short_name: string;
  kind: TipoDeMateria;
  class_credits: number;
  work_credits: number;
  class_code: string | null;
  slots: Bloco[];
  professor: string | null;
  room: string | null;
  links: LinkDaMateria[];
  absence_limit: number | null;
  deliverable_id: string | null;
  result: Situacao;
  position: number;
};

export type Falta = { id: string; course_id: string; day: string; starts_at: string };

export type TipoDeAvaliacao = "prova" | "trabalho";

export type Avaliacao = {
  id: string;
  course_id: string;
  name: string;
  kind: TipoDeAvaliacao;
  weight: number;
  grade: number | null;
  task_id: string | null;
  due_date: string | null;
  position: number;
};

// Uma tarefa de um entregável do semestre.
export type Entrega = {
  id: string;
  title: string;
  status: "a_fazer" | "fazendo" | "feito" | "cancelado";
  due_date: string | null;
  project_id: string | null;
  deliverable_id: string | null;
};
