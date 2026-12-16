# Fundação do código Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finanças em `src/modules/financas`, componentes base usados pelas telas, nada do Lovable sem uso, CLAUDE.md atualizado.

**Architecture:** Mudança de pastas sem mudar comportamento (imports reescritos por script, conferidos por tsc, testes e build); componentes base em `src/components/base` com teste próprio e testes-guarda que barram o jeito avulso; limpeza guardada por testes de estrutura.

**Tech Stack:** React 18 + TS + Vite 5, Tailwind 3.4, shadcn/Radix, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md`

## Global Constraints

- Nenhuma mudança de comportamento em Finanças: mesmos endereços, mesmos botões, mesmos dados.
- Textos da interface em pt-BR com acento; formato R$ 1.000,00 e DD/MM/AAAA.
- Cores só pelos tokens (regras do CLAUDE.md); `src/test/noHardcodedColors.test.ts` continua passando.
- Não commitar `AGENTS.md`. Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comando de teste de cada tarefa: `npx vitest run`; tipos: `npx tsc --noEmit -p tsconfig.app.json`; build: `npm run build`.
- Lint: nenhum erro novo (os 7 `no-explicit-any` de `GlobalSearch.tsx` já existem).

## Review Focus

1. Uma tela de Finanças quebrada pela mudança de pasta de um jeito que tsc e build não pegam (caminho em string, `vi.mock` com caminho velho, teste que lê arquivo pelo caminho antigo e passa por não achar nada).
2. `FinancasEmSegundoPlano` gerando recorrências mais vezes que antes (a cada navegação) ou antes do login.
3. Estado vazio e abas trocados perdendo ação: o botão "+ Novo ..." / "Limpar filtro", a contagem "(N)" no rótulo da aba, o filtro que a aba muda.
4. Publicação na Vercel: sem `bun.lockb`, `npm ci` precisa passar com o `package-lock.json` (sem pacote faltando ou sobrando).
5. Dependência removida que ainda era usada indiretamente (por um componente de `ui/` que ficou, ou pela config do Tailwind).

---

### Task 1: Limpeza do Lovable

**Files:**
- Delete: `bun.lockb`, `src/App.css`, `src/components/NavLink.tsx`, `src/test/example.test.ts`, `src/lib/dateUtils.ts`, `src/lib/errors.ts`, `src/lib/limits.ts`, `src/hooks/use-toast.ts`, e em `src/components/ui/`: accordion, alert, aspect-ratio, avatar, breadcrumb, carousel, collapsible, command, context-menu, drawer, form, hover-card, input-otp, menubar, navigation-menu, pagination, radio-group, resizable, scroll-area, separator, sheet, sidebar, slider, tabs, toast, toaster, toggle, toggle-group, use-toast
- Modify: `package.json` (+ `package-lock.json` via `npm uninstall`), `vite.config.ts`, `tailwind.config.ts`, `src/App.tsx`, `README.md`, `src/test/uiVariants.test.tsx`
- Test: `src/test/semLovable.test.ts` (novo)

**Interfaces:**
- Produces: `src/test/semLovable.test.ts`, que as tarefas seguintes não podem quebrar.

- [ ] **Step 1: Write the failing test** `src/test/semLovable.test.ts` (`// @vitest-environment node`), com:
  - `it("sem lovable-tagger, com o nome do Flow")`: `package.json` sem `lovable-tagger` e com `name === "flow"`, sem script `build:dev`; `vite.config.ts` sem `componentTagger`, sem `overlay: false`, sem `react-query`.
  - `it("arquivos do gerador e código morto saíram")`: `existsSync` falso para `bun.lockb`, `src/App.css`, `src/components/NavLink.tsx`, `src/test/example.test.ts`, `src/lib/dateUtils.ts`, `src/lib/errors.ts`, `src/lib/limits.ts`, `src/hooks/use-toast.ts`.
  - `it("todo componente de ui é usado fora de ui")`: para cada arquivo de `src/components/ui`, algum arquivo de `src` fora de `src/components/ui` e de `src/test` importa `@/components/ui/<nome>`.
  - `it("toda dependência é importada")`: para cada chave de `dependencies`, algum arquivo de `src` (ou `tailwind.config.ts`, `vite.config.ts`) importa `"<dep>"` ou `"<dep>/..."`; exceções anotadas: `date-fns` (o react-day-picker depende), `react-dom` conta pelo `main.tsx`.
  - `it("Tailwind só olha src")`: `tailwind.config.ts` com `content: ["./src/**/*.{ts,tsx}"]` e sem `accordion`.
  - `it("README fala do Flow")`: `README.md` começa com `# Flow` e não tem `Finance Family`.
