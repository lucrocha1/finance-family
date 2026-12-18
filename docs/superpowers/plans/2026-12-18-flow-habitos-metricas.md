# Hábitos, Métricas e cronômetro — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hábitos (lista, quadro do dia, painel e a aba Meditar), Métricas (cronômetros de trabalho e estudo, totais, gráfico da semana, sessões) e o selo do cronômetro no menu, com o banco de hábitos, marcações do dia e registros de métricas.

**Architecture:** Migration nova (o Lucas aplica no SQL Editor). Módulo novo `src/modules/habitos/` com `lib/` (regras puras, testadas), `hooks/` (Supabase direto, atualização na hora e volta atrás se falhar), `components/` e `pages/` (Hábitos e Métricas). O registro rodando vive num provedor do módulo (`CronometroProvider`), montado pelo `App.tsx` em volta do `AppLayout`, que ganha um encaixe para o selo. Peças genéricas do módulo de tarefas passam ao compartilhado.

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind 4, Radix/shadcn, Supabase (`@supabase/supabase-js`, sem tipos gerados), date-fns 3, Recharts, Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-18-flow-habitos-metricas-design.md` (leia antes de cada tarefa; o plano decide nomes e assinaturas, o desenho decide o comportamento). Molde de código: o módulo `src/modules/tarefas/` e o plano `docs/superpowers/plans/2026-12-17-flow-tarefas-projetos.md`.

## Global Constraints

- Textos da tela em pt-BR com acento. Datas na tela em DD/MM (DD/MM/AAAA fora do ano de hoje); no código e no banco, `YYYY-MM-DD`. Nunca `new Date("YYYY-MM-DD")`: use `parseISO` do date-fns.
- "Hoje" é o dia local do aparelho (`useToday` + uma `isoDoDia` do módulo). A semana começa na segunda (`weekStartsOn: 1`). Dia da semana do hábito: 1 = segunda … 7 = domingo (`getISODay`).
- O tempo de um cronômetro na tela é sempre calculado de `started_at` (agora − início), nunca contado em memória.
- Cores só pelas regras do CLAUDE.md: quadro do dia com os tons do `KanbanBoard` (`warning` A fazer, `data` Fazendo, `success` Feito, como em Tarefas); dia feito no histórico `bg-success`; dia devido e não feito `bg-white/10`; selo depois de 12 horas `text-warning`; excluir `bg-destructive-strong`; gráfico com `src/lib/chartColors.ts` (séries pela rampa ciano, `rampColor`). Nenhuma cor escrita à mão (`src/test/noHardcodedColors.test.ts`).
- Componentes base: `PageHeader` (sem `h1`), `EmptyState`, `SegmentedControl`, `PageSkeleton`, `GroupedList`, `KanbanBoard`, `DetailPanel`.
- O módulo `habitos` não importa `@/modules/tarefas`, `financas` nem `metas`; o compartilhado não importa `@/modules/` (`src/test/estrutura.test.ts`). Só o `App.tsx` junta módulos.
- Nada de `family_id`. Inserts não mandam `user_id`; antes de salvar, `requireUser(user?.id)` (`src/lib/authGuard.ts`) com `useAuth()`.
- Erro ao salvar: `toast.error("Não deu para salvar. Tente de novo.")` (`@/components/ui/sonner`) e o valor volta ao anterior.
- Cada tarefa termina com `npm test` passando, `npx eslint` limpo nos arquivos tocados (o repositório tem 51 erros antigos fora deles) e um commit em pt-BR no molde `feat(habitos): …`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Não aplicar a migration nem publicar.

## Review Focus

1. **App fechado com o cronômetro rodando**: ao abrir (ou voltar a aparecer), o tempo é agora − início, e o que outro aparelho fez aparece. Teste no `useCronometro` (Tarefa 4): registro começado há 2 horas mostra 7200 s; um `visibilitychange` para visível relê o banco.
2. **Meditação com tempo vencida**: ao abrir depois da hora, o fim gravado é início + tempo, não agora. Testes em `fimDaMeditacaoVencida` (Tarefa 3) e no `useCronometro` (Tarefa 4).
3. **Ligar com outro rodando**: uma chamada só (`start_metric_timer`); se o banco recusar por já haver um rodando (outro aparelho, `23505`), relê e avisa `"Já tem um cronômetro rodando."`. Teste no `useCronometro` (Tarefa 4).
4. **Virada da meia-noite**: o hábito de hoje e o quadro mudam com o `useToday`; a sessão que passa da meia-noite conta no dia em que começou (`day` do registro). Testes em `agruparDeHoje` e `totalDoDia` (Tarefa 3).
5. **Hábito arquivado, de outro dia ou com os dias trocados**: arquivado some das telas e do "N de M"; o de outro dia vai para "Fora de hoje" e marcar grava hoje; a grade usa os dias atuais e não conta dias antes da criação. Testes em `agruparDeHoje`, `resumoDeHoje` e `gradeDoHistorico` (Tarefa 3).

---

### Task 1: Migration de hábitos, marcações e registros de métricas

**Files:**
- Create: `supabase/migrations/20261218150000_habitos_metricas.sql`
- Test: `src/test/migrationHabitos.test.ts`

**Interfaces:**
- Produces: tabelas `habits`, `habit_days`, `metric_entries` (colunas do desenho, seção "O banco"); RPC `start_metric_timer(p_metric text, p_planned_minutes integer default null) returns public.metric_entries`.

- [ ] **Step 1: Write the failing test** `src/test/migrationHabitos.test.ts` no molde de `src/test/migrationTarefas.test.ts` (`// @vitest-environment node`, SQL lido como texto, sem as linhas de comentário):
  - `it("roda numa transação só")`: `begin;` no começo, `commit;` no fim, `notify pgrst, 'reload schema';`.
  - `it("cria as três tabelas sem if not exists")`: `create table public.habits`, `public.habit_days`, `public.metric_entries`.
  - `it("RLS por usuário")`: 3 × `enable row level security`; políticas `select`/`insert`/`update`/`delete` `to authenticated` com `user_id = auth.uid()`; as de insert e update de `habit_days` contêm `exists (select 1 from public.habits`.
  - `it("checagens do desenho")`: `'manha','tarde','noite'`, `'fazendo','feito'`, `'trabalho','estudo','meditacao'`, `weekdays <@ '{1,2,3,4,5,6,7}'`, `planned_minutes between 1 and 180`, `started_at is not null or value is not null`, `ended_at > started_at`.
  - `it("um rodando por usuário e um hábito por métrica")`: índice único `on public.metric_entries (user_id) where started_at is not null and ended_at is null`; índice único `on public.habits (user_id, metric) where metric is not null and archived_at is null`; único `(habit_id, day)` em `habit_days`.
  - `it("o dia da sessão é o de São Paulo")`: `'America/Sao_Paulo'` e `before insert or update of started_at on public.metric_entries`.
  - `it("a meditação marca o hábito")`: `after insert or update or delete on public.metric_entries`, `on conflict (habit_id, day)`.
  - `it("ligar é uma função só")`: `create function public.start_metric_timer(p_metric text, p_planned_minutes integer default null)`, `grant execute on function public.start_metric_timer(text, integer) to authenticated`; o arquivo não contém `security definer` nem `family_id`.
