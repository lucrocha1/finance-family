# Finanças reorganizada: Visão geral, menu e barra de cima — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar a Visão geral (Caixa/DFC em cima, Resultado/DRE, Por categoria, Cartões, Investimentos), tirar
Importar CSV do menu, separar Orçamento (`/goals`) de Metas do ano (`/metas`, módulo novo) e tirar a barra de cima no
computador (sino e conta vão para o menu lateral).

**Architecture:** As contas novas viram funções puras e testadas em `src/modules/financas/lib/` (eventos do caixa
projetado, série dia a dia, DRE). A Visão geral vira uma tela curta que junta um hook de dados e um componente por
bloco. Metas sai de `Goals.tsx` para `src/modules/metas/`; o que sobra vira `Budget.tsx`.

**Tech Stack:** React 18, TypeScript, Vite, Tailwind 4, Recharts, Supabase, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-flow-financas-visao-geral-design.md`

## Global Constraints

- Texto da tela em pt-BR com acento; dinheiro em `R$ 1.000,00` (`Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })`); data `DD/MM`.
- Cor só pelas regras do CLAUDE.md: `text-data`/`bg-data` (dado), `text-success`, `text-destructive`, `text-warning`; nada de hex em `src/modules/*/pages|components` (o teste `noHardcodedColors` barra). Barras de uso por `usageBarClass`. Cartão com `cardGradient(color, brand)`.
- Componentes base: `PageHeader` (sem `h1` nas telas), `SegmentedControl` para abas, `EmptyState` para vazio.
- Módulo não importa outro módulo; o compartilhado (`src/components`, `src/lib`, `src/hooks`, `src/contexts`, `src/integrations`) não importa `@/modules/`.
- Nada é gravado no banco de outro jeito; ler coluna ou tabela a mais pode. `computeProjectedCash` e `computeSpentByCard` mantêm o resultado de hoje.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Não commitar `AGENTS.md`.
- Teste unitário: `npx vitest run <arquivo>`; suíte: `npm test`. Lint sem erro novo (base: 51 erros, 7 avisos).

## Review Focus

1. Fim de mês curto e virada de mês: fevereiro (28 dias), hoje no último dia do mês, hoje no dia 1. A série tem um ponto por dia do mês e o tracejado termina no previsto. (Teste na Task 2.)
2. Sem cartões, sem contas (saldo 0) ou mês sem nenhum lançamento: a Visão geral abre, a linha fica reta no saldo e aparece "Sem movimentações no período". (Teste na Task 2 e na Task 4.)
3. Mês futuro distante: o primeiro dia já soma os meses do meio, e o fim bate com o previsto. (Teste na Task 2.)
4. Aviso de meta sem `link_to` ou de tipo desconhecido: meta abre `/metas`, os outros abrem o próprio link, sem link não navega. (Teste na Task 5.)
5. Orçamento continua abrindo pelo aviso de orçamento (`/goals`) e criar meta continua gravando a cor neutra. (Teste na Task 6.)

---

### Task 1: Eventos do caixa projetado

**Files:**
- Modify: `src/modules/financas/lib/projectedCash.ts`
- Test: `src/test/projectedCash.test.ts` (novo; a função não tem teste hoje)

**Interfaces:**
- Produces:
  - `export type CashEventKind = "income" | "expense" | "invoice" | "debt" | "investment"`
  - `export type CashEvent = { date: string; amount: number; label: string; kind: CashEventKind }` — `amount` com sinal: + entra no caixa, − sai; `date` ISO `AAAA-MM-DD`.
  - `export const listProjectedCashEvents = (input: ProjectedCashInput): CashEvent[]`
  - Campos novos, opcionais: `PendingTx.date?: string`, `PendingTx.description?: string | null`, `CardForCycle.name?: string | null`, `DebtForProjection.name?: string | null`.

- [ ] **Step 1: Testes de caracterização de `computeProjectedCash`** (o comportamento de hoje, antes de mexer). Hoje = `new Date(2026, 11, 16)`, `monthEnd = new Date(2026, 11, 31)`, saldo 10.000:
  - mês passado (`monthEnd = new Date(2026, 10, 30)`) → `{ projected: 10000, delta: 0 }`.
  - pendências: receita 1.000 (`2026-12-22`), despesa 300 (`2026-12-05`, vencida no mês), aporte 200 (`type: "transfer", investment_id: "i1", transfer_direction: "out"`), transferência entre contas 999 sem `investment_id` → `projected = 10500`, `pendingExpense = 300`, `investmentOutflow = 200`.
  - cartão `{ id: "c1", closing_day: 14, due_day: 21 }` com compras não pagas de 1.000 (`2026-11-20`) e 840 (`2026-12-13`) e uma paga de 50 (`2026-12-01`) → `cardInvoiceTotal = 1840` (ciclo 14/11–13/12, vence 21/12).
  - dívida `{ status: "active", direction: "i_owe", due_date: "2026-12-20", total_with_interest: 1500, amount_paid: 0, has_installments: true, installment_amount: 500 }` → `debtOutflow = 500`; com `monthEnd = new Date(2027, 1, 28)` → `debtOutflow = 1500`.
  - `direction: "they_owe"` → entra em `debtInflow`.
- [ ] **Step 2: Rodar** `npx vitest run src/test/projectedCash.test.ts` — Expected: PASS (caracterização; registrar no ledger que passa antes da mudança por ser caracterização).
- [ ] **Step 3: Testes de `listProjectedCashEvents`** (mesmos dados): a soma dos `amount` mais o saldo é igual a `computeProjectedCash(...).projected`; a fatura vira um evento `{ date: "2026-12-21", amount: -1840, kind: "invoice", label: "Fatura Nubank" }` quando o cartão tem `name: "Nubank"`; a dívida parcelada até fevereiro vira três eventos (`2026-12-20`, `2027-01-20`, `2027-02-20`, −500 cada, `label` = nome da dívida); a despesa vencida mantém `date: "2026-12-05"`; mês passado → `[]`; nenhum evento com `amount` 0.
- [ ] **Step 4: Rodar** — Expected: FAIL (`listProjectedCashEvents` não existe).
- [ ] **Step 5: Implementar** `listProjectedCashEvents` com a mesma janela e as mesmas regras de hoje, e reescrever `computeProjectedCash` como a soma dos eventos por tipo (os campos de resultado continuam os mesmos). Rótulos: lançamento → `description` ou "Receita"/"Despesa"; aporte/resgate → `description` ou "Aporte"/"Resgate"; fatura → `Fatura ${name}` ou "Fatura do cartão"; dívida → `name` ou "Dívida". Pendência sem `date` usa a data de hoje. Não alterar o `Date` recebido em `input.today`.
- [ ] **Step 6: Rodar** o arquivo e `npm test` — Expected: PASS.
- [ ] **Step 7: Commit** `feat(financas): eventos do caixa projetado, com teste`.

### Task 2: Série do caixa dia a dia

**Files:**
- Create: `src/modules/financas/lib/cashSeries.ts`
- Test: `src/test/cashSeries.test.ts`

**Interfaces:**
- Consumes: `CashEvent`, `listProjectedCashEvents`, `computeProjectedCash` (Task 1).
- Produces:
  - `export type PaidMovement = { date: string; amount: number; label: string }` — pago, fora do cartão, com sinal.
  - `export type CashSeriesItem = { label: string; amount: number; projected: boolean }`
  - `export type CashSeriesDay = { date: string; day: number; realized: number | null; projected: number | null; items: CashSeriesItem[] }`
  - `export const buildCashSeries = (input: { monthStart: Date; monthEnd: Date; today: Date; totalBankBalance: number; paidMovements: PaidMovement[]; projectedEvents: CashEvent[] }): CashSeriesDay[]`

Regra (do desenho): data efetiva do pago = `min(data, hoje)`; do previsto = `max(data, hoje)`. `realized(d) = saldo − Σ pagos com efetiva > d`, só para `d ≤ hoje`; `projected(d) = saldo + Σ previstos com efetiva ≤ d`, só para `d ≥ hoje`; o resto é `null`. `items` do dia = pagos e previstos com efetiva naquele dia. Um ponto por dia do mês.

- [ ] **Step 1: Testes** (hoje `new Date(2026, 11, 16)`, saldo 10.000, eventos da Task 1):
  - `realized` do dia 16 = 10000; dias 17–31 `realized === null`; dias 1–15 `projected === null`.
  - último `projected` = `computeProjectedCash(mesma entrada).projected`.
  - despesa vencida de 05/12 (−300) aparece nos `items` do dia 16 com `projected: true` e entra no `projected` do dia 16.
  - pago −50 em `2026-12-10`: `realized` do dia 9 = 10050, do dia 10 = 10000.
  - pago adiantado −700 com data `2026-12-20`: `realized` do dia 15 = 10700 (mais o que houver depois), aparece nos `items` do dia 16; não muda nenhum `projected`.
  - mês passado (novembro): 30 pontos, todos com `projected === null`; `realized` do dia 30 = saldo − pagos com efetiva depois de 30/11.
  - mês futuro (fevereiro de 2027): 28 pontos, todos com `realized === null`; o dia 1 soma os eventos de dezembro e janeiro; o último = `computeProjectedCash` com `monthEnd` 28/02/2027.
  - hoje no último dia do mês (`new Date(2026, 11, 31)`): o dia 31 tem `realized` = saldo e `projected` = previsto.
  - sem pagos e sem eventos: todos os pontos iguais ao saldo, `items` vazios.
- [ ] **Step 2: Rodar** `npx vitest run src/test/cashSeries.test.ts` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** `buildCashSeries`. Datas em ISO local (mesmo `toIso` com fuso de `projectedCash.ts`).
- [ ] **Step 4: Rodar** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(financas): série do caixa dia a dia (realizado e previsto)`.

### Task 3: DRE do mês, categorias e notas

**Files:**
- Create: `src/modules/financas/lib/monthResult.ts`
- Test: `src/test/monthResult.test.ts`

**Interfaces:**
- Produces:
  - `export type ResultTx = { id: string; type: string; amount: number; status: string | null; card_id: string | null; date: string; description?: string | null; is_invoice_payment?: boolean | null; category_id?: string | null; categories?: { id: string; name: string } | { id: string; name: string }[] | null; is_installment?: boolean | null; is_recurring?: boolean | null }`
  - `export type MonthResult = { income: number; expense: number; result: number }`
  - `export const computeMonthResult = (txs: ResultTx[], opts: { todayIso: string; debtPaymentTxIds: Set<string> }): { realized: MonthResult; planned: MonthResult }`
  - `export const resultVariation = (current: number, previous: number): { improved: boolean; percent: number }` — a fórmula de hoje (`balanceVariation` do Dashboard).
  - `export const groupByCategory = (txs: ResultTx[], opts: { type: "expense" | "income"; situation: "done" | "pending"; debtPaymentTxIds: Set<string> }): SliceInput[]`
  - `export type MonthExtras = { installmentCount: number; installmentToPay: number; recurringCount: number; agendaIncome: number; agendaExpense: number }`
  - `export const summarizeMonthExtras = (txs: ResultTx[], scheduled: { type: string | null; amount: number | null; is_paid: boolean | null }[]): MonthExtras`

- [ ] **Step 1: Testes** (hoje `2026-12-16`):
  - `computeMonthResult`: receita paga 5.000 (`2026-12-05`), despesa paga 1.000 (`2026-12-10`), compra no cartão 200 com data `2026-12-28`, despesa pendente 300 (`2026-12-20`), pagamento de fatura 1.840 (`is_invoice_payment: true`), pagamento de dívida 500 (id em `debtPaymentTxIds`, pago) → `realized = { income: 5000, expense: 1000, result: 4000 }`, `planned = { income: 5000, expense: 1500, result: 3500 }`.
  - compra no cartão com data até hoje e status pendente conta em `realized`.
  - `resultVariation(110, 100)` → `{ improved: true, percent: 10 }`; `(0, 0)` → `percent 0`; `(50, 0)` → `percent 100`.
  - `groupByCategory`: despesas "pending" = status diferente de `paid`; receitas "pending" = status `pending`; pagamento de fatura e pagamento de dívida ficam fora; sem categoria agrupa em "Sem categoria".
  - `summarizeMonthExtras`: 3 parcelados (2 despesas não pagas de 100 e 150, 1 paga) → `installmentCount 3`, `installmentToPay 250`; 2 recorrentes → `recurringCount 2`; agenda com receita não paga 400, despesa não paga 90 e despesa paga 60 → `agendaIncome 400`, `agendaExpense 90`.
- [ ] **Step 2: Rodar** `npx vitest run src/test/monthResult.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar** com `isInvoicePayment` de `@/modules/financas/lib/invoicePayment` e `SliceInput` de `@/lib/categorySlices`.
- [ ] **Step 4: Rodar** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(financas): DRE do mês sem dívidas, categorias e notas do mês`.

### Task 4: A Visão geral nova

**Files:**
- Create: `src/modules/financas/hooks/useVisaoGeralData.ts`
- Create: `src/modules/financas/components/visao-geral/CaixaPanel.tsx`, `CashFlowChart.tsx`, `ResultadoPanel.tsx`, `ProximosDiasPanel.tsx`, `CategoriasPanel.tsx`, `CartoesPanel.tsx`, `InvestimentosPanel.tsx`
- Modify: `src/modules/financas/pages/Dashboard.tsx` (reescrita: controles + memos + blocos)
- Modify: `src/test/estrutura.test.ts` (lista de componentes e hooks do módulo)
- Test: `src/test/visaoGeral.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–3; `computeSpentByCard`, `getOpenInvoiceWindow`, `cardGradient`, `toCategorySlices`, `usageBarClass`, `useUpcomingDueDates` (`DueItem`), `useEnsureRecurrencesUpTo`.
- Produces: `useVisaoGeralData(userId: string | undefined, monthStart: Date, monthEnd: Date)` → `{ loading, transactions, previousTransactions, accounts, cards, cardCommitments, cardTransactions, cumulativePendingTxs, activeDebts, scheduledMonth, investments, paidMovements: PaidMovement[], debtPaymentTxIds: Set<string> }`. As consultas são as de hoje do `Dashboard.tsx`, com: `description` e `is_invoice_payment` no mês anterior; `color` nos cartões; `description` nas pendências; `name` nas dívidas; o movimento pago desde o início do mês com `id, date, description, investment_id` (fica só receita, despesa e transferência com `investment_id`); e `debt_payments.select("transaction_id")` com `transaction_id` não nulo.

Blocos (textos fixos do desenho):
- **Controles:** mês (anterior, nome, próximo, "Mês atual") à esquerda; "Adicionar" (`/transactions`), "Transferir" (`/transactions`), "Agendar" (`/schedule`), "Mais ações" (`/settings`) à direita.
- **CaixaPanel** `{ monthStart, monthEnd, today, totalBankBalance, accountCount, projection: ProjectedCashResult, series: CashSeriesDay[], loading }`: título "Caixa" + selo "DFC"; "Saldo atual" e `Soma de N conta(s) · hoje, DD/MM`. Mês atual ou futuro: `Previsto para DD/MM` (último dia do mês visto) com `projection.projected`, e embaixo `±R$ delta até o fim do mês · entra R$ X, sai R$ Y` (entra = receitas + resgates + dívidas a receber pendentes; sai = despesas + faturas + aportes + dívidas a pagar). Mês passado: `Saldo em DD/MM` com o `realized` do último dia. Gráfico "Fluxo de caixa · saldo de cada dia", legenda "Realizado" (linha cheia) e "Previsto" (tracejada), marca "Hoje" só no mês atual; dica do dia com o saldo e os `items` (nome e valor). Sem nenhum item no mês: "Sem movimentações no período".
- **CashFlowChart** `{ series, todayDay: number | null }`: Recharts `ComposedChart` com `Line` `realized` (cheia, `hsl(var(--data))`, área suave) e `Line` `projected` (`strokeDasharray`), `ReferenceLine` em `todayDay` com rótulo "Hoje", `Tooltip` próprio.
- **ResultadoPanel** `{ realized, planned, previous: MonthResult, monthKind: "past" | "current" | "future", previousMonthLabel: string, extras: MonthExtras }`: título "Resultado do mês" + selo "DRE"; `<table>` com cabeçalho vazio, "Até hoje" (só no mês atual; fora dele "Realizado"), "Previsto no mês" e o nome do mês anterior; linhas "Receitas", "(−) Despesas", "(=) Resultado" (resultado verde ou vermelho). Embaixo: `↗ P% melhor que <mês anterior>` / `↘ P% pior que <mês anterior>` (não aparece em mês futuro); `N compras parceladas · R$ X a pagar` (se N > 0); `N recorrentes no mês`; `Agenda do mês: R$ X a receber · R$ Y a pagar` (só se algum > 0); e "Compra no cartão conta no mês da compra. Pagar a fatura não é despesa: só tira dinheiro do caixa. Dívidas e empréstimos ficam só no caixa."
- **ProximosDiasPanel** `{ items: DueItem[] }`: "Próximos 7 dias", link "Agenda →" (`/schedule`), até 6 itens como hoje, vazio "Nada vencendo nos próximos dias".
- **CategoriasPanel** `{ transactions: ResultTx[], debtPaymentTxIds: Set<string>, loading }`: "Por categoria"; `SegmentedControl` "Despesas"/"Receitas"; outro com "Pago"/"A pagar" ou "Recebido"/"A receber"; rosca (top 5 + "Outros") com total e "TOTAL" no meio; lista com valor, % e barra; vazio "Sem despesas no período" / "Sem receitas no período".
- **CartoesPanel** `{ cards: CardOverview[], totalOverdue: { amount: number; count: number } }`, `CardOverview` = linha de `expensesByCard` de hoje + `color` + `openInvoice: { total, invoiceEnd, dueDate, daysToClose, daysToDue } | null`: "Cartões", "Ver todos →" (`/cards`), "Compras feitas após o fechamento entram na fatura seguinte". Por cartão: faixa com `cardGradient(color, brand)`, nome e bandeira, "Fatura aberta" (total do ciclo aberto), `Fecha DD/MM (em Nd)` e `Vence DD/MM (em Nd)` (amarelo se ≤ 7 dias), "Próximas faturas" (valor e quantidade, link `/cards/:id`, só se > 0), barra de uso, `Usado R$ X de R$ Y`, `Disponível R$ Z (P%)`, aviso de compras de ciclos passados com "Marcar como pagas →". Embaixo, "Reconciliação pendente" como hoje. Sem cartões: o `EmptyState` de hoje.
- **InvestimentosPanel** `{ totals: { invested, current, gain, gainPct, count }, patrimonio }`: faixa larga com "Valor atual" e a rentabilidade em %, "Investido", "Rentabilidade", "Patrimônio" ("Contas + investimentos"), `N ativo(s)`, "Ver todos →"; sem investimentos, o `EmptyState` de hoje.
- **Grade:** Caixa na largura toda; depois `lg:col-span-8` Resultado + `lg:col-span-4` Próximos 7 dias; `lg:col-span-5` Por categoria + `lg:col-span-7` Cartões; Investimentos na largura toda. No celular, um por linha nessa ordem.

- [ ] **Step 1: Testes** em `src/test/visaoGeral.test.tsx` (render com props, `MemoryRouter`):
  - `CaixaPanel` no mês atual mostra "Previsto para 31/12" e o previsto formatado; num mês passado mostra "Saldo em 30/11" e não mostra "Previsto para".
  - `CaixaPanel` com série sem itens mostra "Sem movimentações no período".
  - `ResultadoPanel` mostra a tabela com "Até hoje", "Previsto no mês" e "Novembro" no mês atual, "Realizado" num mês passado, e a linha da Agenda só quando há valor.
  - `CategoriasPanel`: clicar em "Receitas" mostra "Recebido" e "A receber".
  - Leitura do `Dashboard.tsx`: não tem `bg-brandDark`, "Resumo rápido", "Fluxo do período", `flowTab`; os blocos aparecem na ordem Caixa, Resultado, Próximos 7 dias, Por categoria, Cartões, Investimentos.
- [ ] **Step 2: Rodar** `npx vitest run src/test/visaoGeral.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implementar** o hook, os blocos e a tela. `Dashboard.tsx` fica com os controles, os memos (projeção, série, DRE do mês e do anterior, cartões, investimentos) e a grade.
- [ ] **Step 4: Rodar** o arquivo, `npm test`, `npx tsc --noEmit -p tsconfig.app.json` — Expected: PASS, sem erro de tipo.
- [ ] **Step 5: Commit** `feat(financas): Visão geral reorganizada (caixa, resultado, categorias, cartões)`.

### Task 5: Sino e conta no menu lateral; barra de cima só no celular

**Files:**
- Create: `src/lib/notificationLink.ts`, `src/components/layout/NotificationsMenu.tsx`, `src/components/layout/AccountMenu.tsx`
- Modify: `src/components/layout/AppLayout.tsx`, `src/hooks/useNotifications.ts` (o aviso da tela usa a regra)
- Test: `src/test/notificationLink.test.ts`, `src/test/appLayout.test.tsx`

**Interfaces:**
- Produces:
  - `export const GOAL_NOTIFICATION_KINDS = ["goal_done", "goal_90", "goal_50"] as const`
  - `export const notificationLink = (n: { kind: string; link_to: string | null }): string | null`
  - `NotificationsMenu` `{ items: NotificationRow[]; unreadCount: number; onRead: (id: string) => void; onReadAll: () => void }`; botão com `aria-label` "Notificações" (com `, N não lidas` quando houver).
  - `AccountMenu` `{ collapsed: boolean }`: avatar com as iniciais e o nome; menu "Perfil", "Configurações", "Sair".

- [ ] **Step 1: Testes**
  - `notificationLink`: `goal_done` com `/goals` → `/metas`; `goal_90` com `null` → `/metas`; `budget_over` com `/goals` → `/goals`; tipo qualquer com `/cards/x` → `/cards/x`; tipo qualquer com `null` → `null`.
  - `appLayout.test.tsx` (mocks de `useAuth`, `useNotifications`, `useEnsureNotificationsGenerated`, `useIsMobile`, cliente Supabase; rota `/dashboard`): no computador não há `banner`; o `h1` "Visão geral" tem a classe `sr-only`; dentro do `complementary` (menu lateral) há o botão "Notificações" e o botão da conta com o nome; abrir a conta mostra "Sair". No celular há `banner` com "Abrir menu", o `h1` visível e o botão "Notificações".
- [ ] **Step 2: Rodar** os dois arquivos — Expected: FAIL.
- [ ] **Step 3: Implementar.** No `AppLayout`: os hooks de aviso continuam ali e passam as props ao `NotificationsMenu`; no topo do menu lateral, logo + sino (recolhido: marca, sino e o botão de recolher, um embaixo do outro); no pé, `AccountMenu` abaixo de Configurações; a barra de cima só existe no celular (botão do menu, título no `h1`, sino); no computador o `h1` é `sr-only` e o conteúdo ocupa a altura toda. Clique num aviso e o "Ver" do aviso da tela usam `notificationLink`.
- [ ] **Step 4: Rodar** os arquivos e `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(flow): sino e conta no menu lateral; barra de cima só no celular`.

### Task 6: Orçamento em Finanças, Metas do ano no módulo Metas

**Files:**
- Move: `src/modules/financas/pages/Goals.tsx` → `src/modules/financas/pages/Budget.tsx` (`git mv`), tirando metas
- Create: `src/modules/metas/pages/Goals.tsx` (a parte de metas do arquivo de hoje)
- Modify: `src/App.tsx`, `src/components/layout/navigation.ts`, `src/components/GlobalSearch.tsx`, `supabase/functions/generate-notifications/index.ts` (linhas 548–552), `src/modules/financas/lib/budgetSticky.ts` (comentário)
- Modify tests: `estrutura.test.ts`, `navigation.test.ts`, `entityColorInserts.test.ts`, `migrationGoalsColunas.test.ts`, `usageBar.test.ts`
- Test: `src/test/metasModulo.test.ts`

**Interfaces:**
- Produces: `BudgetPage` (default de `Budget.tsx`) e `GoalsPage` (default de `src/modules/metas/pages/Goals.tsx`).

- [ ] **Step 1: Testes**
  - `metasModulo.test.ts`: `src/modules/metas/pages/Goals.tsx` existe, lê `from("goals")` e `from("goal_contributions")`, não lê `budgets` e não importa `@/modules/financas`; `Budget.tsx` não lê `goals` nem `goal_contributions` e não tem a escolha Orçamento/Metas; nenhum arquivo de `src/modules/<a>` importa `@/modules/<b>`; `App.tsx` liga `/goals` ao `Budget` e `/metas` ao `Goals` de Metas; `GlobalSearch` leva meta para `/metas`; na rotina de avisos, `goal_done`, `goal_90` e `goal_50` gravam `/metas` e os de orçamento continuam `/goals`.
  - `navigation.test.ts`: Finanças com `["Orçamento", "/goals"]`; Metas com `excecoes: { "Metas do ano": "pronto" }` (o tipo de `excecoes` passa a `number | "pronto"`); "Metas & Orçamento" ainda acha `/goals` pela busca.
  - Caminhos: `entityColorInserts` e `migrationGoalsColunas` → `src/modules/metas/pages/Goals.tsx`; `usageBar` → `Budget.tsx`; `estrutura` troca `Goals` por `Budget` em `TELAS` e na lista do `EmptyState`.
- [ ] **Step 2: Rodar** os arquivos — Expected: FAIL.
- [ ] **Step 3: Implementar.** `Budget.tsx`: sem `Tab`, estado, consultas, funções e diálogos de metas; `PageHeader` "Planeje limites por categoria e por grupo de categorias."; erro "Erro ao carregar o Orçamento". Metas: só metas e aportes, com o mesmo comportamento e os mesmos diálogos; `PageHeader` "Objetivos com valor, prazo e aportes." com o botão de nova meta. Mapa: `pronto("Orçamento", "/goals", PiggyBank, ["Metas & Orçamento"])` e `pronto("Metas do ano", "/metas", Flag)`.
- [ ] **Step 4: Rodar** os arquivos e `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(flow): Orçamento em Finanças e Metas do ano no espaço Metas`.

### Task 7: Importar CSV sai; documentação

**Files:**
- Delete: `src/modules/financas/pages/ImportCsv.tsx`
- Modify: `src/App.tsx`, `src/components/layout/navigation.ts`, `src/test/estrutura.test.ts`, `src/test/brandName.test.ts`, `src/test/navigation.test.ts`, `CLAUDE.md`, `docs/roteiro.md` (linha 61)

- [ ] **Step 1: Testes:** `estrutura` sem `ImportCsv` em `TELAS` e com `existsSync(".../ImportCsv.tsx") === false`; `App.tsx` sem `/import`; `navigation.test` sem "Importar CSV"; `brandName` sem o arquivo; "CLAUDE.md explica os módulos" pede `src/modules/metas/`.
- [ ] **Step 2: Rodar** — Expected: FAIL.
- [ ] **Step 3: Implementar.** Apagar a tela, a rota e a linha do mapa (e o ícone `FileDown` se sobrar). CLAUDE.md: módulos Finanças e Metas; `csv_imports` vai para os restos sem uso; `src/components/layout/` com o sino e a conta no menu lateral e a barra só no celular; a regra `notificationLink`. Roteiro: "Orçamento" em Finanças e as metas financeiras em Metas do ano.
- [ ] **Step 4: Rodar** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(flow): sem Importar CSV; CLAUDE.md e roteiro com Metas e Orçamento`.

### Task 8: Conferência

- [ ] `npm test`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` (sem erro novo além de 51/7), `npm run build`, `npm ci --dry-run`.
- [ ] `npm run dev` (banco real, sem salvar): Visão geral no mês atual, num mês passado e num futuro, em tela larga e estreita; o previsto do topo é o fim da linha; Orçamento e Metas do ano abrem com os dados de antes; sino e conta no menu; celular com a barra. Depois parar o servidor e matar o Vite órfão pelo PID.
- [ ] Enviar a branch e conferir a prévia da Vercel.
