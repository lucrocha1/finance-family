# Tarefas & Projetos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tarefas, Projetos e Áreas no Flow: tabelas só do usuário, a lista agrupada por data, o quadro, o painel lateral da tarefa, a tarefa que se repete (no banco) e as telas de projetos.

**Architecture:** Migration nova (o Lucas aplica no SQL Editor). Módulo `src/modules/tarefas/` com `lib/` (regras puras, testadas), `hooks/` (Supabase direto, com atualização na hora e volta atrás se falhar), `components/` e `pages/`. Três peças base sem nada de tarefa em `src/components/base/` (lista agrupada, quadro, painel lateral), que os Hábitos vão reaproveitar.

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind 4, Radix/shadcn, Supabase (`@supabase/supabase-js`, sem tipos gerados), date-fns 3, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md` (leia antes de cada tarefa; o plano decide nomes e assinaturas, o desenho decide o comportamento).

## Global Constraints

- Textos da tela em pt-BR com acento. Datas na tela em DD/MM/AAAA (DD/MM quando é o ano de hoje); no código e no banco, `YYYY-MM-DD`.
- "Hoje" é o dia local do aparelho (`useToday` em `src/hooks/useToday.ts`), passado às funções puras como texto `YYYY-MM-DD`. Nunca `new Date("YYYY-MM-DD")` (vira UTC): use `parseISO` do date-fns ou partes da string.
- Cores só pelas regras do CLAUDE.md: `text-destructive` = prazo vencido; `text-warning` = prazo hoje e o "!" da prioridade Alta; `bg-data` = barra de progresso; o resto `foreground`/`muted-foreground`/`faint` e superfícies `white/4`, `white/10`. Nenhuma cor por área. `src/test/noHardcodedColors.test.ts` tem que continuar passando.
- Componentes base do Flow: `PageHeader` (sem `h1` na tela), `EmptyState`, `SegmentedControl` (nunca escrever o trilho à mão), `PageSkeleton`.
- O módulo `tarefas` não importa `@/modules/financas` nem `@/modules/metas`; `src/components`, `src/lib`, `src/hooks` não importam `@/modules/` (`src/test/estrutura.test.ts`).
- Nada de `family_id` (`src/test/noFamily.test.ts`). Inserts não mandam `user_id` (o banco usa `auth.uid()`), mas antes de salvar chame `requireUser(user?.id)` (`src/lib/authGuard.ts`), com `user` de `useAuth()` (`src/contexts/AuthContext.tsx`).
- Erro ao salvar: `toast.error("Não deu para salvar. Tente de novo.")` (`toast` de `@/components/ui/sonner`) e o valor volta ao anterior.
- Cada tarefa termina com `npm test` e `npm run lint` passando e um commit. Mensagens de commit em pt-BR, no molde `feat(tarefas): …`, terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Não aplicar a migration nem publicar: o Lucas aplica no SQL Editor e confere antes.

## Review Focus

1. **Virada do dia e fuso**: às 23:59 a tarefa de hoje está em Hoje; à 00:00 ela passa sozinha (o `useToday` muda) e nada é calculado em UTC. Teste em `datas.test` (Tarefa 3): `isoDoDia(new Date(2026, 11, 17, 23, 59))` é `"2026-12-17"`.
2. **Marcar e desmarcar uma tarefa repetida depressa**: nunca duas "próximas". O banco segura (índice único + gatilho); a tela recarrega as tarefas depois de mudar a situação de uma tarefa com repetição. Teste em `useTarefas.test` (Tarefa 6).
3. **Salvar que falha** (sem rede, RLS): o valor volta e aparece o aviso. Teste em `useTarefas.test` (Tarefa 6).
4. **Título vazio ou só espaços**: não cria tarefa, não salva título vazio no painel (volta o anterior). Testes em `NovaTarefaInput` (Tarefa 7) e `PainelTarefa` (Tarefa 8).
5. **Apagar uma área em uso**: a confirmação diz quantas tarefas e projetos ficam sem área; projeto sem área mostra "Sem área" no cartão e o formulário pede uma. Testes em `FileiraDeAreas` (Tarefa 7) e `CartaoProjeto` (Tarefa 9).

---

### Task 1: Migration de áreas, projetos, tarefas e checklist

**Files:**
- Create: `supabase/migrations/20261217150000_tarefas_projetos.sql`
- Test: `src/test/migrationTarefas.test.ts`

**Interfaces:**
- Produces: tabelas `areas`, `projects`, `tasks`, `task_checklist_items` (colunas do desenho, seção "O banco"); RPC `conclude_project(p_project_id uuid) returns integer` (número de tarefas canceladas).

- [ ] **Step 1: Write the failing test** `src/test/migrationTarefas.test.ts` (`// @vitest-environment node`, lê o arquivo como texto, sem comentários `--`, no molde de `src/test/migrationGoalsColunas.test.ts`):
  - `it("roda numa transação só")`: começa com `begin;`, termina com `commit;`, contém `notify pgrst, 'reload schema';`.
  - `it("cria as quatro tabelas sem if not exists")`: casa `create table public.areas`, `public.projects`, `public.tasks`, `public.task_checklist_items`; não contém `if not exists` em nenhum `create table`.
  - `it("RLS por usuário nas quatro tabelas")`: 4 × `enable row level security`; para cada tabela, políticas de `select`, `insert`, `update`, `delete` `to authenticated` com `user_id = auth.uid()`; a de insert/update do checklist contém `exists (select 1 from public.tasks`.
  - `it("checagens do desenho")`: contém `'a_fazer','fazendo','feito','cancelado'`, `'baixa','media','alta'`, `'planejado','em_andamento','pausado','concluido'`, `'dia','semana','mes','ano'`, `(repeat_every is null) = (repeat_unit is null)`, `jsonb_typeof(links) = 'array'`.
  - `it("uma próxima só por tarefa")`: `create unique index` … `(repeated_from_id)` `where repeated_from_id is not null`.
  - `it("a repetição roda no banco, no fuso de São Paulo")`: `after update of status on public.tasks`, `'America/Sao_Paulo'`, `delete from public.tasks where repeated_from_id = new.id and status = 'a_fazer'`.
  - `it("concluir projeto cancela as abertas")`: `create function public.conclude_project(p_project_id uuid)`, `grant execute on function public.conclude_project(uuid) to authenticated`.
  - `it("sem família")`: não contém `family_id`.