- [ ] **Step 2: Run** `npx vitest run src/test/migrationHabitos.test.ts` — Expected: FAIL (arquivo não existe).
- [ ] **Step 3: Write the migration.** Cabeçalho como o de Tarefas: o que é, o link do desenho, "Aplicar ANTES de publicar o app novo" e o diagnóstico (`to_regclass` das três tabelas = nulo; `to_regprocedure('public.set_updated_at_timestamp()')` não nulo). Padrões de toda tabela iguais aos de Tarefas (`id`, `user_id default auth.uid()`, `created_at`/`updated_at`, gatilho de `updated_at`, políticas `<tabela>_<ação>_own`). Decisões que o desenho deixa abertas:
  - `habits.weekdays smallint[] not null default '{1,2,3,4,5,6,7}'`, check `cardinality(weekdays) >= 1 and weekdays <@ '{1,2,3,4,5,6,7}'` (o app grava ordenado e sem repetir); `part_of_day` padrão `'manha'`; `metric` check `metric is null or metric = 'meditacao'`; `link_path` check `link_path is null or (left(link_path, 1) = '/' and char_length(link_path) <= 200)`.
  - `metric_entries`: `value numeric check (value is null or value > 0)`; `planned_minutes` só com `metric = 'meditacao'`; `day date not null` (o gatilho `before` grava `(new.started_at at time zone 'America/Sao_Paulo')::date` quando há início, antes da checagem de nulo); índice `(user_id, day)`.
  - Gatilho da meditação (`after`, por linha, `returns trigger`, `return null`): acha o hábito com `user_id` do registro, `metric = 'meditacao'` e `archived_at is null`; sem hábito, nada. Insert ou update com `ended_at` ou `value` → `insert into public.habit_days (user_id, habit_id, day, status) values (…, 'feito') on conflict (habit_id, day) do update set status = 'feito'`; com início e sem fim → o mesmo com `'fazendo'` e `do nothing`; delete de um rodando → apaga o `habit_days` daquele dia se estiver `'fazendo'`. Grava o `user_id` do registro (não o padrão), para valer pelo MCP.
  - `start_metric_timer`, `language plpgsql`, `set search_path = public`, sem `security definer`: fecha o rodando de `auth.uid()` (meditação com `planned_minutes` cujo início + tempo já passou fecha em início + tempo; o resto, `now()`), insere `(metric, started_at, planned_minutes)` com `now()` e devolve a linha nova.
- [ ] **Step 4: Run** `npx vitest run src/test/migrationHabitos.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): tabelas de hábitos, marcações e registros de métricas`.

