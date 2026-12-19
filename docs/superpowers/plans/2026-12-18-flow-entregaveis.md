# Entregáveis nos projetos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregáveis opcionais dentro dos projetos (nome, prazo, ordem, progresso), com as tarefas agrupadas por eles na página do projeto, o campo no painel da tarefa e o nome em Tarefas.

**Architecture:** Migration nova (o Lucas aplica no SQL Editor) com a tabela `deliverables` e a coluna `tasks.deliverable_id` numa chave composta com `project_id`. No módulo `src/modules/tarefas/`: tipos, uma regra de agrupamento, o hook `useEntregaveis`, o bloco na lateral do projeto, o agrupamento na lista e o campo no painel. A `GroupedList` base ganha contagem, dica e ação por seção (a parte 2 também usa).

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind 4, Radix/shadcn, Supabase (sem tipos gerados), date-fns 3, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-flow-entregaveis-design.md` (curto) e, para o resto de Tarefas & Projetos, `docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md`.

## Global Constraints

- Textos em pt-BR com acento; datas na tela em DD/MM (DD/MM/AAAA fora do ano de hoje); `YYYY-MM-DD` no código. Nunca `new Date("YYYY-MM-DD")`.
- Cores só pelas regras do CLAUDE.md: o ✓ de entregável a 100% em `text-success`; prazo vencido `text-destructive`, prazo hoje `text-warning` (as mesmas regras de `textoDoPrazo` em `src/modules/tarefas/lib/datas.ts`); barra de progresso `bg-data`; apagar `bg-destructive-strong`. `src/test/noHardcodedColors.test.ts` continua passando.
- Componentes base (`PageHeader`, `EmptyState`, `SegmentedControl`, `GroupedList`, `DetailPanel`); o compartilhado não importa módulo.
- Nada de `family_id`; inserts sem `user_id`, com `requireUser(user?.id)` antes; erro ao salvar: `toast.error("Não deu para salvar. Tente de novo.")` e volta o anterior.
- Cada tarefa termina com `npm test` passando, `npx eslint` limpo nos arquivos tocados e um commit `feat(tarefas): …` em pt-BR terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Não aplicar a migration nem publicar.

## Review Focus

1. **Trocar o projeto de uma tarefa que está num entregável**: o patch leva `deliverable_id: null` junto com o `project_id` novo (senão o banco recusa pela chave composta). Teste no painel (Tarefa 3).
2. **Apagar um entregável com tarefas**: a confirmação diz quantas ficam sem entregável; depois, as tarefas aparecem em "Sem entregável" (a tela relê as tarefas). Teste na lateral e na tela do projeto (Tarefa 3).
3. **Projeto com entregáveis, tarefa sem entregável e entregável sem tarefa aberta**: "Sem entregável" só aparece se tem tarefa aberta; o entregável sem aberta some da lista e continua na lateral. Teste em `agruparPorEntregavel` (Tarefa 2).
4. **Entregável de 100%**: o ✓ verde aparece na lateral e não há grupo vazio na lista. Teste em `agruparPorEntregavel` e na lateral (Tarefas 2 e 3).
5. **Projeto concluído**: a lateral não deixa criar nem editar entregável, e os [+] dos grupos somem. Teste na tela do projeto (Tarefa 3).

---

### Task 1: Migration dos entregáveis

**Files:**
- Create: `supabase/migrations/20261218100000_entregaveis.sql`
- Test: `src/test/migrationEntregaveis.test.ts`

**Interfaces:**
- Produces: tabela `deliverables` (`id`, `user_id`, `project_id`, `name`, `due_date`, `position`, `created_at`, `updated_at`, único `(id, project_id)`); coluna `tasks.deliverable_id uuid` (opcional).

- [ ] **Step 1: Write the failing test** no molde de `src/test/migrationTarefas.test.ts`: transação só (`begin;`, `commit;`, `notify pgrst, 'reload schema';`); `create table public.deliverables`; RLS com as quatro políticas `to authenticated` e `user_id = auth.uid()`, e as de insert e update com `exists (select 1 from public.projects`; `references public.projects (id) on delete cascade`; `unique (id, project_id)`; `foreign key (deliverable_id, project_id) references public.deliverables (id, project_id) on delete set null (deliverable_id)`; `deliverable_id is null or project_id is not null`; nada de `security definer` nem `family_id`.
- [ ] **Step 2: Run** `npx vitest run src/test/migrationEntregaveis.test.ts` — Expected: FAIL.
- [ ] **Step 3: Write the migration.** Cabeçalho como o de Tarefas, com o diagnóstico: `select to_regclass('public.deliverables');` nulo e `select current_setting('server_version_num')::int >= 150000;` verdadeiro (o `set null (coluna)` exige Postgres 15). Padrões de tabela iguais aos de `projects` (`user_id default auth.uid()`, `updated_at` com `set_updated_at_timestamp`, políticas `deliverables_<ação>_own`). `name` com o check de 1 a 120 e `name = btrim(name)`; `position int not null default 0`; índice `(project_id)`; índice em `tasks (deliverable_id) where deliverable_id is not null`.
- [ ] **Step 4: Run** o teste — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): tabela de entregáveis`.

---

### Task 2: Tipos, agrupamento, lista agrupada e o hook

**Files:**
- Modify: `src/modules/tarefas/lib/tipos.ts`, `src/modules/tarefas/lib/projetos.ts`, `src/components/base/GroupedList.tsx`, `src/modules/tarefas/hooks/useTarefas.ts`
- Create: `src/modules/tarefas/hooks/useEntregaveis.ts`
- Test: `src/test/entregaveis.test.tsx` (e casos novos em `src/test/componentesBaseTarefas.test.tsx`)

**Interfaces:**
- Produces:
  - `type Deliverable = { id: string; project_id: string; name: string; due_date: string | null; position: number; created_at: string }`; `Task` ganha `deliverable_id: string | null` (os fabricantes de tarefa dos testes ganham o campo).
  - `agruparPorEntregavel(tarefas: Task[], entregaveis: Deliverable[]): { id: string; entregavel: Deliverable | null; abertas: Task[]; progresso: { feitas: number; total: number; pct: number } }[]` em `projetos.ts` — um grupo por entregável na ordem de `position` (depois nome), só os que têm aberta, abertas por `compararTarefas`, `progresso` com todas as tarefas dele; por último `id: "sem"`, `entregavel: null`, com as abertas sem entregável, se houver.
  - `GroupedSection<T>` ganha `count?: string` (no lugar do número de itens), `hint?: ReactNode` (depois da contagem, apagado) e `action?: ReactNode` (no fim da linha do título). Sem eles, nada muda.
  - `NovaTarefa` ganha `deliverable_id?: string | null`.
  - `useEntregaveis(opcoes?: { projectId?: string }): { entregaveis: Deliverable[]; loading: boolean; criar(projectId: string, name: string): Promise<Deliverable | null>; atualizar(id: string, patch: Partial<Pick<Deliverable, "name" | "due_date">>): Promise<boolean>; mover(id: string, direcao: "cima" | "baixo"): Promise<void>; apagar(id: string): Promise<void>; recarregar(): Promise<void> }` — sem `projectId`, todos os do usuário (para o nome em Tarefas); com, os do projeto; criar põe no fim; `mover` troca a `position` com o vizinho; atualização na hora com volta atrás (como `useAreas`).
- [ ] **Step 1: Write the failing tests**: `agruparPorEntregavel` com dois entregáveis (um com 2 abertas e 1 feita, outro só com feitas), uma aberta sem entregável → grupos `[Macro, sem]`, `progresso` de Macro `{ feitas: 1, total: 3 }`; o de só feitas não vira grupo; sem tarefa sem entregável não há `"sem"`. `GroupedList` com `count: "2/5"` mostra `"2/5"` no lugar do número e mostra o `action`. `useEntregaveis`: `criar` manda `project_id`, `name` e `position` (sem `user_id`); `mover("e2", "cima")` grava as duas posições; falha volta e avisa.
- [ ] **Step 2: Run** `npx vitest run src/test/entregaveis.test.tsx src/test/componentesBaseTarefas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): entregáveis nas regras, na lista agrupada e no hook`.

---

### Task 3: Entregáveis nas telas

**Files:**
- Create: `src/modules/tarefas/components/EntregaveisDoProjeto.tsx`, `src/modules/tarefas/components/EntregavelDialog.tsx`
- Modify: `src/modules/tarefas/components/LateralDoProjeto.tsx`, `ListaDeTarefas.tsx`, `VistaDasTarefas.tsx`, `TarefaCartao.tsx` (se precisar), `PainelTarefa.tsx`, `PainelDaTarefaAberta.tsx`, `src/modules/tarefas/pages/Projeto.tsx`, `src/modules/tarefas/pages/Tarefas.tsx`
- Test: `src/test/entregaveisTelas.test.tsx` (e ajustes em `tarefasTelas.test.tsx` e `painelTarefa.test.tsx` onde os mocks precisarem de `useEntregaveis`)

**Interfaces:**
- Consumes: Tarefa 2.
- Produces:
  - `EntregaveisDoProjeto({ entregaveis, tarefas, hoje, somenteLeitura, onCriar(name), onAtualizar(id, patch), onMover(id, direcao), onApagar(id) })` — bloco `"Entregáveis"` da lateral, abaixo do Progresso: cada linha com o nome (botão que abre o `EntregavelDialog`), `"2/5"`, o prazo (`textoDoPrazo` com a cor dele) e o ✓ `text-success` com `aria-label="Concluído"` a 100%; botões subir/descer (`aria-label="Subir <nome>"`/`"Descer <nome>"`); `"Novo entregável"`. Sem entregável: só o botão (e um texto curto `"Separe o projeto em partes."`). `somenteLeitura` esconde criar, editar e ordenar.
  - `EntregavelDialog({ aberto, entregavel?, tarefasDele, onSalvar({ name, due_date }), onApagar?, onFechar })` — nome (obrigatório) e prazo (`CampoData`); Apagar abre `AlertDialog` com `"Apagar o entregável? As N tarefas dele ficam sem entregável."` (`"Apagar o entregável?"` quando não tem tarefa).
  - `ListaDeTarefas` e `VistaDasTarefas` ganham `entregaveis?: Deliverable[]` e `onNovaNoEntregavel?: (id: string | null) => void`: com pelo menos um entregável, a Lista usa `agruparPorEntregavel` (título = nome ou `"Sem entregável"`, `count` `"feitas/total"`, `hint` com o prazo, `action` = botão `[+]` com `aria-label="Nova tarefa em <nome>"` quando há `onNovaNoEntregavel`) e mantém "Feitas recentes" no fim; sem entregável, a lista por data de hoje.
  - **Projeto**: `useEntregaveis({ projectId: id })`; a lateral recebe o bloco; o [+] de um grupo mostra o `NovaTarefaInput` com placeholder `"Nova tarefa em <nome>"` e cria com `deliverable_id`; `contextoDe` devolve o nome do entregável (Lista e Quadro); apagar um entregável relê as tarefas; projeto concluído = `somenteLeitura` e sem [+].
  - **Painel**: `PainelTarefa` e `PainelDaTarefaAberta` recebem `entregaveis: Deliverable[]`; abaixo de Projeto, `"Entregável"` (`Select` com `"Nenhum"` e os do projeto da tarefa), só quando o projeto tem entregáveis; trocar o Projeto manda `{ project_id, deliverable_id: null }`.
  - **Tarefas**: `useEntregaveis()`; `contextoDe` de uma tarefa com entregável = `"<Projeto> · <Entregável>"`; o painel recebe os entregáveis.
- [ ] **Step 1: Write the failing tests**: a lateral mostra `"Trabalho de Macro"`, `"1/3"` e o ✓ num de 100%; "Novo entregável" + nome + Salvar chama `onCriar("Prova de Cálculo")`; Apagar com 2 tarefas mostra `"Apagar o entregável? As 2 tarefas dele ficam sem entregável."`; na tela do projeto com entregáveis, os títulos dos grupos são `["Trabalho de Macro · 1/3", "Sem entregável · 0/1"]` (ou o formato que a `GroupedList` der com `count`), o [+] de Macro e Enter criam com `deliverable_id: "e1"`; projeto concluído não tem `"Novo entregável"` nem [+]; no painel, trocar o Projeto chama `onChange({ project_id: "p2", deliverable_id: null })` e o campo Entregável não aparece num projeto sem entregáveis; em Tarefas, a linha mostra `"Organizar a faculdade · Trabalho de Macro"`.
- [ ] **Step 2: Run** `npx vitest run src/test/entregaveisTelas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npx eslint` nos arquivos tocados e `npm run build` — Expected: tudo passa.
- [ ] **Step 5: Commit** `feat(tarefas): entregáveis na página do projeto, no painel e em Tarefas`.

---

### Task 4: CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1:** Em "Tabelas no Supabase", `deliverables` (entregáveis de um projeto) e `tasks.deliverable_id` (chave composta com `project_id`); em "Pastas", na linha de `src/modules/tarefas/`, que um projeto pode ter entregáveis (opcionais) que agrupam as tarefas dele.
- [ ] **Step 2: Run** `npm test` — Expected: PASS.
- [ ] **Step 3: Commit** `docs(tarefas): entregáveis no CLAUDE.md`.