- [ ] **Step 2: Run** `npx vitest run src/test/migrationTarefas.test.ts` — Expected: FAIL (arquivo não existe).

- [ ] **Step 3: Write the migration.** Cabeçalho em comentário: o que é, o link do desenho, "Aplicar ANTES de publicar o app novo" e o diagnóstico `select to_regclass('public.tasks');` (tem que dar nulo). Tabelas como no desenho, todas com `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users (id) on delete cascade`, `created_at`/`updated_at timestamptz not null default now()` e o gatilho `before update … execute function public.set_updated_at_timestamp()`. Índices: `areas (user_id, lower(name))` único; `projects (user_id)`; `tasks (user_id, status)`; `tasks (project_id) where project_id is not null`; `task_checklist_items (task_id)`. Políticas nomeadas `<tabela>_<ação>_own`. As funções abaixo são o algoritmo; copie:

```sql
create function public.tasks_set_completed_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status in ('feito', 'cancelado') then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_set_completed_at before insert or update on public.tasks
  for each row execute function public.tasks_set_completed_at();

create function public.projects_set_completed_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'concluido' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger projects_set_completed_at before insert or update on public.projects
  for each row execute function public.projects_set_completed_at();

-- A tarefa que se repete: ao ir para feito nasce a próxima (contando do dia em que foi feita);
-- ao sair de feito, a próxima ainda não começada some. Roda com os direitos de quem chama (RLS vale).
create function public.tasks_repeat_on_status() returns trigger
language plpgsql set search_path = public as $$
declare
  base date;
  step interval;
  next_do date;
  next_due date;
  next_id uuid;
begin
  if new.repeat_every is null then
    return null;
  end if;

  if new.status = 'feito' and old.status <> 'feito' then
    if exists (select 1 from public.tasks where repeated_from_id = new.id) then
      return null;
    end if;
    base := (coalesce(new.completed_at, now()) at time zone 'America/Sao_Paulo')::date;
    step := case new.repeat_unit
      when 'dia' then make_interval(days => new.repeat_every)
      when 'semana' then make_interval(weeks => new.repeat_every)
      when 'mes' then make_interval(months => new.repeat_every)
      else make_interval(years => new.repeat_every)
    end;
    if new.do_date is not null then
      next_do := (base + step)::date;
      if new.due_date is not null then
        next_due := next_do + (new.due_date - new.do_date);
      end if;
    elsif new.due_date is not null then
      next_due := (base + step)::date;
    else
      next_do := (base + step)::date;
    end if;

    insert into public.tasks (user_id, title, description, priority, do_date, due_date, area_id,
                              project_id, repeat_every, repeat_unit, repeated_from_id)
    values (new.user_id, new.title, new.description, new.priority, next_do, next_due, new.area_id,
            new.project_id, new.repeat_every, new.repeat_unit, new.id)
    returning id into next_id;

    insert into public.task_checklist_items (user_id, task_id, content, done, position)
    select user_id, next_id, content, false, position
      from public.task_checklist_items where task_id = new.id;
  elsif old.status = 'feito' and new.status <> 'feito' then
    delete from public.tasks where repeated_from_id = new.id and status = 'a_fazer';
  end if;
  return null;
end $$;
create trigger tasks_repeat_on_status after update of status on public.tasks
  for each row execute function public.tasks_repeat_on_status();

-- Concluir um projeto cancela as tarefas abertas dele (cancelar não gera a próxima).
create function public.conclude_project(p_project_id uuid) returns integer
language plpgsql set search_path = public as $$
declare
  cancelled integer;
begin
  update public.tasks set status = 'cancelado'
   where project_id = p_project_id and status in ('a_fazer', 'fazendo');
  get diagnostics cancelled = row_count;
  update public.projects set status = 'concluido' where id = p_project_id;
  if not found then
    raise exception 'projeto não encontrado';
  end if;
  return cancelled;
end $$;
grant execute on function public.conclude_project(uuid) to authenticated;
```

- [ ] **Step 4: Run** `npx vitest run src/test/migrationTarefas.test.ts` — Expected: PASS. Depois `npm test` inteiro.
- [ ] **Step 5: Commit** `feat(tarefas): tabelas de áreas, projetos, tarefas e checklist`.

---

### Task 2: O mapa do menu

**Files:**
- Modify: `src/components/layout/navigation.ts` (espaço `tarefas`, espaço `habitos`, import de `LayoutGrid`)
- Modify: `src/test/navigation.test.ts` (o `MAPA`)

**Interfaces:**
- Produces: espaço "Tarefas & Projetos" com Tarefas `/tarefas`, Hábitos `/habitos`, Projetos `/tarefas/projetos` (os três `em-breve`, fase 1, por enquanto); espaço `{ id: "metricas", label: "Métricas", icon: Activity }` com uma tela Métricas `/metricas`, `em-breve`, fase 1, `keywords: ["Hábitos & Métricas"]`. A Tarefa 10 muda Tarefas e Projetos para `pronto`.

- [ ] **Step 1: Update the test** `src/test/navigation.test.ts`: no `MAPA`, "Tarefas & Projetos" fica `{ fase: 1, telas: [["Tarefas", "/tarefas"], ["Hábitos", "/habitos"], ["Projetos", "/tarefas/projetos"]] }`; "Hábitos & Métricas" sai e entra `Métricas: { fase: 1, telas: [["Métricas", "/metricas"]] }`, na mesma posição. Acrescente `it("Áreas saiu do mapa e Hábitos foi para Tarefas & Projetos")`: `findNavItem("/tarefas/areas")?.item.path` é `"/tarefas"` (cai na tela-mãe), e `searchNavItems("habitos")[0].space?.label` é `"Tarefas & Projetos"`; `searchNavItems("hábitos & métricas")[0].item.label` é `"Métricas"`.
- [ ] **Step 2: Run** `npx vitest run src/test/navigation.test.ts` — Expected: FAIL.
- [ ] **Step 3: Change the map.** Textos de "O que vai ter aqui": Hábitos — `"Hábitos por dia da semana e por manhã, tarde e noite, em lista e quadro"`, `"Meditar com cronômetro: o tempo vai para Métricas e o hábito fica feito"`; Métricas — `"Horas de trabalho e de estudo pelo cronômetro e minutos de meditação"`, `"Histórico e gráficos"`. Tire o import não usado (`LayoutGrid`).
- [ ] **Step 4: Run** `npm test` — Expected: PASS (inclusive `sidebarNav`, `emBreve`, `globalSearchTelas`; ajuste nesses só o que dependia do mapa antigo).
- [ ] **Step 5: Commit** `feat(tarefas): Hábitos em Tarefas & Projetos, Métricas sozinha e Áreas fora do menu`.