---

### Task 2: Peças genéricas no compartilhado e o encaixe do menu

**Files:**
- Create: `src/hooks/usePreferencia.ts`, `src/hooks/useLista.ts`, `src/hooks/useItemNaRota.ts`, `src/lib/teclado.ts`
- Delete: `src/modules/tarefas/hooks/usePreferencia.ts`, `src/modules/tarefas/hooks/useLista.ts`, `src/modules/tarefas/hooks/useTarefaNaRota.ts`, `src/modules/tarefas/lib/teclado.ts`
- Modify: os arquivos de `src/modules/tarefas/` e de `src/test/` que importam esses quatro (Grep por `usePreferencia`, `useLista`, `soAsChaves`, `useTarefaNaRota`, `enterQueConfirma`); `src/components/layout/AppLayout.tsx`
- Test: `src/test/appLayoutEncaixe.test.tsx`

**Interfaces:**
- Produces:
  - `usePreferencia`, `useLista`/`soAsChaves` e `enterQueConfirma` com as mesmas assinaturas de hoje, nos lugares novos.
  - `useItemNaRota(parametro: string): { aberta: string | null; abrir(id: string): void; fechar(): void; tirar(): void }` — o `useTarefaNaRota` de hoje com o nome do parâmetro de busca vindo de fora (a marca do histórico passa a ser `` `${parametro}AbertoNoApp` ``). Tarefas usa `useItemNaRota("tarefa")`.
  - `AppLayout({ menuExtra }: { menuExtra?: (o: { compacto: boolean }) => ReactNode })`: no computador, uma linha própria logo abaixo da linha do logo, no menu lateral (`compacto` = menu recolhido); no celular, na barra de cima, antes do sino (`compacto: true`). Sem `menuExtra`, nada muda.