- [ ] **Step 2: Run** `npx vitest run src/test/semLovable.test.ts` — Expected: FAIL nos 6.
- [ ] **Step 3: Implement**: apagar os arquivos; `npm uninstall lovable-tagger @hookform/resolvers @radix-ui/react-accordion @radix-ui/react-aspect-ratio @radix-ui/react-avatar @radix-ui/react-collapsible @radix-ui/react-context-menu @radix-ui/react-hover-card @radix-ui/react-menubar @radix-ui/react-navigation-menu @radix-ui/react-radio-group @radix-ui/react-scroll-area @radix-ui/react-separator @radix-ui/react-slider @radix-ui/react-tabs @radix-ui/react-toast @radix-ui/react-toggle @radix-ui/react-toggle-group @tanstack/react-query cmdk embla-carousel-react input-otp react-hook-form react-resizable-panels vaul` (conferir antes, com grep, que cada um só era usado pelos arquivos apagados); `name: "flow"` e sem `build:dev`; `vite.config.ts` sem tagger, sem `hmr`, `dedupe` só com os 4 do React; `App.tsx` sem `QueryClientProvider` nem o `<Toaster />` do Radix (fica o `Sonner`); `tailwind.config.ts` com o `content` só de `src` e sem as animações do accordion; README curto do Flow; `uiVariants.test.tsx` sem a linha que lia `toast.tsx`.
- [ ] **Step 4: Run** `npx vitest run`, tsc e `npm run build` — Expected: tudo passa. `npm ci --dry-run` sem erro.
- [ ] **Step 5: Commit** `chore(flow): limpa o que sobrou do Lovable`.

### Task 2: Finanças em `src/modules/financas`

**Files:**
- Move (git mv) para `src/modules/financas/pages/`: Dashboard, Transactions, Cards, CardInvoiceDetail, Investments, Debts, DebtDetail, Schedule, Goals, Reports, Tools, ImportCsv (`.tsx`).
- Move para `src/modules/financas/components/`: InvestmentMovementDialog, PlannedItemDialog, SchedulePlannedDialog, TagsInput.
- Move para `src/modules/financas/lib/`: budgetSticky, cardColors, cardCycle, cardSpent, csvExport, debtCounterpart, generateRecurrences, invest, invoicePayment, plannedItems, projectedCash.
- Move para `src/modules/financas/hooks/`: useEnsureRecurrencesGenerated, useEnsureRecurrencesUpTo, useUpcomingDueDates.
- Move `src/components/PageSkeleton.tsx` → `src/components/base/PageSkeleton.tsx`.
- Create: `src/modules/financas/FinancasEmSegundoPlano.tsx`
- Modify: todos os imports em `src/**` e `src/test/**`; `src/App.tsx`; `src/components/layout/AppLayout.tsx`; caminhos lidos pelos testes; `src/test/noHardcodedColors.test.ts`.
- Test: `src/test/estrutura.test.ts` (novo)

**Interfaces:**
- Consumes: Task 1 (arquivos apagados não são movidos).
- Produces: caminhos `@/modules/financas/{pages,components,lib,hooks}/<Nome>`, `@/components/base/PageSkeleton`; `export const FinancasEmSegundoPlano: () => null`.

- [ ] **Step 1: Write the failing test** `src/test/estrutura.test.ts` (`// @vitest-environment node`):
  - `it("telas de Finanças ficam no módulo")`: os 12 arquivos existem em `src/modules/financas/pages`; `readdirSync("src/pages")` é exatamente `["EmBreve.tsx", "Index.tsx", "Login.tsx", "NotFound.tsx", "Settings.tsx"]`.
  - `it("libs, hooks e componentes de Finanças ficam no módulo")`: os arquivos listados acima existem nas pastas do módulo e não em `src/lib`, `src/hooks`, `src/components`.
  - `it("o compartilhado não importa módulo")`: nenhum arquivo em `src/components`, `src/lib`, `src/hooks`, `src/contexts`, `src/integrations` contém `@/modules/`.
  - `it("recorrências rodam pelo módulo, não pelo layout")`: `AppLayout.tsx` não contém `useEnsureRecurrencesGenerated`; `App.tsx` contém `<FinancasEmSegundoPlano />`.
  - `it("o teste de cores olha os módulos")`: `noHardcodedColors.test.ts` contém `walk("src/modules")`.
  E um teste de comportamento em `src/test/financasEmSegundoPlano.test.tsx`: com `vi.mock("@/modules/financas/hooks/useEnsureRecurrencesGenerated")`, renderizar `<FinancasEmSegundoPlano />` chama o hook uma vez e não renderiza nada (`container` vazio).