---

### Task 3: Regras de datas, grupos e ordem

**Files:**
- Create: `src/modules/tarefas/lib/tipos.ts`, `src/modules/tarefas/lib/datas.ts`, `src/modules/tarefas/lib/ordem.ts`
- Test: `src/test/tarefasDatas.test.ts`

**Interfaces:**
- Produces (`tipos.ts`):
  - `TaskStatus = "a_fazer" | "fazendo" | "feito" | "cancelado"`, `Priority = "baixa" | "media" | "alta"`, `ProjectStatus = "planejado" | "em_andamento" | "pausado" | "concluido"`, `RepeatUnit = "dia" | "semana" | "mes" | "ano"`.
  - `Area = { id: string; name: string; position: number }`.
  - `ProjectLink = { label: string; url: string }`.
  - `Project = { id: string; name: string; description: string | null; area_id: string | null; status: ProjectStatus; due_date: string | null; completed_at: string | null; links: ProjectLink[]; created_at: string }`.
  - `Task = { id: string; title: string; description: string | null; status: TaskStatus; priority: Priority; do_date: string | null; due_date: string | null; area_id: string | null; project_id: string | null; repeat_every: number | null; repeat_unit: RepeatUnit | null; repeated_from_id: string | null; completed_at: string | null; created_at: string }`.
  - `ChecklistItem = { id: string; task_id: string; content: string; done: boolean; position: number }`.
  - Rótulos: `STATUS_LABEL: Record<TaskStatus, string>` (A fazer, Fazendo, Feito, Cancelado), `PRIORITY_LABEL` (Baixa, Média, Alta), `PROJECT_STATUS_LABEL` (Planejado, Em andamento, Pausado, Concluído).
- Produces (`datas.ts`):
  - `isoDoDia(d: Date): string` (data local).
  - `type GrupoData = "atrasadas" | "hoje" | "amanha" | "proximos7" | "depois" | "semData"` e `GRUPOS_DATA: { id: GrupoData; titulo: string }[]` na ordem Atrasadas, Hoje, Amanhã, Próximos 7 dias, Depois, Sem data.
  - `dataDeReferencia(t: Pick<Task, "do_date" | "due_date">): string | null` = `do_date ?? due_date`.
  - `grupoDaTarefa(t: Pick<Task, "do_date" | "due_date">, hoje: string): GrupoData` — nesta ordem: prazo antes de hoje → `atrasadas`; prazo hoje → `hoje`; sem referência → `semData`; referência até hoje → `hoje`; 1 dia → `amanha`; 2 a 7 → `proximos7`; mais → `depois`.
  - `desde(t: Pick<Task, "do_date">, hoje: string): string | null` → `"desde 15/12"` quando o quando fazer ficou para trás.
  - `formatarData(iso: string, hoje: string): string` → `DD/MM` no ano de hoje, senão `DD/MM/AAAA`.
  - `textoDoPrazo(due: string, hoje: string): { texto: string; tom: "atrasado" | "hoje" | "normal" }` — `"prazo venceu ontem"`, `"prazo venceu há N dias"` (atrasado); `"prazo hoje"` (hoje); `"prazo amanhã"`, `"prazo DD/MM"` (normal).
  - `textoDoPrazoProjeto(due: string, hoje: string): { texto: string; tom: "atrasado" | "hoje" | "normal" }` — `"atrasado 1 dia"`, `"atrasado N dias"`, `"vence hoje"`, `"falta 1 dia"`, `"faltam N dias"`.
  - `atalhosDeData(hoje: string): { label: string; valor: string | null }[]` — Hoje, Amanhã, Próxima semana (a próxima segunda-feira; se hoje é segunda, a de daqui a 7 dias), Sem data (`null`).
- Produces (`ordem.ts`): `compararTarefas(a: Task, b: Task): number` — Fazendo primeiro; depois Alta, Média, Baixa; depois `dataDeReferencia` crescente (sem data por último); depois `created_at` crescente. `compararFechadas(a, b)` — `completed_at` decrescente.

- [ ] **Step 1: Write the failing tests** em `src/test/tarefasDatas.test.ts`, com `hoje = "2026-12-17"` (quarta):
  - `isoDoDia(new Date(2026, 11, 17, 23, 59))` → `"2026-12-17"`; `isoDoDia(new Date(2026, 11, 18, 0, 0))` → `"2026-12-18"`.
  - `grupoDaTarefa`: `{ due_date: "2026-12-16" }` → `atrasadas`; `{ do_date: "2026-12-18", due_date: "2026-12-17" }` → `hoje`; `{ do_date: "2026-12-15" }` → `hoje`; `{ do_date: "2026-12-17", due_date: "2026-12-20" }` → `hoje`; `{ do_date: "2026-12-18" }` → `amanha`; `{ due_date: "2026-12-24" }` (7 dias) → `proximos7`; `{ due_date: "2026-12-25" }` (8 dias) → `depois`; `{}` → `semData`.
  - `desde({ do_date: "2026-12-15" }, hoje)` → `"desde 15/12"`; `desde({ do_date: "2026-12-17" }, hoje)` → `null`.
  - `formatarData("2027-02-15", hoje)` → `"15/02/2027"`; `formatarData("2026-12-20", hoje)` → `"20/12"`.
  - `textoDoPrazo("2026-12-15", hoje)` → `{ texto: "prazo venceu há 2 dias", tom: "atrasado" }`; `"2026-12-16"` → `"prazo venceu ontem"`; `"2026-12-17"` → `{ texto: "prazo hoje", tom: "hoje" }`; `"2026-12-18"` → `"prazo amanhã"`; `"2026-12-20"` → `{ texto: "prazo 20/12", tom: "normal" }`.
  - `textoDoPrazoProjeto("2027-02-15", hoje).texto` → `"faltam 60 dias"`; `"2026-12-16"` → `{ texto: "atrasado 1 dia", tom: "atrasado" }`.
  - `atalhosDeData(hoje).map(a => a.valor)` → `["2026-12-17", "2026-12-18", "2026-12-21", null]`; com hoje `"2026-12-21"` (segunda) a próxima semana é `"2026-12-28"`.
  - `compararTarefas`: uma lista embaralhada sai Fazendo, Alta sem data, Média com do_date 18/12, Média com do_date 20/12, Média sem data (criada antes), Média sem data (criada depois).