- [ ] **Step 1: Write the failing test** `src/test/appLayoutEncaixe.test.tsx`: com `useAuth`, `useNotifications` e `useEnsureNotificationsGenerated` mocados e `MemoryRouter`, `render(<AppLayout menuExtra={({ compacto }) => <span>selo {String(compacto)}</span>} />)` mostra `"selo false"`; sem `menuExtra`, não mostra nada a mais.
- [ ] **Step 2: Run** `npx vitest run src/test/appLayoutEncaixe.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Move** as peças (conteúdo igual, só o lugar e o nome do parâmetro), troque os imports em Tarefas e nos testes, e escreva o encaixe no `AppLayout`.
- [ ] **Step 4: Run** `npm test` — Expected: PASS (as telas de Tarefas seguem iguais; `estrutura.test` continua passando).
- [ ] **Step 5: Commit** `refactor: peças genéricas de Tarefas no compartilhado e encaixe no menu`.

---

### Task 3: Regras de hábitos e de métricas

**Files:**
- Create: `src/modules/habitos/lib/tipos.ts`, `src/modules/habitos/lib/dias.ts`, `src/modules/habitos/lib/habitos.ts`, `src/modules/habitos/lib/metricas.ts`
- Test: `src/test/habitosRegras.test.ts`

**Interfaces:**
- Produces (`tipos.ts`):
  - `type ParteDoDia = "manha" | "tarde" | "noite"`, `type Metrica = "trabalho" | "estudo" | "meditacao"`, `type SituacaoDoDia = "a_fazer" | "fazendo" | "feito"`.
  - `type Habit = { id: string; name: string; weekdays: number[]; part_of_day: ParteDoDia; position: number; metric: "meditacao" | null; link_path: string | null; archived_at: string | null; created_at: string }`.
  - `type HabitDay = { id: string; habit_id: string; day: string; status: "fazendo" | "feito" }`.
  - `type MetricEntry = { id: string; metric: Metrica; day: string; started_at: string | null; ended_at: string | null; planned_minutes: number | null; value: number | null; created_at: string }`.
  - `PARTE_LABEL` (`Manhã`, `Tarde`, `Noite`), `METRICA_LABEL` (`Trabalho`, `Estudo`, `Meditação`), `SITUACAO_LABEL` (`A fazer`, `Fazendo`, `Feito`).
- Produces (`dias.ts`): `isoDoDia(d: Date): string`; `diaDaSemana(dia: string): number` (1–7); `ehDoDia(h: Pick<Habit, "weekdays">, dia: string): boolean`; `DIAS_DA_SEMANA: { n: number; curto: string }[]` (`seg` … `dom`); `textoDosDias(weekdays: number[]): string` — `"Todo dia"`, `"Seg a sex"`, `"Fim de semana"` ou os curtos com `" · "` (`"seg · qui"`); `normalizarDias(weekdays: number[]): number[]` (ordenado, sem repetir).
- Produces (`habitos.ts`):
  - `situacaoDoDia(habitId: string, dias: HabitDay[], dia: string): SituacaoDoDia`.
  - `ordenarHabitos(hs: Habit[]): Habit[]` — manhã, tarde, noite; depois `position`; depois nome.
  - `agruparDeHoje(hs: Habit[], dias: HabitDay[], hoje: string): { id: ParteDoDia | "fora"; titulo: string; habitos: Habit[]; feitos: number }[]` — só não arquivados; os de hoje em Manhã, Tarde e Noite (grupo vazio some), depois `"Fora de hoje"`.
  - `resumoDeHoje(hs, dias, hoje): { feitos: number; total: number }` — só os de hoje, não arquivados.
  - `gradeDoHistorico(h: Habit, dias: HabitDay[], hoje: string): { semanas: { dia: string; estado: "feito" | "faltou" | "fora" | "antes" | "futuro" }[][]; feitos: number; devidos: number }` — 4 semanas de segunda a domingo terminando na semana de hoje; `antes` = antes do dia de `created_at`; `devidos` = `feito` + `faltou`.
- Produces (`metricas.ts`):
  - `segundosDoRegistro(e: MetricEntry, agoraMs: number): number` — lançado: `value × 60`; fechado: fim − início; rodando: agora − início, limitado a `planned_minutes` quando há.
  - `totalDoDia(es: MetricEntry[], metrica: Metrica, dia: string, agoraMs: number): number` (segundos, pelo `day` do registro).
  - `semanaDe(dia: string): { de: string; ate: string }`; `totaisDaSemana(es, de: string, agoraMs): { dia: string; trabalho: number; estudo: number; meditacao: number }[]` (7 dias).
  - `fimDaMeditacaoVencida(e: MetricEntry, agoraMs: number): string | null` — ISO de início + tempo, se é meditação rodando com `planned_minutes` e já passou; senão `null`.
  - `formatarCronometro(segundos: number): string` — `"42:10"` abaixo de uma hora, `"1:02:03"` acima.
  - `formatarDuracao(segundos: number): string` — `"12 min"` abaixo de uma hora, `"2h05"`, `"2h"`.
  - `rodandoHaMuito(e: MetricEntry, agoraMs: number): boolean` (12 horas ou mais).
  - `sobrepostas(e: Pick<MetricEntry, "id" | "started_at" | "ended_at">, outras: MetricEntry[]): MetricEntry[]` — sessões fechadas cujo intervalo cruza o de `e`.
- [ ] **Step 1: Write the failing tests** `src/test/habitosRegras.test.ts` (hoje = `"2026-12-17"`, quinta), entre eles:
  - `textoDosDias([1,2,3,4,5,6,7])` = `"Todo dia"`, `[1,2,3,4,5]` = `"Seg a sex"`, `[1,4]` = `"seg · qui"`; `normalizarDias([4,1,4])` = `[1,4]`.
  - `agruparDeHoje`: um de manhã feito, um de tarde, um arquivado, um só de segunda → títulos `["Manhã", "Tarde", "Fora de hoje"]`, o arquivado não aparece, `feitos` da manhã = 1; `resumoDeHoje` = `{ feitos: 1, total: 2 }`.
  - Com hoje = `"2026-12-18"` e as marcações de `"2026-12-17"`, tudo volta a A fazer (`situacaoDoDia` = `"a_fazer"`).
  - `gradeDoHistorico` de um hábito criado em `2026-12-10`, de seg a sex, com feito em 10/12 e 11/12: 4 semanas, a primeira começando em `2026-11-23`; 23/11 é `antes`; 12/12 (sábado) é `fora`; 14/12 é `faltou`; 18/12 é `futuro`; `feitos` 2, `devidos` 7.
  - `totalDoDia`: sessão de 23:00 de 17/12 a 01:00 de 18/12 com `day: "2026-12-17"` soma 7200 s em 17/12 e 0 em 18/12; lançado com `value: 120` soma 7200.
  - `fimDaMeditacaoVencida`: meditação de 10 min começada às 10:00, agora 10:30 → fim 10:10; agora 10:05 → `null`; sem `planned_minutes` → `null`.
  - `segundosDoRegistro` de uma meditação de 10 min rodando há 30 min = 600.
  - `formatarCronometro(2530)` = `"42:10"`, `formatarCronometro(3723)` = `"1:02:03"`; `formatarDuracao(720)` = `"12 min"`, `formatarDuracao(7500)` = `"2h05"`, `formatarDuracao(7200)` = `"2h"`.
  - `semanaDe("2026-12-20")` = `{ de: "2026-12-14", ate: "2026-12-20" }`.
- [ ] **Step 2: Run** `npx vitest run src/test/habitosRegras.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** os quatro arquivos.
- [ ] **Step 4: Run** `npx vitest run src/test/habitosRegras.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): regras de hábitos e de métricas`.

---

### Task 4: Leitura e gravação (hooks e o cronômetro)

