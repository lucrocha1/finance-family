# FEA USP, entrega 1 (Semestre) — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O espaço "FEA USP" no menu, com Montar o semestre, Semestre e a página da matéria, ligado a Tarefas e ao
Conhecimento, no ar antes de 01/03/2027.

**Architecture:** Migration com quatro tabelas `college_*`, duas colunas em `notes` e funções que criam o que é das duas áreas
numa transação só. O módulo novo `src/modules/faculdade/` tem as contas em libs puras, um hook que lê e grava
(`useSemestre`) e três telas. Tarefas não muda de código; o Conhecimento ganha o campo, o filtro e o ponto da matéria.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, date-fns, Supabase (cliente sem tipos),
Vitest + Testing Library, PGlite. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md` (regras, colunas, textos e casos de borda saem de lá; em
dúvida, vale o desenho). Mockup: `docs/design/fea-usp/` (`montar.html`, `semestre.html`, `materia.html`). No mockup, faltas,
notas e entregas são exemplos, e as cores e fontes são as do design system: use os tokens do app, não os valores do arquivo.

## Global Constraints

- Ramo `flow-fea-usp`, worktree `.claude/worktrees/flow-fea`. Primeiro passo de todos: `npm ci` ali (não tem `node_modules`).
- Nada de push na `main` nem de publicar sem o OK do Lucas. Push só de `flow-fea-usp`. Não mexer em `AGENTS.md`.
- Nunca `rm -r`, `rm -rf`, `Remove-Item -Recurse` nem `git stash`. Caminho sempre entre aspas (a pasta tem espaço no nome).
- Só a entrega 1: Curso, Créditos, Fechar o semestre, `college_curriculum`, `college_activities` e `college_degree` ficam fora.
- Módulo não importa módulo; `src/components`, `src/lib` e `src/hooks` não importam de `@/modules/`. Cor só pelos tokens.
- Tabela nova: `user_id` com RLS `user_id = auth.uid()` nas quatro operações, `grant … to authenticated`, `revoke … from anon`,
  sem `family_id`. Funções `security invoker` com `set search_path = public`.
- Limite de faltas = 30% de (créditos-aula × 15 ÷ 2), para baixo. Passa com 5,0 e 70% de presença. Bloco de até 120 minutos.
- Nada que apague uma página do Conhecimento.
- Na tela, "notas" são as de prova e "anotações" são as páginas. pt-BR com acentos; datas DD/MM/AAAA ou DD/MM; decimal com
  vírgula. Toque de 44 px; no celular (390 px) só a grade da semana rola para o lado.
- Só dados inventados em teste (professor "Prof. Exemplo"). Comentários curtos, em português, no estilo do repositório.
- Checagens: `npx vitest run --pool=threads <arquivos>`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint <arquivos>`.
  Commits terminam com `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Outra sessão constrói Documentos e mexe em `navigation.ts`, `App.tsx`, `CLAUDE.md`, `docs/roteiro.md` e nos testes do mapa e da
  estrutura: mudar nesses arquivos só as linhas da FEA.

## Review Focus

1. **Leitura que falhou:** não pode parecer "você ainda não tem semestre" (ele montaria outro por cima). Mostra o erro e
   "Tentar de novo". (Tasks 4 e 5)
2. **Toque duplo, ou dois aparelhos, em "Faltei a noite toda":** conta uma vez e não dá erro. (Tasks 1, 4 e 6)
3. **Nota e peso com vírgula, e três provas de 33,33%:** "6,5" vale 6,5, e 33,33 + 33,33 + 33,34 fecha 100. (Tasks 2 e 7)
4. **Projeto apagado em Tarefas com a FEA aberta em outra aba:** criar uma prova não some calado: refaz a ligação ou diz o que
   houve, e o que ele digitou continua na janela. (Tasks 1, 4 e 6)
5. **Nome curto com caractere que o título da página não aceita ("C#"), ou título já usado:** "Anotar a aula de hoje" abre a
   página mesmo assim. (Task 4)

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `supabase/migrations/20261226120000_fea_semestre.sql` | tabelas, colunas em `notes`, funções, gatilhos, RLS |
| `src/modules/faculdade/lib/tipos.ts` | os tipos do módulo |
| `.../lib/horario.ts`, `faltas.ts`, `medias.ts`, `dias.ts` | as contas, puras |
| `.../lib/grade.ts`, `turmas.ts`, `calendario.ts`, `montar.ts` | os dados que vêm prontos e o rascunho do semestre |
| `.../lib/faculdadeBanco.ts` | ler e gravar no Supabase |
| `.../hooks/useSemestre.ts`, `useAnotacoes.ts` | os dados das telas |
| `.../components/*` | peças das telas (cada task diz as suas) |
| `.../pages/Semestre.tsx`, `Montar.tsx`, `Materia.tsx` | as telas |
| `src/modules/conhecimento/hooks/useMaterias.ts`, `components/campos/CampoMateria.tsx` | a matéria vista do Conhecimento |
| `src/modules/conhecimento/lib/rede.ts`, `components/grafo/*`, `pages/Grafo.tsx`, `Notas.tsx`, `Pagina.tsx` | o ponto, o filtro e o campo |

---

### Task 1: O banco

**Files:** Create `supabase/migrations/20261226120000_fea_semestre.sql`; Test `src/test/migrationFea.test.ts` (PGlite). O
`bancoComSupabase` recebe a lista: `20261217150000_tarefas_projetos.sql`, `20261218100000_entregaveis.sql`,
`20261218110000_entregaveis_repeticao.sql`, as duas do Conhecimento e a nova. `create role anon nologin` antes dela, como em
`migrationLogins.test.ts`.

**Produces:** as tabelas `college_terms`, `college_courses`, `college_absences`, `college_assessments` com as colunas do desenho;
`notes.college_course_id`, `notes.class_day`; e

```sql
college_start_term(p_term jsonb, p_courses jsonb) returns uuid
  -- p_term: {number, name, starts_on, ends_on, days_off}
  -- p_courses: [{code, name, short_name, kind, class_credits, work_credits, class_code, slots}], a ordem vira position
college_link_term(p_term_id uuid) returns uuid                      -- o id do projeto
college_save_assessment(p_id uuid, p_course_id uuid, p_name text, p_kind text, p_weight numeric, p_due_date date, p_task_id uuid)
  returns public.college_assessments
college_delete_assessment(p_id uuid, p_delete_task boolean) returns void
college_delete_term(p_term_id uuid, p_delete_project boolean) returns void
college_slots_valid(jsonb) returns boolean                          -- immutable; também college_days_off_valid, college_links_valid
```

- [ ] **Step 1: Testes que falham.** Um `it` para cada linha:
  - `college_start_term` com as 5 matérias do 1º semestre cria 1 semestre, 5 matérias na ordem, a área "Faculdade", o projeto
    "FEA · 1º semestre de 2027" (`em_andamento`, prazo `2027-07-07`, na área) e 5 entregáveis com os nomes curtos;
  - com uma matéria inválida na lista (bloco de 210 minutos), nada fica: 0 linhas em todas as tabelas, inclusive `projects` e
    `areas`;
  - já existindo a área "faculdade" (minúscula), usa essa; `number` repetido → `23505`;
  - `college_link_term` duas vezes não duplica nada; matéria trancada não ganha entregável; matéria nova num semestre com
    projeto ganha o dela;
  - apagar o projeto deixa `project_id`, `deliverable_id` e `task_id` nulos e mantém peso, nota e `due_date`; `college_link_term`
    depois recria projeto, entregáveis e a tarefa das avaliações sem nota e com data (as com nota não);
  - apagar só um entregável e ligar de novo recria o entregável e devolve a ele as tarefas de avaliação que ficaram no projeto;
  - `college_save_assessment`: com data cria a tarefa no entregável com o prazo; sem data não cria; `p_task_id` aproveita a
    tarefa (continua 1 em `tasks`); a mesma tarefa em duas avaliações → `23505`; tarefa de fora do entregável da matéria →
    `23514`; editar o peso de uma tarefa que foi para outro projeto não muda `project_id` nem `deliverable_id` dela; ganhar data
    cria a tarefa e perder a data deixa o prazo nulo; com o projeto apagado, refaz a ligação antes de criar;
  - `college_delete_assessment(…, false)` mantém a tarefa e `true` apaga;
  - mudar `tasks.due_date` copia para `college_assessments.due_date`;
  - lançar a nota põe a tarefa aberta em `feito` (preenche `completed_at`); apagar a nota não reabre; tarefa cancelada continua
    cancelada;
  - renomear a matéria, renomear a avaliação e mudar `ends_on` mudam o entregável, o título e o prazo do projeto quando eram
    iguais, e não mudam quando ele já tinha trocado;
  - `college_delete_term(…, false)` mantém projeto e tarefas; `true` apaga; nos dois casos, e ao apagar uma matéria, as páginas
    ficam com `college_course_id` nulo;
  - falta repetida (matéria, dia, horário) → `23505`; com `on conflict do nothing` passa e continua uma;
  - `notes`: matéria em nota, conteúdo e livro passa; em frase → `23514`; matéria de outro usuário → `23514`;
  - checagens: `ends_on` antes de `starts_on`, `number` 0 e 21, peso 0 e 100,01, nota 10,1, `weekday` 8, bloco com fim antes do
    começo, de 121 minutos, 11 blocos, link `javascript:`, `days_off` com `to` antes de `from`;
  - um usuário não vê, muda nem apaga nada do outro nas quatro tabelas, nem usa `term_id`, `course_id`, `project_id` ou
    `task_id` do outro; `anon` não tem permissão em nenhuma.
- [ ] **Step 2:** `npx vitest run --pool=threads src/test/migrationFea.test.ts` → falha (arquivo não existe).
- [ ] **Step 3: Migration** no formato das outras: cabeçalho dizendo o que faz, "Aplicar ANTES de publicar o app novo" e o
  diagnóstico (`to_regclass` das quatro dá nulo; `public.projects`, `public.deliverables`, `public.notes` não dão), `begin; …
  notify pgrst, 'reload schema'; commit;`. Pontos que o teste não decide:
  - posse: FK composta `(term_id, user_id)` e `(course_id, user_id)` com `unique (id, user_id)` na mãe; `project_id`,
    `deliverable_id` e `task_id` conferidos no `with check` das políticas, como em `deliverables`;
  - `college_link_term` começa com `select … for update` no semestre (dois aparelhos não criam dois projetos);
  - índices em toda FK e em `user_id`; `task_id` com índice único parcial (`where task_id is not null`);
  - `slots` guarda `start` e `end` como "HH:MM"; o validador confere o formato antes de converter, para o erro ser `23514`.
- [ ] **Step 4:** o mesmo comando → passa; e `npx vitest run --pool=threads src/test/migrationConhecimento.test.ts
  src/test/conhecimentoBanco.test.ts src/test/livrosFrasesBanco.test.ts src/test/noFamily.test.ts` → passa.
- [ ] **Step 5:** commit `feat(fea): banco do semestre, das matérias, das faltas e das notas`.

### Task 2: As contas

**Files:** Create em `src/modules/faculdade/lib/`: `tipos.ts`, `horario.ts`, `faltas.ts`, `medias.ts`, `dias.ts`; Test
`src/test/faculdadeRegras.test.ts` (`@vitest-environment node`).

**Produces:**

```ts
// tipos.ts — os campos têm o nome das colunas; dia é "AAAA-MM-DD", hora é "HH:MM"
export type DiaDaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Bloco = { weekday: DiaDaSemana; start: string; end: string };
export type DiaSemAula = { from: string; to: string; reason: string };
export type LinkDaMateria = { label: string; url: string };
export type TipoDeMateria = "obrigatoria" | "eletiva" | "livre" | "extra";
export type Situacao = "cursando" | "aprovada" | "reprovada" | "trancada";
export type Semestre = { id: string; number: number; name: string; starts_on: string; ends_on: string; days_off: DiaSemAula[]; project_id: string | null };
export type Materia = { id: string; term_id: string; code: string | null; name: string; short_name: string; kind: TipoDeMateria;
  class_credits: number; work_credits: number; class_code: string | null; slots: Bloco[]; professor: string | null; room: string | null;
  links: LinkDaMateria[]; absence_limit: number | null; deliverable_id: string | null; result: Situacao; position: number };
export type Falta = { id: string; course_id: string; day: string; starts_at: string };
export type TipoDeAvaliacao = "prova" | "trabalho";
export type Avaliacao = { id: string; course_id: string; name: string; kind: TipoDeAvaliacao; weight: number; grade: number | null;
  task_id: string | null; due_date: string | null; position: number };
export type Entrega = { id: string; title: string; status: "a_fazer" | "fazendo" | "feito" | "cancelado"; due_date: string | null;
  project_id: string | null; deliverable_id: string | null };

// horario.ts
export const BLOCO_MAXIMO = 120; // minutos
export function minutos(hora: string): number;
export function dividirBloco(b: Bloco): Bloco[];              // partes iguais de até 120 min
export function problemaDoBloco(b: Bloco): string | null;     // fim antes do começo, hora incompleta
export function choques(materias: { short_name: string; slots: Bloco[] }[]): [string, string][];
export function textoDoHorario(slots: Bloco[]): string;
export function horarioDoDia(blocos: Pick<Bloco, "start" | "end">[]): string; // "19:30 às 23:00"

// faltas.ts
export function limiteDeFaltas(m: Pick<Materia, "class_credits" | "absence_limit">): number | null;
export type ResumoDeFaltas = { faltas: number; limite: number | null; restam: number | null; noites: number | null;
  tom: "normal" | "atencao" | "estourou"; curto: string; frase: string };
export function resumoDasFaltas(m: Pick<Materia, "class_credits" | "absence_limit" | "slots">, faltas: number): ResumoDeFaltas;

// medias.ts
export function lerDecimal(texto: string): number | null;     // "6,5" e "6.5"; vazio ou inválido → null
export function pesoSomado(avs: Pick<Avaliacao, "weight">[]): number;
export function mediaAteAgora(avs: Pick<Avaliacao, "weight" | "grade">[]): number | null;
export type OQueFalta = { tipo: "tirar"; nota: number } | { tipo: "passou" } | { tipo: "recuperacao" } | { tipo: "fechou"; media: number; passa: boolean };
export function precisaTirar(avs: Pick<Avaliacao, "weight" | "grade">[]): OQueFalta;
export type Simulacao = { tipo: "fecha"; media: number; passa: boolean } | { tipo: "falta-nota" } | { tipo: "falta-peso"; peso: number };
export function simular(avs: Pick<Avaliacao, "id" | "weight" | "grade">[], eSe: ReadonlyMap<string, number>): Simulacao;

// dias.ts
export type Aula = { courseId: string; curto: string; start: string; end: string };
export function semestreDaTela(semestres: Semestre[], hoje: string): Semestre | null;
export function aulasDoDia(s: Semestre, materias: Materia[], dia: string): Aula[];
export type SituacaoDoDia =
  | { tipo: "aula"; aulas: Aula[] }
  | { tipo: "sem-aula"; motivo: string | null; proxima: { dia: string; aulas: Aula[] } | null }
  | { tipo: "antes"; dias: number } | { tipo: "depois" };
export function situacaoDoDia(s: Semestre, materias: Materia[], hoje: string): SituacaoDoDia;
export type BotaoDeFalta = { rotulo: string; aulas: Aula[] };
export function botoesDeFalta(aulas: Aula[]): BotaoDeFalta[];
export function diasDaSemana(hoje: string, semanas: number, comSabado: boolean): string[]; // 5 ou 6 dias; no fim de semana, a seguinte
```

- [ ] **Step 1: Testes que falham:**
  - `limiteDeFaltas`: 4 → 9, 2 → 4, 1 → 2, 0 → `null`; `absence_limit` 12 com 4 créditos → 12, e 0 → 0;
  - `resumoDasFaltas` com 4 créditos e quarta 19:30 e 21:20: 0 → `curto` "nenhuma · dá para faltar 4 noites"; 6 → tom `atencao`,
    `frase` "Dá para faltar só mais 1 noite"; 8 → "Só resta 1 aula: nenhuma noite inteira"; 9 → tom `atencao`, "Limite atingido:
    mais uma falta reprova"; 10 → tom `estourou`, "Passou do limite por 1 aula";
  - com terça 19:30 e quinta 21:20: 1 → `curto` "1 aula · restam 8", `noites` nulo; 5 → `normal`; 6 → `atencao`; sem créditos, 3
    → `curto` "3 aulas", `limite` nulo, tom `normal`;
  - `dividirBloco` de 19:30–23:00 → 19:30–21:15 e 21:15–23:00; de 19:30–21:10 e de 08:00–10:00 → inalterados;
  - `choques`: 19:30–21:10 e 21:20–23:00 não batem; fim igual ao começo do outro não bate; sobreposição de 1 minuto bate; não
    acusa a matéria com ela mesma em dias diferentes;
  - `textoDoHorario`: "quarta, 19:30 às 23:00" e "terça 19:30 · quinta 21:20"; vazio → "sem horário";
  - `precisaTirar`: 6,5 com 40% → 4,0; 9,0 com 10% → 4,6; 4,0 com 35% → 5,6; nada lançado e lista vazia → 5,0; 9,0 com 60% →
    `passou`; 0 com 60% → `recuperacao`; tudo lançado → `fechou`;
  - três provas de 33,33, 33,33 e 33,34 e três de 33,33 com notas 5, 5 e 5 → `fechou` com 5,0; `simular` com 80% → `falta-peso` 20;
    6,5 (40), "e se" 5 (40) e 8 (20) → fecha 6,2 e passa; 4,95 → 5,0 e passa;
  - `lerDecimal`: "6,5", "6.5", " 7 " valem; "", "abc", "1,2,3" → `null`;
  - `aulasDoDia` ignora matéria trancada, dia de `days_off` e dia fora do período, e vem por horário; `situacaoDoDia`: 24/03/2027 →
    `sem-aula` com "Semana Santa" e a próxima em 29/03; 17/02/2027 → `antes` 12; 08/07/2027 → `depois`; um sábado → `sem-aula`
    com motivo nulo;
  - `semestreDaTela`: o que contém hoje; entre dois, o próximo; depois do último, o último; lista vazia → `null`;
  - `botoesDeFalta`: duas à noite → "Faltei a noite toda", "Só a primeira", "Só a segunda"; uma → "Faltei"; 10:00, 19:30 e 21:20 →
    "Faltei a tudo" e "10:00 Contabilidade"…; duas com uma de manhã → "Faltei a tudo" e um por aula;
  - `diasDaSemana("2027-04-17", 0, false)` (sábado) → 19 a 23/04; com `semanas` −1 → 12 a 16/04.
- [ ] **Step 2–4:** `npx vitest run --pool=threads src/test/faculdadeRegras.test.ts` falha; implementar; passa. Arredondar para
  cima com folga de `1e-9`, para 4,0 não virar 4,1.
- [ ] **Step 5:** commit `feat(fea): contas de faltas, notas e dias de aula`.

### Task 3: O que vem pronto

**Files:** Create em `src/modules/faculdade/lib/`: `grade.ts`, `turmas.ts`, `calendario.ts`, `montar.ts`; Test
`src/test/faculdadeDados.test.ts` (node).

**Consumes:** `Bloco`, `DiaSemAula`, `TipoDeMateria`, `Semestre`, `Materia`, `choques` da Task 2.

**Produces:**

```ts
export type MateriaDaGrade = { code: string; name: string; short_name: string; class_credits: number; work_credits: number; semestre: number; pede: string[] };
export const OBRIGATORIAS: MateriaDaGrade[];                                   // grade.ts — as 35 da tabela do desenho
export const TURMAS: Record<string, Record<string, Record<string, Bloco[]>>>;  // turmas.ts — ["2027/1"][código][turma]
export type Periodo = { ano: number; metade: 1 | 2; starts_on: string; ends_on: string; days_off: DiaSemAula[] };
export const CALENDARIO: Periodo[];                                            // calendario.ts — 2027/1 e 2027/2
// montar.ts
export type MateriaNova = Pick<Materia, "code" | "name" | "short_name" | "kind" | "class_credits" | "work_credits" | "class_code" | "slots">;
export type Rascunho = { number: number; name: string; starts_on: string; ends_on: string; days_off: DiaSemAula[]; materias: MateriaNova[] };
export function rascunhoDoSemestre(existentes: Semestre[], hoje: string): Rascunho;
export function turmasDe(code: string | null, starts_on: string): Record<string, Bloco[]>; // vazio quando a FEA não publicou
export function problemaDoRascunho(r: Rascunho): string | null;
```

`rascunhoDoSemestre`: número = maior + 1; o período é o primeiro do calendário que termina depois de hoje e começa depois do
último semestre existente; sem ele, nome "Nº semestre" (com o número) e datas vazias. As matérias são as da grade com aquele
número, `kind: "obrigatoria"`, com a primeira turma publicada (ou sem turma e sem horário).

- [ ] **Step 1: Testes que falham:** 35 obrigatórias, 118 créditos-aula, códigos únicos, todo `pede` existe e é de semestre
  anterior; por semestre: 20, 18, 20, 20, 12, 12, 6, 5, 3, 2 créditos-aula; as turmas de 2027/1 iguais à tabela do desenho e todo
  bloco com até 120 minutos; 2027/1 de 01/03 a 07/07 e 2027/2 de 02/08 a 13/12, com os `days_off` do desenho dentro do período;
  `rascunhoDoSemestre([], "2026-12-26")` → "1º semestre de 2027", 5 matérias, sem choque; com o 1º existente e hoje 10/07/2027 →
  número 2, "2º semestre de 2027", 5 matérias sem turma; com o 2º existente → "3º semestre", datas vazias, 5 matérias;
  `problemaDoRascunho`: Computação 21 com Matemática 22 → "Computação e Matemática caem no mesmo horário."; sem data → "Diga
  quando as aulas começam e terminam."; sem matéria → "Deixe pelo menos uma matéria."; matéria sem horário **não** é problema.
- [ ] **Step 2–4:** falha, implementar, passa. As três fontes do desenho em comentário no topo de cada arquivo, com a data.
- [ ] **Step 5:** commit `feat(fea): grade, turmas e calendário de 2027`.

### Task 4: Ler e gravar

**Files:** Create `src/modules/faculdade/lib/faculdadeBanco.ts`, `hooks/useSemestre.ts`, `hooks/useAnotacoes.ts`; Create
`src/test/faculdadeBancoFalso.ts` (no jeito de `vidaBancoFalso.ts`, com `rpc`); Test `src/test/faculdadeHooks.test.tsx`.

**Consumes:** o banco da Task 1, os tipos da Task 2, `MateriaNova` e `Rascunho` da Task 3, `useLista`, `soAsChaves`, `requireUser`,
`fetchAllRows`.

**Produces:**

```ts
export type DadosDaEntrega = { courseId: string; nome: string; data: string | null; nota: { tipo: TipoDeAvaliacao; peso: number } | null };
export type AlvoDaEntrega = { avaliacaoId?: string; tarefaId?: string }; // vazio = nova
export type EstadoDoProjeto = "ok" | "apagado" | "pausado" | "concluido"; // "apagado" também quando falta o entregável de uma matéria não trancada
export function useSemestre(alvo?: { termId?: string | null; courseId?: string }): {
  carregando: boolean; erro: boolean; recarregar(): Promise<void>;
  semestres: Semestre[]; semestre: Semestre | null; materias: Materia[]; faltas: Falta[]; avaliacoes: Avaliacao[]; entregas: Entrega[];
  projeto: EstadoDoProjeto;
  comecar(r: Rascunho): Promise<string | null>;               // o id do semestre
  editarSemestre(p: Partial<Pick<Semestre, "name" | "starts_on" | "ends_on" | "days_off">>): Promise<boolean>;
  excluirSemestre(comProjeto: boolean): Promise<boolean>;
  criarMateria(m: MateriaNova): Promise<boolean>;
  editarMateria(id: string, p: Partial<Materia>): Promise<boolean>;
  excluirMateria(id: string): Promise<boolean>;
  marcarFaltas(dia: string, aulas: { courseId: string; start: string }[]): Promise<boolean>;
  desmarcarFaltas(ids: string[]): Promise<boolean>;
  salvarEntrega(d: DadosDaEntrega, alvo: AlvoDaEntrega): Promise<boolean>;
  excluirEntrega(alvo: AlvoDaEntrega, comTarefa: boolean): Promise<boolean>;
  lancarNota(avaliacaoId: string, nota: number | null): Promise<boolean>;
  concluirEntrega(tarefaId: string, feita: boolean): Promise<boolean>;
  voltarAValer(tarefaId: string): Promise<boolean>;           // cancelado → a_fazer
  ligarATarefas(): Promise<boolean>; retomarProjeto(): Promise<boolean>; // college_link_term; status → em_andamento
};
export type Anotacao = { id: string; kind: "nota" | "conteudo"; title: string; dia: string; ligaPara: string[] };
export type LivroDaMateria = { id: string; title: string; author: string | null };
export type LivroParaEscolher = LivroDaMateria & { emOutra: string | null }; // o nome curto da outra matéria
export function useAnotacoes(materia: Pick<Materia, "id" | "short_name"> | null): {
  carregando: boolean; erro: boolean; anotacoes: Anotacao[]; livros: LivroDaMateria[]; livrosParaEscolher: LivroParaEscolher[];
  anotar(dia: string | null): Promise<{ id: string; nova: boolean } | null>;
  escolherLivro(id: string): Promise<boolean>; tirarLivro(id: string): Promise<boolean>;
};
```

Leituras em paralelo; `starts_at` volta do banco como "19:30:00" e vira "19:30". `entregas` são as tarefas do projeto do semestre
mais as das avaliações que foram movidas. Gravar é otimista, com volta e `toast.error("Não deu para salvar. Tente de novo.")`.

- [ ] **Step 1: Testes que falham:**
  - erro ao ler os semestres → `erro` verdadeiro e `semestres` vazio; `recarregar` limpa o erro; resposta atrasada de um semestre
    trocado é ignorada;
  - `courseId` de outro semestre abre o semestre dela; `courseId` que não existe → `materias` sem ela, `erro` falso;
  - `marcarFaltas` duas vezes seguidas, e com a linha já no banco (outro aparelho), termina com uma falta por aula e sem toast de
    erro (`upsert` com `onConflict: "course_id,day,starts_at", ignoreDuplicates: true`, e relê); falha → a marca volta;
  - `salvarEntrega`, um caso por linha: nova sem nota insere em `tasks` com `project_id`, `deliverable_id` e `due_date`; nova com
    nota chama `college_save_assessment` com `p_task_id` nulo; tarefa que passa a valer nota manda o `p_task_id`; avaliação que
    deixa de valer chama `college_delete_assessment(false)` e grava nome e data na tarefa; editar uma tarefa só muda `title` e
    `due_date`;
  - sem entregável, ou com o insert devolvendo `23503` (projeto apagado em outra aba): chama `college_link_term`, relê e tenta uma
    vez; falhou de novo → `false` e o toast;
  - `lancarNota` marca a tarefa como feita também na tela; `concluirEntrega` grava `feito` ou `a_fazer`;
  - `anotar("2027-04-14")` cria `{ kind: "nota", title: "Contabilidade 14/04/2027", college_course_id, class_day }` sem `content`;
    de novo no mesmo dia devolve o mesmo id com `nova: false`, mesmo renomeada; dois toques juntos criam uma;
  - `anotar` com `23505` tenta "Contabilidade 14/04/2027 (2)"; com `short_name` "C#" o título sai "C 14/04/2027"; `anotar(null)` usa
    a data de hoje no título e `class_day` nulo;
  - `anotacoes` vêm da mais recente para trás por `class_day`, ou `created_at` sem ele; `ligaPara` traz os títulos como estão nas
    páginas e pula os sem destino; `escolherLivro` grava `college_course_id` só naquele livro.
- [ ] **Step 2–4:** `npx vitest run --pool=threads src/test/faculdadeHooks.test.tsx` falha; implementar; passa.
- [ ] **Step 5:** commit `feat(fea): leitura e gravação do semestre e das anotações`.

### Task 5: O espaço no menu e Montar o semestre

**Files:** Create `src/modules/faculdade/pages/Montar.tsx`, `pages/Semestre.tsx` (por enquanto: carregando, erro, sem semestre e o
topo) e, em `components/`: `EditorDeHorario.tsx`, `FormularioDaMateria.tsx`, `GradeDaSemana.tsx`, `DiasSemAula.tsx`; Modify
`navigation.ts`, `src/App.tsx`, `src/test/navigation.test.ts`, `src/test/estrutura.test.ts`; Test
`src/test/faculdadeMontar.test.tsx`.

**Consumes:** `useSemestre().comecar`, `rascunhoDoSemestre`, `turmasDe`, `problemaDoRascunho`, `dividirBloco`.

**Produces:**

```ts
EditorDeHorario: { slots: Bloco[]; onMudar(slots: Bloco[]): void }
DiasSemAula: { dias: DiaSemAula[]; onMudar(dias: DiaSemAula[]): void }
GradeDaSemana: { colunas: { rotulo: string; hoje?: boolean; aulas: Aula[]; notas?: string[] }[] } // as linhas saem dos horários; choque em vermelho
type MateriaDoFormulario = MateriaNova & Partial<Pick<Materia, "professor" | "room" | "links">>;
FormularioDaMateria: { aberta: boolean; inicial?: Materia; starts_on: string;       // com `inicial`, mostra professor, sala e links
  onSalvar(m: MateriaDoFormulario): Promise<boolean>; onFechar(): void }
```

Mapa: espaço `{ id: "fea", label: "FEA USP", icon: GraduationCap }` logo depois de Conhecimento, com `pronto("Semestre", "/fea",
CalendarRange, ["Faculdade", "FEA USP", "Matérias", "Faltas"])` e, em breve na fase 5, Curso (`/fea/curso`, `Route`: "O mapa dos 10
semestres", "O que cada matéria pede e destrava", "As optativas que você quer fazer") e Créditos (`/fea/creditos`, `Medal`;
o `Award` já é do Jiu-jitsu: "Quanto falta para se formar", "Atividades complementares", "Histórico e média ponderada"). Sai "FEA USP" de
Conhecimento. Rotas `/fea` e `/fea/montar` com `lazy`; a de `/fea/materias/:id` entra na Task 7, com a tela.

- [ ] **Step 1: Testes que falham:**
  - mapa: a tabela `MAPA` do teste com o espaço novo entre Conhecimento e Métricas; "faculdade", "usp" e "fea" acham Semestre
    primeiro; `/fea/materias/x` e `/fea/montar` têm o título Semestre; `/conhecimento/faculdade` não acha tela. O teste "faculdade
    separada do Aprendizado" passa a dizer isso;
  - estrutura: Semestre e Montar existem no módulo, com rota e `lazy`;
  - `/fea` sem semestre: "Seu 1º semestre começa em 1º de março de 2027" e o botão "Montar o semestre"; com `erro`: "Tentar de
    novo", **sem** o botão de montar;
  - montar: abre com as 5 matérias e "20 créditos-aula · 10 aulas por semana"; trocar Matemática para a 22 mostra "Computação e
    Matemática caem no mesmo horário." e desliga "Começar o semestre"; voltar liga; tirar uma matéria atualiza os totais;
    "Outra" abre o editor de horário; 19:30 às 23:00 livre mostra "vira 2 aulas"; "Acrescentar matéria" exige nome e nome curto;
  - "Começar o semestre" manda o rascunho uma vez só (dois cliques) e vai para `/fea`; falhou → continua na tela com as escolhas;
  - semestre 2: as matérias sem turma mostram "definir horário", e dá para começar mesmo assim.
- [ ] **Step 2–4:** falha, implementar, passa (`faculdadeMontar`, `navigation`, `estrutura`, `sidebarNav`, `emBreve`,
  `globalSearchTelas`). **Step 5:** commit `feat(fea): espaço FEA USP e montar o semestre`.

### Task 6: A tela Semestre

**Files:** Modify `pages/Semestre.tsx`; Create em `components/`: `HojeNaFaculdade.tsx`, `ProximasEntregas.tsx`,
`TabelaDeMaterias.tsx`, `BarraDeFaltas.tsx`, `JanelaDaEntrega.tsx`, `AvisoDeTarefas.tsx`, `EditarSemestreDialog.tsx`,
`ExcluirSemestreDialog.tsx`; Test `src/test/faculdadeSemestre.test.tsx`.

**Consumes:** `useSemestre`, as contas da Task 2, `GradeDaSemana`, `DiasSemAula`, `FormularioDaMateria`, `useToday`.

**Produces:**

```ts
BarraDeFaltas: { resumo: ResumoDeFaltas }   // segmentos até 12 no limite; acima disso, ou sem limite, barra contínua ou nada
JanelaDaEntrega: { aberta: boolean; materias: Materia[]; avaliacoes: Avaliacao[]; inicial: { courseId?: string; avaliacao?: Avaliacao; tarefa?: Entrega };
  onSalvar(d: DadosDaEntrega, alvo: AlvoDaEntrega): Promise<boolean>; onFechar(): void }
AvisoDeTarefas: { projeto: EstadoDoProjeto; onLigar(): Promise<boolean>; onRetomar(): Promise<boolean> }
```

- [ ] **Step 1: Testes que falham** (hoje falso em 14/04/2027, uma quarta):
  - "Faltei a noite toda" grava duas aulas de Contabilidade, some com os três botões e mostra "Falta registrada: 2 aulas de hoje."
    com Desfazer, que apaga as duas; montar a tela de novo no mesmo dia mantém a linha; "Só a segunda" grava só a das 21:20;
  - terça com Computação e Matemática: "a noite toda" grava uma em cada; dia com três aulas mostra "Faltei a tudo" e três botões;
  - uma entrega com prazo hoje aparece em Hoje e continua em "Próximas";
  - 24/03: "Hoje não tem aula: Semana Santa" e a próxima aula; 17/02: "As aulas começam em 1º de março, faltam 12 dias"; 08/07:
    "As aulas terminaram em 7 de julho";
  - próximas: só abertas e com prazo, por data, atrasada em vermelho, no máximo 6; selo "Prova" só para avaliação do tipo prova;
    marcar conclui; o nome leva a `/tarefas/projetos/<projeto>?tarefa=<id>` (movida sem projeto: `/tarefas?tarefa=<id>`);
  - matérias: Contabilidade com 6 faltas em amarelo e "6 aulas · dá para faltar 1 noite"; trancada no fim; tocar abre a matéria;
  - janela: nome e, sem nota, data obrigatórios; peso "33,33" aceito; soma acima de 100 → "Os pesos passam de 100%: sobram 20%.";
    desligar "Vale nota?" avisa "O peso e a nota desta avaliação se perdem."; avaliação sem tarefa não deixa desligar; não gravou
    → a janela continua com o digitado; dois cliques gravam uma;
  - avisos: apagado, pausado e concluído com os textos e botões do desenho; concluído desliga "Nova prova ou entrega";
  - semana: setas trocam, sábado só com aula no sábado, a entrega aparece no dia dela;
  - excluir semestre: a opção do projeto vem desligada e diz quantas tarefas; mais de um semestre mostra o seletor.
- [ ] **Step 2–4:** falha, implementar, passa. No celular, `TabelaDeMaterias` vira cartões (`useIsMobile` ou classes `md:`).
- [ ] **Step 5:** commit `feat(fea): tela Semestre`.

### Task 7: A página da matéria

**Files:** Modify `src/App.tsx` (a rota `/fea/materias/:id`, com `lazy`) e `src/test/estrutura.test.ts` (a tela); Create
`pages/Materia.tsx` e, em `components/materia/`: `NotasDaMateria.tsx`, `FaltasDaMateria.tsx`,
`MarcarFaltaDialog.tsx`, `AnotacoesDaMateria.tsx`, `EntregasDaMateria.tsx`, `SobreAMateria.tsx`, `ExcluirMateriaDialog.tsx`; Test
`src/test/faculdadeMateria.test.tsx`.

**Consumes:** `useSemestre({ courseId })`, `useAnotacoes`, `JanelaDaEntrega`, `BarraDeFaltas`, `AvisoDeTarefas`,
`FormularioDaMateria` (com `inicial`, para editar).

- [ ] **Step 1: Testes que falham:**
  - matéria que não existe → "Matéria não encontrada" com "Ver o semestre"; erro de leitura → "Tentar de novo";
  - notas: 6,5 na P1 (40%) → "Precisa tirar, na média" 4,0; "e se" 5 e 8 → "6,2" e "passa", sem nenhuma gravação; pesos em 80 →
    "Faltam 20% para cadastrar"; lançar "7,5" grava 7,5 e "11" não grava ("A nota vai de 0 a 10."); acima do limite de faltas →
    "Reprova por falta, mesmo com essa nota.";
  - avaliação cancelada em Tarefas mostra "cancelada" e "Voltar a valer"; excluir pergunta da tarefa;
  - faltas: a lista agrupa por dia ("31/03 · noite toda · 2 aulas"); apagar um dia tira as duas; "Marcar falta em outro dia" num dia
    fora do horário avisa "Não é dia de aula desta matéria." e deixa marcar; mudar o limite grava `absence_limit` e vazio volta
    para a conta;
  - anotações: em dia de aula o botão é "Anotar a aula de hoje" e vai a `/conhecimento/notas/<id>` com `state.focoNoTitulo` só
    quando nova; fora dele, "Nova anotação"; cada linha leva à página; vazio → "Nenhuma anotação ainda.";
  - entregas: abertas primeiro, sem canceladas; "Vale nota" abre a janela com nome, data e a tarefa;
  - sobre: link `javascript:` não é aceito; escolher um livro que está em outra matéria pede confirmação ("Este livro está em
    Microeconomia. Trazer para cá?");
  - trancar tira os botões de falta e de prova nova; excluir diz o que some e o que fica e volta para `/fea`.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(fea): página da matéria`.

### Task 8: A matéria no Conhecimento

**Files:** Create `src/modules/conhecimento/hooks/useMaterias.ts`, `components/campos/CampoMateria.tsx`; Modify `lib/tipos.ts`,
`lib/nomes.ts`, `lib/rede.ts`, `hooks/usePaginas.ts` (`PAGINA_COLUNAS`), `components/CamposDaPagina.tsx`, `FormaDoTipo.tsx`,
`LateralDaPagina.tsx`, `LateralDoGrafo.tsx`, `grafo/Grafo.tsx`, `grafo/simulacao.ts`, `pages/Grafo.tsx`, `Notas.tsx`, `Pagina.tsx`; Test
`src/test/conhecimentoMaterias.test.tsx` e os do Conhecimento que já existem.

**Produces:**

```ts
// tipos.ts: Pagina e CamposDaPagina ganham
college_course_id: string | null; class_day: string | null;
export type MateriaResumo = { id: string; name: string; short_name: string; atual: boolean }; // atual = do semestre que contém hoje
// nomes.ts
export type TipoDeNo = TipoDePagina | "materia";
export const NO_LABEL: Record<TipoDeNo, string>;               // materia: "Matéria"
export function caminhoDoNo(no: { id: string; kind: TipoDeNo }): string; // matéria → /fea/materias/<id>
// rede.ts
export function montarRede(paginas: PaginaResumo[], links: Link[], materias?: MateriaResumo[]): Rede; // No.kind: TipoDeNo
export function useMaterias(): { materias: MateriaResumo[] };  // erro de leitura → lista vazia, sem toast
```

- [ ] **Step 1: Testes que falham:**
  - `montarRede` com matérias: só entra a que tem página; aresta página → matéria; título do ponto = nome curto; sem o terceiro
    argumento o resultado é o de hoje (Aprendizado e Conceitos continuam contando só as ligações entre páginas);
  - `PAGINA_COLUNAS` traz as duas colunas novas;
  - página: sem matérias não há campo "Matéria"; com elas, aparece em nota, conteúdo e livro, não em frase; escolher grava
    `college_course_id`; "Abrir a matéria" leva a `/fea/materias/<id>`; "Aula de" só na nota com matéria; tirar a matéria limpa as
    duas colunas numa gravação só;
  - Conceitos: sem matérias não há o filtro; "Sem matéria" esconde as anotações de aula; a linha mostra o nome curto;
  - Second Brain: o ponto da matéria tem `data-forma="materia"`; o chip "Matérias" só existe se houver ponto, e escondê-lo tira o
    ponto; clicar seleciona, "Abrir" vai para a FEA; "3 páginas" não conta a matéria; a prévia da matéria não busca texto;
  - o grafo pequeno da página mostra a matéria, e tocar nela abre a FEA.
- [ ] **Step 2–4:** falha, implementar, passa (o arquivo novo e `src/test/conhecimento*.test.ts*`, `frasesTela`, `livroPagina`,
  `livrosTela`, `livrosFrasesRegras`, `novoLivro`). Hexágono: `<polygon>` no SVG e `clip-path` na marca; raio base 4,5.
- [ ] **Step 5:** commit `feat(conhecimento): matéria na página, no filtro e no Second Brain`.

### Task 9: Documentos, conferência e entrega

**Files:** Modify `CLAUDE.md`, `docs/roteiro.md`.

- [ ] **Step 1:** `CLAUDE.md`: o módulo `faculdade` nas Pastas, as quatro tabelas na lista e um parágrafo "FEA USP" (semestre =
  projeto, matéria = entregável, prova = tarefa; quem grava avaliação são as funções `college_*`; falta por aula; `due_date` é
  cópia; matéria em `notes`; grade, turmas e calendário em `lib/`). `docs/roteiro.md`: a faculdade sai da entrega 3 do
  Conhecimento e vira o espaço FEA USP, com as duas entregas. Commit `docs(fea): módulo da faculdade`.
- [ ] **Step 2: Conferir as fontes de novo:** grade, horário e calendário nos três endereços do desenho; mudou algo → corrigir
  `lib/` e a tabela do desenho.
- [ ] **Step 3: Conferência inteira,** em partes paralelas: `npx vitest run --pool=threads --shard=1/3` (e 2/3, 3/3), `npx tsc
  --noEmit -p tsconfig.app.json`, `npx eslint` nos arquivos do ramo, `npm run build`. Tudo passa.
- [ ] **Step 4: Olhar as telas** a 1440 e a 390 px com dados inventados, ao lado do mockup: Montar (com e sem choque), Semestre (dia
  de aula, sem aula, antes do começo, projeto apagado), matéria, e no Conhecimento a página, o filtro e o ponto. Nada rola para o
  lado, menos a grade da semana. Parar pelo PID só o servidor que esta tarefa subiu.
- [ ] **Step 5: Revisor novo** no ramo inteiro; corrigir; `git fetch` e juntar a `origin/main` no ramo se ela andou; repetir o Step 3;
  push do ramo.
- [ ] **Step 6: Entregar ao Lucas:** o SQL na área de transferência, com o diagnóstico para rodar antes, e o que conferir. Só depois do
  "rodei" dele e do OK para publicar: merge na `main` e push.