- [ ] **Step 2: Run** `npx vitest run src/test/tarefasDatas.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** os três arquivos (date-fns `parseISO`, `differenceInCalendarDays`, `addDays`, `nextMonday`).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): regras de datas e ordem das tarefas`.

---

### Task 4: Filtros, progresso, projetos e repetição

**Files:**
- Create: `src/modules/tarefas/lib/filtros.ts`, `src/modules/tarefas/lib/projetos.ts`, `src/modules/tarefas/lib/repeticao.ts`
- Test: `src/test/tarefasRegras.test.ts`

**Interfaces:**
- Consumes: tipos e `dataDeReferencia`, `grupoDaTarefa`, `compararTarefas`, `compararFechadas` (Tarefa 3).
- Produces (`filtros.ts`):
  - `type FiltroTarefas = { areaId: string | null; projeto: "todos" | "sem" | string; busca: string }`, `FILTRO_PADRAO`.
  - `areaDaTarefa(t: Pick<Task, "area_id" | "project_id">, projetos: Map<string, Project>): string | null` — com projeto, a área do projeto; sem, a da tarefa.
  - `projetoEscondeTarefas(p: Pick<Project, "status">): boolean` — `pausado` ou `concluido`.
  - `filtrarTarefas(tarefas: Task[], projetos: Map<string, Project>, filtro: FiltroTarefas): Task[]` — tira as de projeto pausado/concluído; aplica área (via `areaDaTarefa`), projeto (`"sem"` = sem projeto) e busca no título sem acento e sem maiúscula.
  - `agruparAbertas(tarefas: Task[], hoje: string): { id: GrupoData; titulo: string; tarefas: Task[] }[]` — só `a_fazer`/`fazendo`, na ordem de `GRUPOS_DATA`, cada grupo ordenado por `compararTarefas`, sem grupos vazios.
  - `fechadasRecentes(tarefas: Task[], hoje: string, dias = 14): Task[]` — `feito`/`cancelado` com `completed_at` nos últimos `dias`, por `compararFechadas`.
- Produces (`projetos.ts`):
  - `progresso(tarefas: Pick<Task, "status">[]): { feitas: number; total: number; pct: number }` — total sem as canceladas; `pct` inteiro 0–100 (0 quando total 0).
  - `proximaTarefa(tarefas: Task[]): Task | null` — a aberta de `dataDeReferencia` mais perto (sem data por último), desempate por `compararTarefas`.
  - `ordenarProjetos(projetos: Project[], aba: "ativos" | "concluidos"): Project[]` — ativos: Em andamento, Planejado, Pausado, cada um por prazo crescente (sem prazo por último); concluídos: `completed_at` decrescente.
- Produces (`repeticao.ts`):
  - `fraseDaRepeticao(every: number, unit: RepeatUnit): string` — `1` → `"todo dia"`, `"toda semana"`, `"todo mês"`, `"todo ano"`; `N` → `"a cada N dias"`, `"semanas"`, `"meses"`, `"anos"`.
  - `explicacaoDaRepeticao(every: number, unit: RepeatUnit): string` → `"A próxima nasce 5 semanas depois de você marcar esta como feita."` (`1 semana`, `1 mês`, `2 meses`…).

- [ ] **Step 1: Write the failing tests** `src/test/tarefasRegras.test.ts`:
  - `filtrarTarefas`: tarefa de projeto pausado e de projeto concluído somem; filtro de área "Faculdade" acha a tarefa solta da área e a tarefa sem área de um projeto da área; `projeto: "sem"` só as sem projeto; busca `"macro"` acha "Ler o capítulo 4 de Macro" e busca `"capitulo"` também (sem acento).
  - `agruparAbertas` com hoje `"2026-12-17"`: feitas não entram; grupos vazios não aparecem; a ordem dos grupos segue `GRUPOS_DATA`.
  - `fechadasRecentes`: feita há 3 dias entra, há 15 dias não; a mais recente primeiro.
  - `progresso([feito, feito, a_fazer, cancelado])` → `{ feitas: 2, total: 3, pct: 67 }`; `progresso([])` → `{ feitas: 0, total: 0, pct: 0 }`.
  - `proximaTarefa`: entre uma sem data e uma com do_date 21/12, a de 21/12; feitas são ignoradas; nenhuma aberta → `null`.
  - `ordenarProjetos(…, "ativos")`: Em andamento com prazo 15/02 antes de Em andamento sem prazo, que vem antes de Planejado; concluídos fora.
  - `fraseDaRepeticao(5, "semana")` → `"a cada 5 semanas"`; `fraseDaRepeticao(1, "mes")` → `"todo mês"`; `explicacaoDaRepeticao(2, "mes")` → `"A próxima nasce 2 meses depois de você marcar esta como feita."`.
- [ ] **Step 2: Run** `npx vitest run src/test/tarefasRegras.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** os três arquivos (busca sem acento: `normalize("NFD").replace(/\p{M}/gu, "")`, como em `navigation.ts`).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): filtros, progresso e frases da repetição`.

---

### Task 5: Peças base — lista agrupada, quadro e painel lateral

**Files:**
- Create: `src/components/ui/sheet.tsx` (`npx shadcn@latest add sheet`; se não der, escreva no molde de `src/components/ui/dialog.tsx`, sobre `@radix-ui/react-dialog`, que já está instalado)
- Create: `src/components/base/GroupedList.tsx`, `src/components/base/KanbanBoard.tsx`, `src/components/base/DetailPanel.tsx`
- Test: `src/test/componentesBaseTarefas.test.tsx`
- Modify: `CLAUDE.md` (lista dos componentes base: as três peças novas, uma linha cada)