**Files:**
- Create: `src/modules/habitos/hooks/useHabitos.ts`, `src/modules/habitos/hooks/useRegistros.ts`, `src/modules/habitos/hooks/useCronometro.tsx` (provedor + hook)
- Test: `src/test/habitosHooks.test.tsx`

**Interfaces:**
- Consumes: tipos e regras (Tarefa 3); `useLista`, `soAsChaves` (Tarefa 2); `useToday`.
- Produces:
  - `type NovoHabito = { name: string; weekdays?: number[]; part_of_day?: ParteDoDia }`.
  - `useHabitos(): { habitos: Habit[]; arquivados: Habit[]; dias: HabitDay[]; loading: boolean; criar(n: NovoHabito): Promise<Habit | null>; atualizar(id: string, patch: Partial<Habit>): Promise<boolean>; arquivar(id: string): Promise<void>; desarquivar(id: string): Promise<void>; apagar(id: string): Promise<void>; marcar(habitId: string, dia: string, situacao: SituacaoDoDia): Promise<void>; recarregar(): Promise<void> }` — lê os hábitos e as marcações desde hoje − 34 dias; `criar` põe no fim da parte do dia; `marcar` com `"a_fazer"` apaga a linha, senão `upsert` com `onConflict: "habit_id,day"`; ligar a meditação num segundo hábito (`23505`) avisa `"Já há um hábito ligado à meditação."`. Relê as marcações quando o `CronometroProvider` muda de `versao` (a meditação marca pelo banco).
  - `CronometroProvider({ children })` e `useCronometro(): { rodando: MetricEntry | null; agoraMs: number; versao: number; iniciar(metric: Metrica, plannedMinutes?: number | null): Promise<MetricEntry | null>; parar(): Promise<void>; cancelar(): Promise<void>; recarregar(): Promise<void> }`:
    - lê o registro rodando; `agoraMs` anda de segundo em segundo só enquanto há um rodando;
    - relê ao montar e quando o app volta a aparecer (`visibilitychange` visível e `focus`);
    - se o rodando é uma meditação vencida (`fimDaMeditacaoVencida`), grava esse fim e o rodando some;
    - `iniciar` chama `supabase.rpc("start_metric_timer", { p_metric, p_planned_minutes })`; se fechou outro, `toast("<Métrica> parado: <duração>")`; erro `23505` relê e avisa `"Já tem um cronômetro rodando."`;
    - `parar` grava `ended_at` agora (ou o fim vencido); `cancelar` apaga o registro;
    - cada mudança aumenta `versao`; fora do provedor, `useCronometro` lança erro.
  - `useRegistros(intervalo: { de: string; ate: string }): { registros: MetricEntry[]; loading: boolean; lancar(n: { metric: Metrica; day: string; value: number }): Promise<boolean>; editar(id: string, patch: Partial<Pick<MetricEntry, "started_at" | "ended_at" | "value">>): Promise<boolean>; apagar(id: string): Promise<void>; recarregar(): Promise<void> }` — registros com `day` no intervalo; relê quando o intervalo ou a `versao` do cronômetro muda; descarta resposta atrasada de um intervalo antigo.
- [ ] **Step 1: Write the failing tests** `src/test/habitosHooks.test.tsx`, com o falso encadeável do Supabase no molde de `src/test/useTarefas.test.tsx`, `useAuth` (`"u1"`) e `toast` mocados, `renderHook` com o provedor:
  - `it("o tempo vem do início")`: rodando começado há 2 h (relógio falso) → `(agoraMs − início) / 1000` = 7200.
  - `it("relê quando o app volta a aparecer")`: `visibilitychange` com `visibilityState` `"visible"` faz um segundo `select` em `metric_entries`.
  - `it("meditação vencida fecha no tempo escolhido")`: rodando de meditação de 10 min começada há 30 min → `update` com `ended_at` = início + 10 min e `rodando` vira `null`.
  - `it("ligar com outro rodando avisa quem parou")`: com Trabalho rodando há 2h15, `iniciar("estudo")` chama o `rpc` e `toast` com `"Trabalho parado: 2h15"`.
  - `it("já tem um rodando noutro aparelho")`: `rpc` devolve `{ code: "23505" }` → `toast.error("Já tem um cronômetro rodando.")` e relê.
  - `it("marcar a_fazer apaga, feito faz upsert")` e `it("marcar que falha volta e avisa")` no `useHabitos`.
- [ ] **Step 2: Run** `npx vitest run src/test/habitosHooks.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os três hooks.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): leitura e gravação de hábitos, registros e o cronômetro`.

---

### Task 5: Lista, quadro e linha do hábito

**Files:**
- Modify: `src/components/base/GroupedList.tsx` (campo `count?: string` na seção: quando vem, aparece no lugar do número de itens)
- Create: `src/modules/habitos/components/HabitoLinha.tsx`, `HabitoCartao.tsx`, `ListaDeHabitos.tsx`, `QuadroDeHabitos.tsx`, `NovoHabitoInput.tsx`
- Test: `src/test/habitosComponentes.test.tsx` (e um caso novo do `count` em `src/test/componentesBaseTarefas.test.tsx`)