- [ ] **Step 2: Run** `npx vitest run src/test/estrutura.test.ts src/test/financasEmSegundoPlano.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement**: `git mv` de cada arquivo; script de reescrita de imports (mapa caminho antigo → novo, para `@/pages/`, `./pages/`, `@/lib/`, `@/hooks/`, `@/components/`) aplicado em `src/**/*.{ts,tsx}`; caminhos em `readFileSync` dos testes; `FinancasEmSegundoPlano` chama `useEnsureRecurrencesGenerated()` e retorna `null`; `App.tsx` monta `<ProtectedRoute><FinancasEmSegundoPlano /><AppLayout /></ProtectedRoute>`; `AppLayout` sem a chamada; `noHardcodedColors` passa a incluir `walk("src/modules")` menos arquivos em pastas `lib`.
- [ ] **Step 4: Run** `npx vitest run`, tsc, build, `npx eslint src` (só os 7 erros antigos) — Expected: tudo passa.
- [ ] **Step 5: Commit** `refactor(flow): Finanças vira o primeiro módulo`.

### Task 3: Componentes base e as telas usando

**Files:**
- Create: `src/components/base/PageHeader.tsx`, `src/components/base/EmptyState.tsx`, `src/components/base/SegmentedControl.tsx`
- Modify: telas de `src/modules/financas/pages/` (Goals, Tools, Reports, ImportCsv, DebtDetail, Transactions, Investments, Cards, Debts, Dashboard, CardInvoiceDetail, Schedule), `src/pages/Settings.tsx`, `src/pages/EmBreve.tsx`
- Test: `src/test/componentesBase.test.tsx` (novo), `src/test/estrutura.test.ts` (acrescenta guardas)

**Interfaces:**
- Consumes: caminhos da Task 2.
- Produces:
  - `PageHeader({ title?: string; description?: ReactNode; actions?: ReactNode; children?: ReactNode })` — `title` vira `h2`; `children` fica embaixo (abas, filtros).
  - `EmptyState({ icon: LucideIcon; title: string; description?: ReactNode; action?: ReactNode; compact?: boolean })`.
  - `SegmentedControl<T extends string>({ value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: "sm" | "md"; "aria-label"?: string; className?: string })` — botões com `aria-pressed`.

- [ ] **Step 1: Write the failing tests** em `componentesBase.test.tsx`:
  - `PageHeader` com título, descrição e ação: `getByRole("heading", { level: 2, name })`, texto da descrição, botão da ação; sem título não há heading.
  - `EmptyState`: título, descrição e ação renderizados; `compact` muda a classe de tamanho (`min-h-[300px]` só no grande).
  - `SegmentedControl`: o ativo tem `aria-pressed="true"` e a classe `bg-white/10`; clicar noutro chama `onChange` com o valor; `size="sm"` usa `text-xs`.
  E em `estrutura.test.ts`:
  - `it("telas de módulo não repetem o h1 do cabeçalho")`: nenhum arquivo em `src/modules/*/pages` contém `<h1`; `src/pages/Settings.tsx` e `src/pages/EmBreve.tsx` também não.
  - `it("abas em pílula só pelo SegmentedControl")`: nenhum arquivo de `src/modules` e `src/pages` contém `bg-white/[0.04] p-1`.
  - `it("lista vazia pelo EmptyState")`: nenhum arquivo de `src/modules` contém `placeholder-icon` nem `SectionEmpty`; Transactions, Investments, Cards, Debts e Goals importam `@/components/base/EmptyState`.
- [ ] **Step 2: Run** `npx vitest run src/test/componentesBase.test.tsx src/test/estrutura.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** os 3 componentes (classes do design system, como no spec) e trocar nas telas: cabeçalhos com `h1` → `PageHeader` (sem repetir o título, exceto DebtDetail com o nome da dívida); trilhos de abas → `SegmentedControl` mantendo rótulos e contagens; listas vazias e seções vazias soltas → `EmptyState` mantendo textos e botões; EmBreve com `h2`.
- [ ] **Step 4: Run** `npx vitest run`, tsc, build, eslint — Expected: passa. Conferir no navegador Metas & Orçamento (abas), Investimentos vazio filtrado e Ferramentas.
- [ ] **Step 5: Commit** `feat(flow): componentes base nas telas de Finanças`.

### Task 4: CLAUDE.md e roteiro

**Files:**
- Modify: `CLAUDE.md`, `docs/roteiro.md`, `docs/superpowers/specs/2026-12-16-flow-mapa-design.md` (próximas entregas)
- Test: `src/test/estrutura.test.ts` (acrescenta)

- [ ] **Step 1: Write the failing test** `it("CLAUDE.md explica os módulos")`: contém `src/modules/`, `src/components/base/`, `PageHeader`, `EmptyState`, `SegmentedControl`, `@/modules/`, e `src/modules/financas/lib/cardColors.ts` (não `src/lib/cardColors.ts`); não contém `` `src/pages/` — uma página por rota ``.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**: seção Arquitetura nova (pastas, regra de dependência, como nasce um módulo, componentes base); referência ao cardColors; roteiro: lista, quadro e painel de detalhes passam para a Fase 1; spec do mapa: entrega 2 feita.
- [ ] **Step 4: Run** `npx vitest run` — Expected: passa.
- [ ] **Step 5: Commit** `docs(flow): CLAUDE.md com os módulos e os componentes base`.