**Interfaces:**
- Produces:
  - `GroupedList<T>(props: { sections: GroupedSection<T>[]; getKey: (item: T) => string; renderItem: (item: T) => ReactNode; className?: string })` com `GroupedSection<T> = { id: string; title: string; items: T[]; tone?: "default" | "destructive"; collapsible?: boolean; defaultCollapsed?: boolean; footer?: ReactNode }`. Título em maiúsculas pequenas com a contagem ("ATRASADAS · 1"); seção vazia não aparece; seção recolhível tem o título como `<button aria-expanded>`.
  - `KanbanBoard<T>(props: { columns: KanbanColumn<T>[]; getKey: (item: T) => string; renderCard: (item: T) => ReactNode; onMove: (key: string, toColumnId: string) => void; "aria-label"?: string })` com `KanbanColumn<T> = { id: string; title: string; hint?: ReactNode; items: T[] }`. Arrastar nativo (`draggable`, `dataTransfer.setData("text/plain", key)`); a coluna sob o cartão fica destacada e mostra "Solte aqui"; soltar noutra coluna chama `onMove`; soltar na mesma não chama. Referência de comportamento: `Downloads/Trabalho/Vorne OS/src/hooks/useArrastarKanban.ts`.
  - `DetailPanel(props: { open: boolean; onOpenChange: (open: boolean) => void; title: ReactNode; description?: string; children: ReactNode; footer?: ReactNode })` — `Sheet` à direita, `w-full sm:max-w-md`, fundo de vidro (`glass-strong`), título num `SheetTitle` (acessível), rolagem no corpo e rodapé fixo.

- [ ] **Step 1: Write the failing tests** `src/test/componentesBaseTarefas.test.tsx`:
  - `GroupedList`: renderiza "Atrasadas · 1" e o item; seção com `items: []` não aparece; seção `collapsible defaultCollapsed` esconde os itens e mostra ao clicar no título (`aria-expanded` vira `"true"`).
  - `KanbanBoard`: três colunas com os títulos; `fireEvent.dragStart` num cartão (com `dataTransfer` falso que guarda o dado), `dragOver` e `drop` na coluna "Fazendo" chamam `onMove("t1", "fazendo")`; `drop` na própria coluna não chama.
  - `DetailPanel`: com `open` mostra o título e o conteúdo; o botão "Fechar" chama `onOpenChange(false)`.