**Interfaces:**
- Consumes: regras (Tarefa 3); `GroupedList`, `KanbanBoard` (tons `warning`/`data`/`success`); `enterQueConfirma`.
- Produces:
  - `HabitoLinha({ habito, situacao, info, onAlternar, onAbrir, onMeditar, onAnotar })` — círculo com `role="checkbox"` e `aria-checked` (feito), nome (botão que abre), `info` curta, botão `"Meditar"` quando `habito.metric === "meditacao"`, `"Anotar"` quando há `link_path`. Tocar no círculo: feito → A fazer; A fazer ou Fazendo → Feito.
  - `ListaDeHabitos({ habitos, dias, hoje, infoDe, onMarcar, onAbrir, onMeditar, onAnotar })` — `agruparDeHoje` no `GroupedList`, `count` `"1/2"` nos grupos de hoje; em "Fora de hoje" a linha mostra `textoDosDias`.
  - `QuadroDeHabitos({ habitos, dias, hoje, onMarcar, onAbrir })` — só os de hoje, colunas `a_fazer`/`fazendo`/`feito` com `SITUACAO_LABEL` e os tons; o cartão mostra a parte do dia; arrastar chama `onMarcar(habito, situacao)`.
  - `NovoHabitoInput({ onCriar, onFechar })` — campo com placeholder `"Novo hábito"`; Enter (com `enterQueConfirma`) cria; vazio ou só espaços não cria; Esc fecha.
- [ ] **Step 1: Write the failing tests**: a linha alterna (A fazer → `onMarcar(h, "feito")`, feito → `"a_fazer"`); o botão Meditar só no hábito de meditação; a lista mostra `"Manhã · 1/2"` e `"Fora de hoje"` com `"seg · qui"`; o quadro tem as colunas com `data-tone` `warning`/`data`/`success` e soltar em "Fazendo" chama `onMarcar(h, "fazendo")`; `NovoHabitoInput` não cria com `"   "`.
- [ ] **Step 2: Run** `npx vitest run src/test/habitosComponentes.test.tsx src/test/componentesBaseTarefas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): lista, quadro e linha do hábito`.

---

### Task 6: Painel do hábito

**Files:**
- Create: `src/modules/habitos/components/PainelHabito.tsx`, `CampoDias.tsx`, `GradeDoHistorico.tsx`
- Test: `src/test/painelHabito.test.tsx`

**Interfaces:**
- Consumes: `DetailPanel`, `SegmentedControl`, regras (Tarefa 3), `NAV_SPACES` de `src/components/layout/navigation.ts` (as telas para o "Anotar abre").
- Produces: `PainelHabito({ habito, dias, hoje, onChange(patch: Partial<Habit>): Promise<boolean>, onMarcar(dia: string, situacao: SituacaoDoDia), onArquivar, onApagar, onFechar })` com, de cima para baixo:
  - nome (grava ao sair do campo; vazio volta ao anterior);
  - `CampoDias`: sete botões `seg`…`dom` com `aria-pressed` e `"Todo dia"`; não deixa ficar sem nenhum (o último não desmarca);
  - Parte do dia (`SegmentedControl` Manhã/Tarde/Noite);
  - Liga com: Nenhuma | Meditação;
  - "Anotar abre": `Select` com `"Nenhuma tela"` e as telas do mapa como `"Espaço › Tela"` (valor = caminho);
  - `GradeDoHistorico`: a grade de `gradeDoHistorico`; dia `feito` ou `faltou` é botão que alterna (`onMarcar(dia, "feito" | "a_fazer")`); embaixo `"N de M nas últimas 4 semanas"`;
  - rodapé: Arquivar (ou Desarquivar) e Apagar (`bg-destructive-strong`, `AlertDialog` `"Apagar o hábito e os N dias feitos dele? Não dá para desfazer."`).
- [ ] **Step 1: Write the failing tests**: trocar a parte do dia chama `onChange({ part_of_day: "tarde" })`; desmarcar o último dia não chama `onChange`; "Todo dia" chama `onChange({ weekdays: [1,2,3,4,5,6,7] })`; clicar num dia `faltou` da grade chama `onMarcar("2026-12-14", "feito")`; Apagar mostra a confirmação com o número de dias feitos.
- [ ] **Step 2: Run** `npx vitest run src/test/painelHabito.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): painel do hábito`.

---

### Task 7: Aba Meditar e o selo do cronômetro

**Files:**
- Create: `src/modules/habitos/components/AbaMeditar.tsx`, `src/modules/habitos/components/SeloDoCronometro.tsx`, `src/modules/habitos/lib/sino.ts`
- Test: `src/test/cronometroComponentes.test.tsx`

