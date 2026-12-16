# Transações reorganizada: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar a tela de Transações (lista, Planejadas e formulário) como na proposta aprovada, sem tirar nenhuma ação nem mudar o que se grava.

**Architecture:** `Transactions.tsx` continua dono do estado, da carga e de salvar/excluir. A lista vira três componentes do módulo (filtros, resumo, tabela) e a aba Planejadas um quarto; as regras novas (divisão das parcelas, textos de ajuda, sufixo da parcela, quarto número do resumo) ficam em `lib/transacoes.ts`, testadas. O formulário é reescrito no próprio arquivo, com a mesma lógica de salvar.

**Tech Stack:** React 18 + TypeScript, Tailwind 4, shadcn/Radix, lucide-react, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-flow-financas-transacoes-design.md`

## Global Constraints

- Português do Brasil com acentos em todo texto de tela; R$ no formato 1.000,00; datas DD/MM ou DD/MM/AAAA.
- Cores só por tokens (`text-success`, `text-destructive`, `text-warning`, `text-faint`, `bg-white/4`...): `src/test/noHardcodedColors.test.ts` barra hex, paletas do Tailwind e `primary`/`accent` como cor de dado. Ciano (`data`/`info`) não é usado nesta tela.
- Pílulas pelo `SegmentedControl` (`@/components/base/SegmentedControl`); painéis com `glass-card rounded-xl`.
- Nada muda no banco nem nas colunas gravadas. Compras no cartão seguem sempre pendentes; data futura força pendente.
- Testes rodam com `npx vitest run <arquivo>`; a suíte com `npm test`.

## Review Focus

- Mês passado e mês futuro: o quarto número do resumo ("Saldo atual" no passado, "Saldo previsto em DD/MM" nos outros).
- Filtros ativos: o resumo segue a lista filtrada; o menu mostra o valor escolhido.
- Transferência aparece com as duas pernas, como hoje, em cinza claro e sem botão de pagar quando paga.
- Descrição longa e tela estreita: a tabela rola para o lado sem quebrar o valor e o selo.
- Editar uma parcela, uma recorrente e uma transferência continua mostrando as caixas de hoje.

---

### Task 1: Regras da tela em `lib/transacoes.ts`

**Files:**
- Create: `src/modules/financas/lib/transacoes.ts`
- Modify: `src/modules/financas/pages/Transactions.tsx` (o `persist` usa `splitInstallments`)
- Test: `src/test/transacoes.test.ts`

**Interfaces:**
- Produces:
  - `splitInstallments(totalCents: number, count: number, firstDateIso: string): { amountCents: number; date: string }[]` (a mesma divisão de hoje: centavos que sobram vão para as primeiras; mesmo dia nos meses seguintes, com o último dia quando o mês é menor).
  - `installmentHint(totalCents: number, count: number, firstDateIso: string): string`
  - `recurrenceHint(type: "weekly" | "monthly" | "yearly", dateIso: string): string`
  - `splitInstallmentSuffix(description: string): { name: string; suffix: string | null }`
  - `saldoDoFim(input: { monthEnd: Date; today: Date; projected: number; bankBalance: number }): { label: string; value: number; showToday: boolean }`

- [ ] **Step 1: testes que falham**

```ts
expect(splitInstallments(10000, 3, "2026-12-16").map((p) => p.amountCents)).toEqual([3334, 3333, 3333]);
expect(splitInstallments(10000, 3, "2027-01-31").map((p) => p.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
expect(splitInstallments(5000, 2, "2026-12-10").map((p) => p.date)).toEqual(["2026-12-10", "2027-01-10"]);
expect(installmentHint(120000, 10, "2026-12-16")).toBe("10× de R$ 120,00 · a primeira em dez/2026, a última em set/2027");
expect(installmentHint(10000, 3, "2026-12-16")).toBe("3× de cerca de R$ 33,33 · a primeira em dez/2026, a última em fev/2027");
expect(recurrenceHint("monthly", "2026-12-16")).toBe("Cria as próximas sozinho, todo dia 16, até você encerrar.");
expect(recurrenceHint("weekly", "2026-12-16")).toBe("Cria as próximas sozinho, toda semana, até você encerrar.");
expect(recurrenceHint("yearly", "2026-12-16")).toBe("Cria as próximas sozinho, todo ano em 16/12, até você encerrar.");
expect(splitInstallmentSuffix("Notebook (3/10)")).toEqual({ name: "Notebook", suffix: "(3/10)" });
expect(splitInstallmentSuffix("Mercado")).toEqual({ name: "Mercado", suffix: null });
// mês atual e futuro: previsto no fim do mês; mês passado: saldo de hoje
expect(saldoDoFim({ monthEnd: new Date(2026, 11, 31), today: new Date(2026, 11, 16), projected: 9215.1, bankBalance: 12480.35 }))
  .toEqual({ label: "Saldo previsto em 31/12", value: 9215.1, showToday: true });
expect(saldoDoFim({ monthEnd: new Date(2026, 10, 30), today: new Date(2026, 11, 16), projected: 1, bankBalance: 12480.35 }))
  .toEqual({ label: "Saldo atual", value: 12480.35, showToday: false });
```

- [ ] **Step 2:** `npx vitest run src/test/transacoes.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar; no `persist`, trocar o laço das parcelas por `splitInstallments` (mesmo `status`, `description` com "(i/N)", grupo e colunas).
- [ ] **Step 4:** o teste passa; `npm test` verde.
- [ ] **Step 5:** commit `feat(financas): regras da tela de Transações em lib`.

### Task 2: Lista: filtros, resumo e tabela

**Files:**
- Create: `src/modules/financas/components/transacoes/TransacoesFiltros.tsx`, `TransacoesResumo.tsx`, `TransacoesTabela.tsx`
- Modify: `src/modules/financas/pages/Transactions.tsx` (topo, lista; carrega `debt_payments.transaction_id`; totais por `computeMonthResult(filtered, ...).planned`)
- Test: `src/test/transacoesTela.test.tsx`

**Interfaces:**
- Consumes: `saldoDoFim`, `splitInstallmentSuffix` (Task 1); `computeMonthResult` (`lib/monthResult.ts`).
- Produces:
  - `TransacoesResumo({ income, expense, result, saldo: { label, value, showToday }, bankBalance, filtered: boolean })`
  - `TransacoesTabela({ rows, total, startIndex, endIndex, page, pageCount, onPage, onOpen, onEdit, onPay, onDelete })` com `rows: TransactionRow[]` (tipo exportado de `lib/transacoes.ts`) e o status calculado pela mesma regra de hoje (`computedStatus` exportado de `lib/transacoes.ts`).
  - `TransacoesFiltros({ month, onMonth, type, onType, status, onStatus, category, onCategory, account, onAccount, card, onCard, categories, accounts, cards })`

- [ ] **Step 1: testes que falham** (render com `MemoryRouter`):
  - resumo: mostra "Receitas", "Despesas", "Resultado do mês" com `R$ 9.400,00`, `R$ 10.524,65`, `-R$ 1.124,65` (este com `text-destructive`); "Saldo previsto em 31/12" e "hoje R$ 12.480,35"; com `showToday: false` não mostra "hoje"; com `filtered` mostra "Com filtros".
  - tabela: compra no cartão pendente tem "Pendente" e não tem botão "Marcar … como paga"; conta de luz vencida tem "Atrasado" e o botão; "Notebook (3/10)" aparece com o nome e um "(3/10)" só; pagamento de fatura mostra "Pagamento de fatura" e o valor sem "−"; aporte mostra o link "Investimento" para `/investments`; receita com "+R$ 700,00" em `text-success`; "Mostrando 1–20 de 86".
- [ ] **Step 2:** `npx vitest run src/test/transacoesTela.test.tsx` → FAIL.
- [ ] **Step 3:** implementar os três componentes como no desenho e ligá-los na tela (aba Transações). Menus de filtro: `Select` com o `SelectValue` mostrando o nome do filtro quando o valor é "all".
- [ ] **Step 4:** testes verdes; `npm test`, `npm run lint`.
- [ ] **Step 5:** commit `feat(financas): lista de Transações enxuta`.

### Task 3: Planejadas

**Files:**
- Create: `src/modules/financas/components/transacoes/PlanejadasView.tsx`
- Modify: `src/modules/financas/pages/Transactions.tsx`
- Test: `src/test/transacoesTela.test.tsx`

**Interfaces:**
- Consumes: `PlannedItemRow`, `priorityLabel` (`lib/plannedItems.ts`).
- Produces: `PlanejadasView({ items, onSchedule, onEdit, onDelete })` com o filtro e a ordem como estado interno.

- [ ] **Step 1: teste que falha:** com 4 itens (3 despesas, 1 receita), mostra "Despesas planejadas" R$ 14.100,00, "Saldo planejado" `-R$ 12.300,00`, "Próximo alvo" com o nome; "Sem data" na linha sem data; filtrar "Receitas" deixa só a receita; botão "Agendar" chama `onSchedule` com o item. Sem itens: o estado vazio de hoje.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar (texto de ajuda do desenho; prioridade Baixa cinza).
- [ ] **Step 4:** verde; `npm test`.
- [ ] **Step 5:** commit `feat(financas): Planejadas reorganizada`.

### Task 4: Formulário

**Files:**
- Modify: `src/modules/financas/pages/Transactions.tsx` (só o JSX do diálogo e o estado "Quando"/"Pagar com")
- Test: `src/test/transacoesTela.test.tsx` (texto do código, como o resto da suíte faz para telas que dependem do Supabase)

**Interfaces:**
- Consumes: `installmentHint`, `recurrenceHint` (Task 1).
- "Quando" (`"once" | "repeat" | "installments"`) e "Pagar com" (`"account" | "card"`) são derivados de `isRecurring`/`isInstallment` e de `cardId`, sem estado novo gravado.

- [ ] **Step 1: teste que falha:** o arquivo da tela contém "Pagar com", "Uma vez", "Repete", "Parcelado", "Na fatura.", e não contém mais `Switch checked={isRecurring}` nem `Switch checked={isInstallment}`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** reescrever o diálogo na ordem do desenho; manter as caixas de edição (parcela, recorrência, transferência) e o "Excluir".
- [ ] **Step 4:** verde; `npm test`, `npm run lint`, `npm run build`.
- [ ] **Step 5:** commit `feat(financas): formulário de transação reorganizado`.

### Task 5: Conferir na tela

- [ ] `npm run dev` e abrir `/transactions` (o login é do Lucas; banco real: não salvar nada).
- [ ] Mês atual, mês passado e mês futuro; um filtro de cada; passar o mouse numa linha; abrir Nova transação nos três tipos e nos três "Quando"; abrir a edição de uma parcela e de uma recorrente (sem salvar); aba Planejadas; largura de celular.
- [ ] Parar o Vite que eu subi (pelo PID, conferindo o comando).