- [ ] **Step 2: Run** `npx vitest run src/test/componentesBaseTarefas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** as três peças (nada de tarefa dentro: nomes e textos genéricos, exceto "Solte aqui" e "Fechar").
- [ ] **Step 4: Run** `npm test` (inclui `noHardcodedColors` e `estrutura`) — Expected: PASS.
- [ ] **Step 5: Commit** `feat(base): lista agrupada, quadro e painel lateral`.

---

### Task 6: Leitura e gravação (hooks)

**Files:**
- Create: `src/modules/tarefas/hooks/useAreas.ts`, `src/modules/tarefas/hooks/useTarefas.ts`, `src/modules/tarefas/hooks/useProjetos.ts`, `src/modules/tarefas/hooks/usePreferencia.ts`
- Test: `src/test/useTarefas.test.tsx`

**Interfaces:**
- Consumes: tipos (Tarefa 3).
- Produces:
  - `usePreferencia<T extends string | null>(chave: string, inicial: T): [T, (v: T) => void]` — guarda no `localStorage` (`flow.tarefas.vista`, `flow.tarefas.area`).
  - `useAreas(): { areas: Area[]; loading: boolean; criar(name: string): Promise<Area | null>; renomear(id: string, name: string): Promise<void>; reordenar(ids: string[]): Promise<void>; apagar(id: string): Promise<void> }` — ordem por `position`; criar põe no fim; nome duplicado (erro `23505`) avisa `"Já existe uma área com esse nome."`.
  - `type NovaTarefa = { title: string; area_id?: string | null; project_id?: string | null }`.
  - `useTarefas(opcoes?: { projectId?: string }): { tarefas: Task[]; checklist: Map<string, ChecklistItem[]>; loading: boolean; criar(n: NovaTarefa): Promise<Task | null>; atualizar(id: string, patch: Partial<Task>): Promise<void>; apagar(id: string): Promise<void>; carregarFechadasAntigas(): Promise<void>; adicionarItem(taskId: string, content: string): Promise<void>; atualizarItem(id: string, patch: Partial<Pick<ChecklistItem, "content" | "done">>): Promise<void>; moverItem(id: string, direcao: "cima" | "baixo"): Promise<void>; removerItem(id: string): Promise<void>; recarregar(): Promise<void> }`.
    - Sem `projectId`: lê as abertas e as fechadas desde hoje − 14 dias (`completed_at`), e o checklist delas. Com `projectId`: todas as tarefas do projeto.
    - `atualizar` muda na hora, grava, e se der erro volta o anterior e chama `toast.error("Não deu para salvar. Tente de novo.")`. Quando o patch muda `status` de uma tarefa com `repeat_every`, depois de gravar chama `recarregar()` (o banco criou ou apagou a próxima).
    - `carregarFechadasAntigas` lê as fechadas antes da janela (para "Ver todas as feitas").
  - `useProjetos(): { projetos: Project[]; tarefasDeProjetos: Task[]; loading: boolean; criar(p: { name: string; area_id: string; status: ProjectStatus; due_date: string | null; description: string | null }): Promise<Project | null>; atualizar(id: string, patch: Partial<Project>): Promise<void>; concluir(id: string): Promise<number | null>; apagar(id: string): Promise<void>; recarregar(): Promise<void> }` — `tarefasDeProjetos` = todas as tarefas com `project_id` (para progresso e próxima). `concluir` chama `supabase.rpc("conclude_project", { p_project_id: id })` e devolve quantas foram canceladas.
  - Todas as leituras paginadas com `fetchAllRows` (`src/lib/fetchAllRows.ts`) onde puder passar de 1000 linhas (tarefas).

- [ ] **Step 1: Write the failing tests** `src/test/useTarefas.test.tsx` com `vi.mock("@/integrations/supabase/client")` (um falso encadeável que devolve dados de teste), `vi.mock("@/contexts/AuthContext")` (usuário `"u1"`) e `vi.mock("@/components/ui/sonner")`, usando `renderHook`:
  - `it("atualizar muda na hora e volta se o banco recusar")`: depois de `atualizar("t1", { title: "Novo" })` com o `update` devolvendo erro, `tarefas[0].title` volta ao antigo e `toast.error` foi chamado com `"Não deu para salvar. Tente de novo."`.
  - `it("mudar a situação de uma tarefa repetida recarrega")`: `atualizar("t1", { status: "feito" })` numa tarefa com `repeat_every: 5` faz um segundo `select` em `tasks`; numa sem repetição, não.
  - `it("criar não manda user_id")`: o `insert` recebe só `title`, `area_id`, `project_id`.
- [ ] **Step 2: Run** `npx vitest run src/test/useTarefas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os quatro hooks.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): leitura e gravação de áreas, projetos e tarefas`.

---

### Task 7: Linha da tarefa, nova tarefa e fileira de áreas

**Files:**
- Create: `src/modules/tarefas/components/TarefaLinha.tsx`, `TarefaCartao.tsx`, `NovaTarefaInput.tsx`, `FileiraDeAreas.tsx`, `ListaDeTarefas.tsx`, `QuadroDeTarefas.tsx`
- Test: `src/test/tarefasComponentes.test.tsx`

**Interfaces:**
- Consumes: `GroupedList`, `KanbanBoard` (Tarefa 5); `agruparAbertas`, `fechadasRecentes`, `textoDoPrazo`, `desde`, `fraseDaRepeticao` (Tarefas 3 e 4).
- Produces:
  - `TarefaLinha(props: { tarefa: Task; contexto: string | null; checklist: { feitos: number; total: number } | null; hoje: string; onAlternar(): void; onAbrir(): void })` — círculo (`<button aria-label="Marcar como feita">`, ou `"Desmarcar"` se feita; meia lua quando Fazendo), título (`<button>` que abre), linha de detalhes: contexto · `desde` · texto do prazo (cor pelo `tom`) · `↻ fraseDaRepeticao` · `1/3`. Alta mostra `!` em `text-warning`. Feita/cancelada: título riscado.
  - `TarefaCartao(props: { tarefa: Task; contexto: string | null; checklist: …; hoje: string; onAbrir(): void })` — o mesmo detalhe, em `glass-inner`.
  - `NovaTarefaInput(props: { placeholder?: string; onCriar(title: string): Promise<unknown> | void; onFechar?(): void; autoFocus?: boolean })` — Enter com texto (sem espaços nas pontas) chama `onCriar` e limpa; Enter vazio ou só espaços não chama; Esc chama `onFechar`.
  - `FileiraDeAreas(props: { areas: Area[]; selecionada: string | null; onSelecionar(id: string | null): void; onCriar(name: string): Promise<unknown>; onRenomear(id: string, name: string): Promise<void>; onReordenar(ids: string[]): Promise<void>; onApagar(id: string): Promise<void>; usoDaArea(id: string): { tarefas: number; projetos: number } })` — pílulas "Todas", uma por área e "+" (`aria-label="Editar áreas"`), rolando de lado no celular; o "+" abre um `Popover` "Áreas" com criar (campo e Enter), renomear, subir/descer e apagar; apagar pede confirmação (`AlertDialog`) com o texto `"3 tarefas e 1 projeto ficam sem área."` (singular/plural certos; `"Nenhuma tarefa ou projeto usa esta área."` quando zero).
  - `ListaDeTarefas(props: { tarefas: Task[]; hoje: string; contextoDe(t: Task): string | null; checklistDe(t: Task): { feitos: number; total: number } | null; onAlternar(t: Task): void; onAbrir(t: Task): void; onVerTodasFeitas?(): void; vazio: ReactNode })` — `GroupedList` com os grupos de `agruparAbertas` (Atrasadas com `tone: "destructive"`) e "Feitas recentes" recolhida no fim (com o link "Ver todas as feitas" no `footer` quando `onVerTodasFeitas` vem); sem nenhuma tarefa, mostra `vazio`.
  - `QuadroDeTarefas(props: { tarefas: Task[]; hoje: string; contextoDe; checklistDe; onMover(t: Task, status: TaskStatus): void; onAbrir(t: Task): void })` — `KanbanBoard` com A fazer, Fazendo e Feito (só `fechadasRecentes` que sejam `feito`), cada coluna por `compararTarefas`.

- [ ] **Step 1: Write the failing tests** `src/test/tarefasComponentes.test.tsx` (hoje `"2026-12-17"`):
  - `TarefaLinha`: prazo `"2026-12-15"` mostra `"prazo venceu há 2 dias"` com `text-destructive`; prazo hoje com `text-warning`; Alta mostra `!` com `text-warning`; repetição 5 semanas mostra `"a cada 5 semanas"`; checklist `{ feitos: 1, total: 3 }` mostra `"1/3"`; clicar em "Marcar como feita" chama `onAlternar`.
  - `NovaTarefaInput`: digitar `"  Comprar pão  "` + Enter chama `onCriar("Comprar pão")` e o campo fica vazio; `"   "` + Enter não chama; Esc chama `onFechar`.
  - `FileiraDeAreas`: clicar em "Faculdade" chama `onSelecionar(<id>)`; abrir "Editar áreas", apagar "Faculdade" com `usoDaArea → { tarefas: 3, projetos: 1 }` mostra `"3 tarefas e 1 projeto ficam sem área."` e confirmar chama `onApagar`.
  - `ListaDeTarefas`: com uma atrasada e uma de amanhã, os títulos dos grupos aparecem nessa ordem e "Feitas recentes" começa recolhida.
- [ ] **Step 2: Run** `npx vitest run src/test/tarefasComponentes.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os seis componentes.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): linha, quadro, nova tarefa e fileira de áreas`.

---

### Task 8: Painel da tarefa

**Files:**
- Create: `src/modules/tarefas/components/PainelTarefa.tsx`, `CampoData.tsx`, `CampoRepeticao.tsx`, `ChecklistEditor.tsx`
- Test: `src/test/painelTarefa.test.tsx`

**Interfaces:**
- Consumes: `DetailPanel`, `SegmentedControl` (`size="sm"`), `Calendar` + `Popover` (`src/components/ui`; ver o seletor de data de `src/modules/financas/components/transacoes/RepasseDialog.tsx`), `atalhosDeData`, `formatarData`, `explicacaoDaRepeticao`.
- Produces:
  - `CampoData(props: { label: string; valor: string | null; hoje: string; onChange(v: string | null): void })` — mostra `DD/MM/AAAA` ou "Sem data"; abre um balão com os atalhos e o calendário.
  - `CampoRepeticao(props: { every: number | null; unit: RepeatUnit | null; onChange(every: number | null, unit: RepeatUnit | null): void })` — "Não repete" ou "a cada [N] [dias|semanas|meses|anos]", com `explicacaoDaRepeticao` embaixo.
  - `ChecklistEditor(props: { itens: ChecklistItem[]; onAdicionar(content: string): void; onAlternar(id: string): void; onEditar(id: string, content: string): void; onMover(id: string, direcao: "cima" | "baixo"): void; onRemover(id: string): void })` — título "Checklist" com `x/y`, barra `bg-data`, Enter adiciona, clicar no texto edita (Enter/blur salva, vazio não salva), setas sobem/descem, X remove, feito riscado.
  - `PainelTarefa(props: { tarefa: Task | null; checklist: ChecklistItem[]; areas: Area[]; projetos: Project[]; hoje: string; onOpenChange(open: boolean): void; onChange(patch: Partial<Task>): void; onCancelar(): void; onApagar(): void } & checklist callbacks do `ChecklistEditor`)` — aberto quando `tarefa` não é nula. Campos e ordem do desenho ("Painel da tarefa"). Título editável no lugar: blur ou Enter salvam; vazio volta o anterior sem chamar `onChange`. Área desligada com `"<nome> (do projeto)"` quando há projeto. Aviso `"O quando fazer está depois do prazo."` (`text-warning`) quando `do_date > due_date`. Rodapé: `"Criada em DD/MM/AAAA"`, "Cancelar tarefa" (some se já cancelada) e "Apagar" com `AlertDialog` (`"Apagar esta tarefa? Não dá para desfazer."`).

- [ ] **Step 1: Write the failing tests** `src/test/painelTarefa.test.tsx`:
  - apagar o título e sair do campo não chama `onChange` e o título antigo volta; trocar para "Ler cap. 5" e Enter chama `onChange({ title: "Ler cap. 5" })`.
  - clicar em "Fazendo" chama `onChange({ status: "fazendo" })`.
  - tarefa com projeto mostra `"Faculdade (do projeto)"` e o campo de área está desabilitado.
  - `do_date "2026-12-22"` e `due_date "2026-12-20"` mostram `"O quando fazer está depois do prazo."`.
  - `CampoData` "Quando fazer": o atalho "Amanhã" chama `onChange("2026-12-18")`; "Sem data" chama `onChange(null)`.
  - `CampoRepeticao` com 5 semanas mostra `"A próxima nasce 5 semanas depois de você marcar esta como feita."`.
  - `ChecklistEditor`: mostra `"1/3"`; digitar "Fazer o resumo" + Enter chama `onAdicionar("Fazer o resumo")`; o X do segundo item chama `onRemover`.
- [ ] **Step 2: Run** `npx vitest run src/test/painelTarefa.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os quatro componentes.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): painel da tarefa com datas, repetição e checklist`.

---

### Task 9: Cartão e formulário de projeto

**Files:**
- Create: `src/modules/tarefas/components/CartaoProjeto.tsx`, `ProjetoDialog.tsx`, `LinksDoProjeto.tsx`
- Test: `src/test/projetosComponentes.test.tsx`

**Interfaces:**
- Consumes: `progresso`, `proximaTarefa`, `textoDoPrazoProjeto`, `formatarData`, `PROJECT_STATUS_LABEL`.
- Produces:
  - `CartaoProjeto(props: { projeto: Project; area: Area | null; tarefas: Task[]; hoje: string })` — um `<Link>` para `/tarefas/projetos/<id>` com `glass-card`: nome, `"<área ou Sem área> · <situação>"`, barra `bg-data` com `pct`, `"8 de 12 tarefas"`, `"Próxima: <título> · <hoje|DD/MM>"` (sem próxima: nada), `"prazo DD/MM · faltam N dias"` (cor pelo `tom`) ou `"sem prazo"`. Pausado com opacidade menor.
  - `ProjetoDialog(props: { open: boolean; onOpenChange(o: boolean): void; areas: Area[]; inicial?: Project; onCriarArea(name: string): Promise<Area | null>; onSalvar(p: { name: string; area_id: string; status: ProjectStatus; due_date: string | null; description: string | null }): Promise<void> })` — Nome, Área (obrigatória; "+ Nova área" no próprio seletor), Situação (padrão Em andamento), Prazo, Descrição. Botão "Criar projeto" / "Salvar" desligado sem nome ou sem área.
  - `LinksDoProjeto(props: { links: ProjectLink[]; onChange(links: ProjectLink[]): void })` — lista (abre em nova aba, `rel="noreferrer"`), "+ Adicionar link" com rótulo e endereço (endereço sem `http` ganha `https://`), X remove.