**Interfaces:**
- Consumes: `useCronometro`, `useRegistros` (Tarefa 4); regras de métricas (Tarefa 3).
- Produces:
  - `tocarSino(): void` em `sino.ts` — um tom curto e suave pelo Web Audio (`AudioContext`, sem arquivo); sem Web Audio, nada. E `vibrar(): void` (`navigator.vibrate?.(…)`).
  - `AbaMeditar({ hoje, temHabitoLigado, onCriarHabito })` — antes de começar: `SegmentedControl` Livre/5/10/15/20/30 min e "Começar" (`iniciar("meditacao", minutos | null)`); rodando uma meditação: o tempo grande (livre conta para cima; com tempo conta para baixo, com anel de progresso), "Terminar" (`parar`) e "Cancelar" (`cancelar`); com tempo, pede `navigator.wakeLock?.request("screen")` ao começar e solta ao acabar; quando chega a zero com a tela aberta, `tocarSino()`, `vibrar()` e `parar()`. Embaixo `"Hoje 12 min · Semana 1h05"`. Com outro cronômetro rodando (trabalho ou estudo), "Começar" continua ativo (o banco para o outro). Sem hábito ligado: a linha `"Ligue um hábito à meditação para ele ficar feito sozinho."` com o botão que chama `onCriarHabito`.
  - `SeloDoCronometro({ compacto })` — nada quando não há rodando; senão `"● <Métrica> <formatarCronometro>"` (link para `/metricas` ou `/habitos?vista=meditar` na meditação) e o botão `"Parar"` (■, `aria-label="Parar o cronômetro"`); `compacto` mostra só o ponto e o tempo; com `rodandoHaMuito`, o tempo em `text-warning` e o título `"Rodando há 13h: esqueceu ligado?"`.
- [ ] **Step 1: Write the failing tests** (provedor com hook mocado ou o falso do Supabase; relógio falso): escolher 10 e Começar chama `iniciar("meditacao", 10)`; meditação de 10 min rodando há 9:58 mostra `"0:02"`… e, ao passar de zero, chama `tocarSino` (mocado) e `parar`; Cancelar chama `cancelar`; o selo some sem rodando, mostra `"Estudo"` e `"42:10"` com Estudo rodando há 42:10, e Parar chama `parar`; rodando há 13 h, o tempo tem `text-warning`.
- [ ] **Step 2: Run** `npx vitest run src/test/cronometroComponentes.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): aba Meditar e o selo do cronômetro`.

---

### Task 8: Partes da tela de Métricas

**Files:**
- Create: `src/modules/habitos/components/CartaoMetrica.tsx`, `GraficoDaSemana.tsx`, `SessoesDoDia.tsx`, `SessaoDialog.tsx`
- Test: `src/test/metricasComponentes.test.tsx`

**Interfaces:**
- Consumes: regras de métricas (Tarefa 3); `useCronometro` (Tarefa 4); Recharts e `rampColor` de `src/lib/chartColors.ts`.
- Produces:
  - `CartaoMetrica({ metrica, totalHojeSeg, rodando, agoraMs, onLigar, onParar, acao? })` — título, `"2h15 hoje"`, e ▶ (`aria-label="Ligar <métrica>"`) ou o tempo correndo e ■ (`aria-label="Parar <métrica>"`); `acao` substitui os botões (Meditação: link "Meditar").
  - `GraficoDaSemana({ dias, diaEscolhido, onEscolherDia })` — barras por dia (seg a dom) das três métricas, em horas, com `rampColor(0)`, `rampColor(2)`, `rampColor(4)`; tocar num dia chama `onEscolherDia`; abaixo, os rótulos dos dias como botões (`aria-pressed` no escolhido), que também escolhem (o gráfico não é o único jeito).
  - `SessoesDoDia({ dia, registros, agoraMs, onEditar, onApagar, onAdicionar })` — linhas `"<Métrica>  HH:mm – HH:mm  <duração>"`, `"rodando"` no aberto, `"lançado à mão"` no sem horário; Apagar com confirmação; vazio: `EmptyState compact` `"Nada neste dia"`.
  - `SessaoDialog({ modo: "editar" | "lancar", registro?, dia, outras, onSalvar })` — editar: horas de início e fim (`<input type="time">`) no dia do registro; fim antes do início não salva (`"O fim tem que ser depois do início."`); sessões cruzadas (`sobrepostas`) mostram o aviso `"Esta sessão encosta em outra."` e deixam salvar; lançar: métrica, dia e duração em horas e minutos (maior que zero).
- [ ] **Step 1: Write the failing tests**: o cartão ligado chama `onLigar`; rodando mostra o tempo e ■ chama `onParar`; a lista do dia mostra `"09:00 – 12:10"` e `"3h10"`; o diálogo recusa fim antes do início e avisa a sobreposição; lançar 2h salva `{ metric: "estudo", day, value: 120 }`.
- [ ] **Step 2: Run** `npx vitest run src/test/metricasComponentes.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(habitos): partes da tela de Métricas`.

---