- [ ] **Step 1: Write the failing tests** `src/test/projetosComponentes.test.tsx` (hoje `"2026-12-17"`):
  - `CartaoProjeto` com 8 feitas, 4 abertas e 1 cancelada mostra `"8 de 12 tarefas"`; prazo `"2027-02-15"` mostra `"faltam 60 dias"`; prazo `"2026-12-16"` mostra `"atrasado 1 dia"` com `text-destructive`; `area: null` mostra `"Sem área"`; o link aponta para `/tarefas/projetos/p1`.
  - `ProjetoDialog`: "Criar projeto" desligado até ter nome e área; preenchido, chama `onSalvar` com `status: "em_andamento"`.
  - `LinksDoProjeto`: adicionar `"Drive"` + `"drive.google.com/x"` chama `onChange([{ label: "Drive", url: "https://drive.google.com/x" }])`.
- [ ] **Step 2: Run** `npx vitest run src/test/projetosComponentes.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os três componentes.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tarefas): cartão e formulário de projeto`.

---

### Task 10: As telas e as rotas

**Files:**
- Create: `src/modules/tarefas/pages/Tarefas.tsx`, `src/modules/tarefas/pages/Projetos.tsx`, `src/modules/tarefas/pages/Projeto.tsx`
- Modify: `src/App.tsx` (três rotas dentro do `AppLayout` protegido, importando de `@/modules/tarefas/pages`), `src/components/layout/navigation.ts` (Tarefas e Projetos `pronto`), `src/test/navigation.test.ts` (`excecoes: { Tarefas: "pronto", Projetos: "pronto" }` no espaço), `src/test/estrutura.test.ts` (o módulo `tarefas` tem as três telas)
- Test: `src/test/tarefasTelas.test.tsx`