### Task 9: As telas, as rotas, o provedor e o mapa

**Files:**
- Create: `src/modules/habitos/pages/Habitos.tsx`, `src/modules/habitos/pages/Metricas.tsx`
- Modify: `src/App.tsx` (rotas `/habitos` e `/metricas` dentro do `AppLayout` protegido; `CronometroProvider` em volta do `AppLayout`, que recebe `menuExtra={(o) => <SeloDoCronometro {...o} />}`), `src/components/layout/navigation.ts` (Hábitos e Métricas `pronto`), `src/test/navigation.test.ts`, `src/test/estrutura.test.ts`
- Test: `src/test/habitosTelas.test.tsx`

**Interfaces:**
- Consumes: tudo das Tarefas 2 a 8; `useItemNaRota("habito")`; `usePreferencia("flow.habitos.vista", "lista")`; `useIsMobile`.
- Produces:
  - **Hábitos**: `PageHeader` com a descrição `"N de M feitos hoje"` e as ações `SegmentedControl` Lista/Quadro/Meditar (no celular, Lista/Meditar; `?vista=meditar` no endereço abre a aba Meditar) e "Novo hábito" (mostra o `NovoHabitoInput`; o hábito criado abre no painel). Lista e Quadro marcam com `marcar(id, hoje, …)`; a tela lê `useRegistros(semanaDe(hoje))`, e a `info` da linha do hábito ligado à meditação é `"<formatarDuracao(totalDoDia(…, "meditacao", hoje))> hoje"` (os mesmos registros dão o "Hoje · Semana" da aba Meditar); "Meditar" de uma linha vai para a aba; "Anotar" navega para o `link_path`; `?habito=<id>` abre o `PainelHabito`; um link para hábito que não existe tira o parâmetro. Os arquivados aparecem num grupo recolhido `"Arquivados"` no fim da Lista. Vazio: `EmptyState` (`Repeat`, `"Nenhum hábito ainda"`, com "Novo hábito"). Carregando: `PageSkeleton`.
  - **Métricas**: os três `CartaoMetrica`; a semana (`semanaDe(hoje)`, com ‹ › e o título `"Semana 14/12 – 20/12"`), os totais da semana de cada métrica, o `GraficoDaSemana` e as `SessoesDoDia` do dia escolhido (padrão hoje) com o `SessaoDialog`. Vazio da semana: `EmptyState` `"Nada medido nesta semana"` com os cartões à vista.
- [ ] **Step 1: Write the failing tests** `src/test/habitosTelas.test.tsx`, com os hooks do módulo mocados e `MemoryRouter`: Hábitos mostra `"1 de 2 feitos hoje"` e os grupos; trocar para Quadro mostra as três colunas e salva `flow.habitos.vista`; `?habito=h1` abre o painel com o nome; `?vista=meditar` mostra "Começar"; Métricas mostra os três cartões, `"Semana 14/12 – 20/12"` e as sessões de hoje; ‹ leva para `"Semana 07/12 – 13/12"`. Em `estrutura.test.ts`, `it("telas de Hábitos ficam no módulo")`: existem as duas páginas e o `App.tsx` tem `path="/habitos"` e `path="/metricas"`. Em `navigation.test.ts`, Hábitos e Métricas `pronto`.
- [ ] **Step 2: Run** `npx vitest run src/test/habitosTelas.test.tsx src/test/estrutura.test.ts src/test/navigation.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as telas, as rotas, o provedor e o mapa.
- [ ] **Step 4: Run** `npm test`, `npx eslint` nos arquivos tocados e `npm run build` — Expected: tudo passa.
- [ ] **Step 5: Commit** `feat(habitos): telas de Hábitos e Métricas`.

---

### Task 10: Roteiro e CLAUDE.md

**Files:**
- Modify: `docs/roteiro.md`, `CLAUDE.md`

- [ ] **Step 1: `docs/roteiro.md`**: "Atualizado em 18/12/2026"; na Fase 1, a parte 2 (Hábitos, Métricas e o cronômetro) feita; trabalho e estudo são só cronômetro em Métricas, não hábitos.
- [ ] **Step 2: `CLAUDE.md`**: em "O que é", o módulo Hábitos; em "Pastas", `src/modules/habitos/` (Hábitos `/habitos` com a aba Meditar, Métricas `/metricas`, o `CronometroProvider` montado pelo `App.tsx` e o selo no encaixe `menuExtra` do `AppLayout`) e as peças que passaram ao compartilhado (`usePreferencia`, `useLista`, `useItemNaRota`, `src/lib/teclado.ts`); em "Tabelas no Supabase", `habits, habit_days, metric_entries`, a função `start_metric_timer` e que a meditação marca o hábito num gatilho do banco.
- [ ] **Step 3: Run** `npm test` — Expected: PASS.
- [ ] **Step 4: Commit** `docs(habitos): roteiro e CLAUDE.md com Hábitos e Métricas`.