**Interfaces:**
- Consumes: tudo das Tarefas 3 a 9; `useToday` + `isoDoDia`; `useSearchParams` (`?tarefa=<id>`), `useParams` (`:id`).
- Produces: as três telas, como no desenho ("As telas") e no mockup (`https://claude.ai/artifact/SSLgHx93PGrkKu87j2mKMU`):
  - **Tarefas**: `PageHeader` com descrição `"N abertas · N para hoje"` (números em `tabular-nums`) e ações `SegmentedControl` Lista/Quadro (`usePreferencia("flow.tarefas.vista", "lista")`; no celular, `useIsMobile` de `src/hooks/use-mobile.tsx`, sempre Lista) e "Nova tarefa" (`bg-primary`); embaixo `FileiraDeAreas` (`usePreferencia("flow.tarefas.area", null)`), filtro de projeto (Todos, Sem projeto, projetos Em andamento e Planejado) e busca. "Nova tarefa" mostra o `NovaTarefaInput` no topo da lista; a tarefa nasce com a área e o projeto do filtro. `?tarefa=<id>` abre o `PainelTarefa`. Vazio: `EmptyState` (`ListTodo`, `"Nenhuma tarefa por aqui"`). Carregando: `PageSkeleton`.
  - **Projetos**: `SegmentedControl` Ativos/Concluídos, "Novo projeto", `FileiraDeAreas` (mesma preferência), grade de `CartaoProjeto` por `ordenarProjetos`. Criar leva a `/tarefas/projetos/<id>`. Vazio: `EmptyState` (`FolderKanban`, `"Nenhum projeto ainda"`).
  - **Projeto**: link `"← Projetos"`, `PageHeader` com `title` = nome e descrição `"<área> · <situação> · prazo DD/MM/AAAA · faltam N dias"`; ações Editar (`ProjetoDialog`), Concluir/Reabrir e um menu com Pausar/Retomar e Apagar. Concluir com abertas abre `AlertDialog` `"Ainda há N tarefas abertas. Concluir cancela essas tarefas."`; confirmado, `concluir(id)` e toast `"Projeto concluído."`. Apagar: `"Apagar o projeto e as N tarefas dele? Não dá para desfazer."`, depois volta para Projetos. Pausado mostra `"Pausado: as tarefas deste projeto não aparecem em Tarefas."`. Lado: Progresso (`"8 de 12 tarefas"`), Descrição (editável no lugar), `LinksDoProjeto`. Centro: Lista/Quadro das tarefas do projeto (`useTarefas({ projectId })`), com `NovaTarefaInput` `"Nova tarefa neste projeto"`. Projeto que não existe: `EmptyState` com link para Projetos.

- [ ] **Step 1: Write the failing tests** `src/test/tarefasTelas.test.tsx`, com os hooks do módulo mocados (`vi.mock("@/modules/tarefas/hooks/useTarefas")` etc.) e `MemoryRouter`:
  - Tarefas: mostra os grupos e `"Nenhuma tarefa por aqui"` quando vazio; com `initialEntries={["/tarefas?tarefa=t1"]}` o painel abre com o título da tarefa t1; trocar para Quadro mostra as colunas "A fazer", "Fazendo", "Feito".
  - Projeto: com 2 abertas, clicar "Concluir" mostra `"Ainda há 2 tarefas abertas. Concluir cancela essas tarefas."` e confirmar chama `concluir("p1")`.
  - Em `src/test/estrutura.test.ts`, `it("telas de Tarefas ficam no módulo")`: existem `src/modules/tarefas/pages/{Tarefas,Projetos,Projeto}.tsx` e o `App.tsx` tem `path="/tarefas"`, `path="/tarefas/projetos"`, `path="/tarefas/projetos/:id"`.
- [ ] **Step 2: Run** `npx vitest run src/test/tarefasTelas.test.tsx src/test/estrutura.test.ts src/test/navigation.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as três telas, as rotas e o mapa.
- [ ] **Step 4: Run** `npm test`, `npm run lint` e `npm run build` — Expected: tudo passa.
- [ ] **Step 5: Commit** `feat(tarefas): telas de Tarefas, Projetos e do projeto`.

---

### Task 11: Roteiro e CLAUDE.md

**Files:**
- Modify: `docs/roteiro.md`, `CLAUDE.md`

- [ ] **Step 1: `docs/roteiro.md`**: data "Atualizado em 17/12/2026"; na tabela, a Fase 1 vira "Tarefas, Hábitos & Hoje" com as quatro partes (1. Tarefas, Projetos e Áreas; 2. Hábitos, Métricas e o cronômetro; 3. Hoje; 4. Inbox, que pode ir com o MCP); a Fase 3 vira "Esportes & o resto das métricas"; em "Peças centrais", Áreas ficam dentro de Tarefas, como filtro; em "Em aberto", tirar a dúvida das horas (resposta: cronômetro). Uma frase em "Nomes que mudaram": "Hábitos & Métricas" virou "Métricas" e os Hábitos foram para Tarefas & Projetos (17/12/2026).
- [ ] **Step 2: `CLAUDE.md`**: em "O que é", os módulos Finanças, Metas e Tarefas; em "Pastas", `src/modules/tarefas/` (Tarefas `/tarefas`, Projetos `/tarefas/projetos`; áreas como filtro, sem tela); em "Tabelas no Supabase", `areas, projects, tasks, task_checklist_items`, a função `conclude_project` e que a repetição de tarefa roda num gatilho do banco.
- [ ] **Step 3: Run** `npm test` — Expected: PASS.
- [ ] **Step 4: Commit** `docs(tarefas): roteiro e CLAUDE.md com Tarefas & Projetos`.
