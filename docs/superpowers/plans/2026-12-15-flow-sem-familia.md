# Flow sem família, etapa 1: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o app deixa de conhecer a família (sem SetupFamily, sem tela Família, sem `family_id` no código, sem
lançamento vinculado, sem cadastro) e o banco só afrouxa (`family_id` opcional, sem apagamento em cascata), sem
perder dado.

**Architecture:** o trabalho do app vai tela por tela num branch, com um teste-guarda que começa por uma lista de
arquivos "limpos" e termina varrendo `src/` inteiro. A segurança já é por usuário (RLS), então cada `family?.id`
vira `user?.id` e cada insert perde `family_id`. O banco muda por uma migration única, escrita a partir de um
diagnóstico de leitura que o Lucas roda no SQL Editor; o branch só entra na `main` depois da migration aplicada e
da conferência do Lucas.

**Tech Stack:** React 18, TypeScript, Vite 5, Supabase (Postgres, RLS, RPCs `security definer`), Vitest 3 (jsdom;
testes de arquivo com `// @vitest-environment node`).

**Spec:** `docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md`

## Global Constraints

- Todo o trabalho fica no branch `flow-sem-familia`, criado da `main`. Push só do branch; nada vai para a `main`
  antes da Task 10 (o push na `main` publica).
- Em `src/` (fora de `src/test/`) não pode sobrar `family_id`, `familyId`, `useFamily`, `FamilyContext`,
  `ensureFamily`, `hasFamilyAccess`, `/setup-family`, `/family` nem `/register`.
- Inserts não mandam `family_id`; selects não pedem `family_id`; tipos de linha não têm `family_id`.
- Onde a tela esperava `family?.id` para carregar ou salvar, passa a esperar `user?.id` de `useAuth()`. Dependências
  de efeito trocam `family?.id` por `user?.id`.
- Usuário ausente na hora de salvar: `requireUser` mostra "Sessão não carregada. Recarregue a página e tente
  novamente." (mesmo tom da mensagem de família de hoje).
- Nenhuma migration apaga linha, tabela ou coluna, e nenhuma etapa apaga linha de `families`.
- `linked_user_id` e `linked_pair_id` ficam no banco, intocados; o app só deixa de lê-los.
- Edge functions não mudam.
- Design system do CLAUDE.md vale para qualquer tela mexida; textos em pt-BR com acento.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. `AGENTS.md` não entra em commit.
- Fim de cada task: `npx vitest run` e `npx tsc --noEmit -p tsconfig.app.json` limpos. Na Task 8 e na Task 10,
  também `npm run lint` (no máximo 65 problemas; ele sai com erro por causa dos 53 de antes, então roda à parte) e
  `npm run build`.

## Decisões deste plano (além das do spec)

- A coluna "Membro" e o filtro "Membro" da lista de Transações saem: vinham de `useFamily().members`, que deixa
  de existir; num sistema de uma pessoa mostrariam sempre o Lucas.
- O selo "Membro da família" do card de dívida sai; a dívida antiga mostra só o nome gravado.
- `generateRecurrencesForFamily` vira `generateRecurrencesForUser` (perde o parâmetro de família).
- O diagnóstico é uma consulta só (o SQL Editor mostra só o último resultado), com linhas `secao, nome, detalhe`.
- A migration recebe um revisor próprio antes de o Lucas aplicar (é a parte que pode perder dado).

## Review Focus

- **Lançamento antigo vinculado (com `linked_pair_id`)**: editar e apagar tratam como lançamento comum; o diálogo de
  apagar não oferece "nos dois membros" e nenhuma RPC de vínculo é chamada. Teste na Task 4.
- **Dívida antiga de "Membro da família"**: lista e detalhe mostram o nome gravado; editar abre como "Pessoa" com
  esse nome e salvar passa na validação. Testes na Task 7.
- **Pagar fatura com a versão nova de `pay_card_invoice`**: a chamada sem `p_family_id` precisa casar só com a
  função nova (a antiga exige `p_family_id`, sem default); se a antiga tiver default nele, o PostgREST acusa
  ambiguidade. Teste da assinatura na Task 9; pagar e desfazer na conferência da Task 10.
- **Migration em banco real**: remove as chaves para `families` das tabelas do esquema-base também; não mexe em
  `families`/`family_members`; aborta com mensagem clara se houver orçamento duplicado; é atômica. Teste estático
  na Task 9, revisor próprio e diagnóstico repetido.
- **Entrada no app de conta sem `profiles.family_id`**: login vai direto ao Dashboard, sem laço de redirecionamento;
  sem usuário vai a `/login`. Teste de rota na Task 8.

---

### Task 1: Branch e diagnóstico de leitura

**Files:**
- Create: `supabase/diagnostics/2026-12-15-familia.sql`
- Test: `src/test/diagnosticoFamilia.test.ts`

**Interfaces:**
- Produces: o arquivo de diagnóstico que o Lucas roda na parada A e de novo depois da migration (Task 9).

- [ ] **Step 1: Criar o branch**

Run: `git switch -c flow-sem-familia`
Expected: `Switched to a new branch 'flow-sem-familia'`

- [ ] **Step 2: Escrever o teste**

```ts
// @vitest-environment node
import { readFileSync } from "node:fs";

const sql = () => readFileSync("supabase/diagnostics/2026-12-15-familia.sql", "utf8").replace(/--.*$/gm, "");

it("o diagnóstico é uma consulta só", () => {
  expect(sql().split(";").filter((s) => s.trim()).length).toBe(1);
});
it("o diagnóstico só lê", () => {
  expect(sql()).not.toMatch(/^\s*(insert|update|delete|alter|drop|create|truncate|grant|revoke)\b/im);
  expect(sql()).not.toMatch(/\bdo\s+\$/i);
});
it.each(["coluna_family_id", "fk", "unicidade", "funcao", "gatilho", "politica", "orcamento_duplicado", "contagem"])(
  "o diagnóstico tem a seção %s", (s) => expect(sql()).toContain(`'${s}'`));
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run src/test/diagnosticoFamilia.test.ts`
Expected: FAIL com `ENOENT` (arquivo não existe).

- [ ] **Step 4: Escrever o diagnóstico**

Um `select secao, nome, detalhe from (... union all ...) d order by secao, nome;` com estas seções:

| secao | nome | detalhe |
|---|---|---|
| `coluna_family_id` | tabela de `public` (só `BASE TABLE`) com coluna `family_id` | `obrigatoria` ou `opcional` |
| `fk` | `tabela.constraint` de toda FK com `confrelid` em `families` ou `family_members` | `pg_get_constraintdef` (mostra o `on delete`) |
| `unicidade` | nome do índice único (inclui os de constraint) que tem `family_id` | `pg_get_indexdef` |
| `funcao` | `proname(argumentos)` de toda função de `public` (`prokind = 'f'`) cujo código ou argumentos citam `family`, mais `pay_card_invoice` e `undo_card_invoice_payment` sempre | `pg_get_functiondef` |
| `gatilho` | `tabela.gatilho` (não internos) que chamam uma dessas funções | `pg_get_triggerdef` |
| `politica` | `tabela.politica` de `pg_policies` com `qual` ou `with_check` citando `family` | comando, `using` e `with check` |
| `orcamento_duplicado` | `user_id/category_id/month/year` com mais de uma linha em `budgets` | ids, `family_id` e `amount` de cada linha |
| `contagem` | cada tabela-base de `public`, mais `especial:usuarios` (`auth.users`), `especial:familias`, `especial:membros`, `especial:transacoes_vinculadas` (`linked_user_id is not null`), `especial:dividas_de_membro` (`counterpart_type = 'family_member'`) | o número |

A contagem por tabela numa consulta só usa `query_to_xml(format('select count(*) as c from public.%I', tabela),
false, true, '')` e lê `c` com `xpath`. Nenhuma string literal com `;`.

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/test/diagnosticoFamilia.test.ts`
Expected: PASS (10 testes).

- [ ] **Step 6: Commit e push do branch**

```bash
git add supabase/diagnostics/2026-12-15-familia.sql src/test/diagnosticoFamilia.test.ts
git commit -m "chore(db): diagnostico de familia (so leitura)"
git push -u origin flow-sem-familia
```

---

### Task 2: Guarda de usuário e recorrências por usuário

**Files:**
- Create: `src/lib/authGuard.ts`
- Modify: `src/lib/generateRecurrences.ts`, `src/hooks/useEnsureRecurrencesGenerated.ts`,
  `src/hooks/useEnsureRecurrencesUpTo.ts`, `src/hooks/useUpcomingDueDates.ts`; chamadas em
  `src/components/layout/AppLayout.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Transactions.tsx`
- Test: `src/test/authGuard.test.ts`, `src/test/generateRecurrences.test.ts`, `src/test/noFamily.test.ts`

**Interfaces:**
- Produces:
  - `requireUser(userId: string | null | undefined): { userId: string } | null` em `src/lib/authGuard.ts`
  - `generateRecurrencesForUser(authUserId: string, targetEndIso?: string | null): Promise<{ created: number }>`
  - `useEnsureRecurrencesGenerated(): void` (usa `useAuth().user`)
  - `useEnsureRecurrencesUpTo(targetDate)`: assinatura igual, cache por `user.id`
  - `invalidateRecurrenceHorizon(userId: string): void`
  - `useUpcomingDueDates(userId: string | null | undefined)`
  - `src/test/noFamily.test.ts` com a lista `CLEAN` que as Tasks 3 a 7 aumentam e a Task 8 troca por `src/` inteiro

- [ ] **Step 1: Escrever os testes**

`src/test/authGuard.test.ts` (mock de `@/components/ui/sonner` com `toast.error = vi.fn()`):
- `requireUser(null)`, `requireUser(undefined)` e `requireUser("")` devolvem `null` e chamam `toast.error` com
  `"Sessão não carregada. Recarregue a página e tente novamente."`
- `requireUser("u1")` devolve `{ userId: "u1" }` e não chama `toast.error`.

`src/test/generateRecurrences.test.ts`: mock de `@/integrations/supabase/client` com um `from()` falso, encadeável
(`select`/`eq`/`is`/`or`/`order`/`limit` devolvem o próprio construtor, que é "thenable"): a 1ª consulta a
`transactions` devolve um pai mensal com `date` = hoje, `linked_user_id: "outro"`, `linked_pair_id: "p1"`; a 2ª
devolve `[]`; `upsert` guarda as linhas e devolve `{ error: null }`; `rpc` é `vi.fn()`.
- `"pai vinculado gera ocorrências como qualquer pai"`: `generateRecurrencesForUser("eu")` → `rpc` não chamado,
  `upsert` chamado, toda linha com `user_id === "eu"` e `recurrence_parent_id` do pai.
- `"ocorrência e consulta sem family_id"`: nenhuma linha do `upsert` tem a chave `family_id`; o texto passado ao
  1º `select` não contém `family_id` nem `linked_`.

`src/test/noFamily.test.ts`:

```ts
// @vitest-environment node
import { readFileSync } from "node:fs";

const FORBIDDEN = /family_id|familyId|useFamily|FamilyContext|ensureFamily|hasFamilyAccess|\/setup-family|\/family\b|\/register\b/;
const CLEAN = [
  "src/lib/authGuard.ts",
  "src/lib/generateRecurrences.ts",
  "src/hooks/useEnsureRecurrencesGenerated.ts",
  "src/hooks/useEnsureRecurrencesUpTo.ts",
  "src/hooks/useUpcomingDueDates.ts",
];
it.each(CLEAN)("%s não conhece família", (f) => expect(readFileSync(f, "utf8")).not.toMatch(FORBIDDEN));
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/test/authGuard.test.ts src/test/generateRecurrences.test.ts src/test/noFamily.test.ts`
Expected: FAIL (`authGuard` não existe, `generateRecurrencesForUser` não exportado, arquivos com `family`).

- [ ] **Step 3: Implementar**

- `authGuard.ts`: `requireUser` como na interface.
- `generateRecurrences.ts`: `Parent` sem `family_id`, `linked_user_id`, `linked_pair_id`; o `select` sem essas
  colunas; o ramo de pai vinculado sai (todo pai segue o mesmo caminho, como a edge function); a linha inserida
  sem `family_id`; comentário do topo sem a parte de vínculo.
- Hooks como na interface; o comentário de `useUpcomingDueDates` sobre `family_id` sai.
- Chamadas: `AppLayout` → `useEnsureRecurrencesGenerated()`; `Dashboard` → `useUpcomingDueDates(user?.id)`;
  `Transactions` → `generateRecurrencesForUser(user.id, ...)` e `invalidateRecurrenceHorizon(user.id)`, com a
  condição em `user?.id`. O resto dessas telas fica para as tasks delas.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json`
Expected: tudo verde, `tsc` sem saída.

- [ ] **Step 5: Commit e push**

```bash
git add src/lib/authGuard.ts src/lib/generateRecurrences.ts src/hooks src/components/layout/AppLayout.tsx src/pages/Dashboard.tsx src/pages/Transactions.tsx src/test/authGuard.test.ts src/test/generateRecurrences.test.ts src/test/noFamily.test.ts
git commit -m "refactor(flow): recorrencias e guarda por usuario, sem familia"
git push
```

---

### Task 3: Itens planejados e busca

**Files:**
- Modify: `src/lib/plannedItems.ts`, `src/components/PlannedItemDialog.tsx`, `src/components/SchedulePlannedDialog.tsx`,
  `src/components/GlobalSearch.tsx`
- Test: `src/test/noFamily.test.ts`

**Interfaces:**
- Consumes: `requireUser` (Task 2).
- Produces:
  - `schedulePlannedTransaction(item, date, options: { userId: string | null | undefined; accountIdOverride?: string | null })`
  - `schedulePlannedInvestment(item, date, options: { userId: string | null | undefined; investmentType?: string })`
  - `PlannedItemRow` sem `family_id`

- [ ] **Step 1: Pôr os 4 arquivos em `CLEAN`** (no `noFamily.test.ts`).
- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/noFamily.test.ts` · Expected: FAIL nos 4.
- [ ] **Step 3: Implementar** as assinaturas acima; `ensureFamily` → `requireUser`; inserts sem `family_id`;
  `useFamily` sai dos três componentes (a busca espera `user?.id`).
- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json` · Expected: verde.
- [ ] **Step 5: Commit e push** — `refactor(flow): itens planejados e busca sem familia`.

---

### Task 4: Transações sem família e sem vínculo

**Files:**
- Modify: `src/pages/Transactions.tsx`
- Test: `src/test/noFamily.test.ts`, `src/test/semVinculo.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `generateRecurrencesForUser`, `invalidateRecurrenceHorizon(userId)` (Task 2).

- [ ] **Step 1: Escrever os testes**

`Transactions.tsx` entra em `CLEAN`. `src/test/semVinculo.test.ts` (ambiente node):
- `Transactions.tsx` não casa com
  `/linked_|create_linked_transaction|update_linked_pair|delete_linked|generate_linked_pair_recurrences|"pair"|>Membro</`
- `Transactions.tsx` não casa com `/memberFilter|memberMap|linkedMemberId/`

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/noFamily.test.ts src/test/semVinculo.test.ts` · Expected: FAIL.

- [ ] **Step 3: Implementar**

- `useFamily` sai; carga e efeitos esperam `user?.id`; `ensureFamily` → `requireUser(user?.id)`.
- Tipo da linha e `select` sem `family_id`, `linked_user_id`, `linked_pair_id`; os três inserts (transferência,
  parcelas, comum) sem `family_id`.
- Vínculo: saem o estado e o campo "vincular a membro" do formulário, o caminho `create_linked_transaction` +
  `generate_linked_pair_recurrences` ao salvar, o `update_linked_pair` depois de editar, o modo `"pair"` de
  `executeDelete`, o ramo `delete_linked_transaction` e o ramo do diálogo "Esta transação está vinculada…". O
  lançamento antigo vinculado cai nos mesmos ramos de qualquer outro (parcelado, recorrente ou simples).
- Membro: saem `memberFilter` (estado, dependência, filtro e o `Select`), `memberMap`, a coluna "Membro" (cabeçalho
  e célula) e o selo do membro vinculado. Se a tabela usa `colSpan` para linha vazia, diminui 1.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json` · Expected: verde.
- [ ] **Step 5: Commit e push** — `refactor(flow): transacoes sem familia e sem lancamento vinculado`.

---

### Task 5: Cartões, fatura, Dashboard e Relatórios

**Files:**
- Modify: `src/pages/Cards.tsx`, `src/pages/CardInvoiceDetail.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Reports.tsx`
- Test: `src/test/noFamily.test.ts`

**Interfaces:**
- Consumes: `requireUser` (Task 2); `pay_card_invoice` sem família (criada na Task 9) com os parâmetros
  `p_description, p_amount, p_date, p_account_id, p_pending_ids`.

- [ ] **Step 1: Pôr os 4 arquivos em `CLEAN`.**
- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/noFamily.test.ts` · Expected: FAIL nos 4.
- [ ] **Step 3: Implementar**: `useFamily` sai; cargas esperam `user?.id`; selects e inserts sem `family_id`;
  `Cards` usa `requireUser`; a chamada de `pay_card_invoice` perde só `p_family_id` (os outros cinco parâmetros
  ficam iguais); `undo_card_invoice_payment` não muda.
- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json` · Expected: verde.
- [ ] **Step 5: Commit e push** — `refactor(flow): cartoes, fatura, dashboard e relatorios sem familia`.

---

### Task 6: Metas, Investimentos, Agenda, Importar e Ajustes

**Files:**
- Modify: `src/pages/Goals.tsx`, `src/pages/Investments.tsx`, `src/pages/Schedule.tsx`, `src/pages/ImportCsv.tsx`,
  `src/pages/Settings.tsx`
- Test: `src/test/noFamily.test.ts`

- [ ] **Step 1: Testes.** Os 5 arquivos entram em `CLEAN`, e um teste novo no mesmo arquivo:
  `it("Ajustes não tem aba Família", ...)` com `Settings.tsx` sem casar `/"family"|Família/`.
- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/noFamily.test.ts` · Expected: FAIL.
- [ ] **Step 3: Implementar**: mesma troca das outras telas (inclusive os `String(row.family_id ?? family.id)` de
  Ajustes, que somem com o campo); em Ajustes saem `"family"` de `SettingsTab`, a aba `{ id: "family", label:
  "Família" }` e o bloco `tab === "family"`, e os imports que ficarem sem uso.
- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json` · Expected: verde.
- [ ] **Step 5: Commit e push** — `refactor(flow): metas, investimentos, agenda, importar e ajustes sem familia`.

---

### Task 7: Dívidas sem "Membro da família"

**Files:**
- Create: `src/lib/debtCounterpart.ts`
- Modify: `src/pages/Debts.tsx`, `src/pages/DebtDetail.tsx`
- Test: `src/test/debtCounterpart.test.ts`, `src/test/noFamily.test.ts`

**Interfaces:**
- Produces:
  - `type EditableCounterpartType = "person" | "company"`
  - `counterpartLabel(debt: { counterpart_type: string | null; counterpart_name: string | null }): string`
  - `editableCounterpartType(type: string | null): EditableCounterpartType`

- [ ] **Step 1: Escrever os testes**

`src/test/debtCounterpart.test.ts`:
- `counterpartLabel({ counterpart_type: "family_member", counterpart_name: "Ana" })` → `"Ana"`
- `counterpartLabel({ counterpart_type: "family_member", counterpart_name: null })` → `"Membro"`
- `counterpartLabel({ counterpart_type: "person", counterpart_name: "  " })` → `"Sem nome"`
- `counterpartLabel({ counterpart_type: "company", counterpart_name: "Banco X" })` → `"Banco X"`
- `editableCounterpartType("family_member")` → `"person"`; `("company")` → `"company"`; `("person")` → `"person"`;
  `(null)` → `"person"`
- `Debts.tsx` e `DebtDetail.tsx` não casam com `/family_member|Membro da família|counterpartMemberId/`

`Debts.tsx` e `DebtDetail.tsx` entram em `CLEAN`.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/debtCounterpart.test.ts src/test/noFamily.test.ts` · Expected: FAIL.

- [ ] **Step 3: Implementar**

- `debtCounterpart.ts` como na interface (nome com `trim`).
- `Debts.tsx`: `counterpart_type` da linha vira `string | null`; o formulário usa `EditableCounterpartType` e o zod
  `z.enum(["person", "company"])`; saem `counterpartMemberId` (estado, zod, `refine`), `memberNameMap`, o
  `SelectItem` "Membro da família", o seletor de membro e o selo "Membro da família" do card; o nome vem de
  `counterpartLabel`; abrir edição usa `editableCounterpartType(debt.counterpart_type)` e
  `debt.counterpart_name ?? ""`; salvar grava `counterpart_member_id: null`.
- `DebtDetail.tsx`: `memberMap` sai, o rótulo vem de `counterpartLabel`; `useFamily` sai e a carga espera `user?.id`.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json` · Expected: verde.
- [ ] **Step 5: Commit e push** — `refactor(flow): dividas sem membro da familia`.

---

### Task 8: Casca, rotas, cadastro e limpeza

**Files:**
- Modify: `src/contexts/AuthContext.tsx`, `src/components/auth/ProtectedRoute.tsx`, `src/App.tsx`,
  `src/components/layout/AppLayout.tsx`, `src/pages/Login.tsx`, `src/components/auth/AuthShell.tsx` (comentário),
  `src/test/noFamily.test.ts`, `src/test/noHardcodedColors.test.ts`, `CLAUDE.md`
- Delete: `src/contexts/FamilyContext.tsx`, `src/pages/Family.tsx`, `src/pages/SetupFamily.tsx`,
  `src/pages/Register.tsx`, `src/lib/familyGuard.ts`
- Test: `src/test/protectedRoute.test.tsx`

**Interfaces:**
- Produces: `useAuth()` sem `hasFamilyAccess` e `markFamilyLinked`; `Profile = { id; email; full_name }`;
  `ProtectedRoute` e `PublicAuthRoute` (sem `SetupFamilyRoute`).

- [ ] **Step 1: Escrever os testes**

`src/test/protectedRoute.test.tsx` (mock de `@/contexts/AuthContext` com `useAuth` devolvendo um estado mutável;
rotas num `MemoryRouter`):
- logado (`user` presente, `loading: false`), em `/dashboard` dentro de `ProtectedRoute` → mostra o conteúdo.
- sem usuário → mostra o elemento da rota `/login`.
- logado em `/login` dentro de `PublicAuthRoute` → mostra o elemento da rota `/dashboard`.

`noFamily.test.ts`: `CLEAN` passa a ser `walk("src").filter((f) => !f.includes(join("src", "test")))` (com `walk`
de `./fsWalk`), e as listas manuais saem; o teste de Ajustes fica.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/protectedRoute.test.tsx src/test/noFamily.test.ts` · Expected: FAIL.

- [ ] **Step 3: Implementar**

- `AuthContext`: perfil sem `family_id` (tipo e `select("id, email, full_name")`); saem `hasFamilyAccess`,
  `markFamilyLinked` e o estado de "família vinculada".
- `ProtectedRoute`: carregando → spinner; sem usuário → `/login`; senão, os filhos. `PublicAuthRoute`: logado →
  `/dashboard`. `SetupFamilyRoute` sai.
- `App.tsx`: saem `FamilyProvider`, as rotas `/register`, `/setup-family` e `/family` e seus imports (essas rotas
  caem no `NotFound`).
- `AppLayout`: sai o item "Família" do menu e o `useFamily`; imports sem uso saem.
- `Login.tsx`: sai o parágrafo "Não tem conta? Cadastre-se"; "Esqueceu a senha" fica.
- `noHardcodedColors.test.ts`: sai a exclusão de `SetupFamily.tsx`.
- Apagar os 5 arquivos.
- `CLAUDE.md`: "O que é" sem o parágrafo de família; "Supabase" sem os helpers e RPCs de família; "Arquitetura"
  sem `FamilyProvider`; "Tabelas" sem `families`/`family_members`, com uma linha dizendo que elas e
  `profiles.family_id` ficam no banco, sem uso, até a etapa 2 (com o caminho do spec); "Regras" com "tabela nova
  não tem `family_id`" e inserts gravando só `user_id = auth.uid()`.

- [ ] **Step 4: Rodar tudo**

Run: `npx vitest run && npx tsc --noEmit -p tsconfig.app.json`, depois `npm run lint 2>&1 | tail -3` e `npm run build`
Expected: vitest verde; `tsc` sem saída; lint com no máximo 65 problemas; build ok.

- [ ] **Step 5: Commit e push** — `refactor(flow): app sem familia e sem cadastro`.

---

### Parada A (Lucas)

O executor para e pede ao Lucas que rode `supabase/diagnostics/2026-12-15-familia.sql` no SQL Editor e mande o
resultado (exportar CSV e salvar em `.superpowers/sdd/2026-12-15-flow-sem-familia/diagnostico-antes.csv`, ou
colar). Se vier `orcamento_duplicado`, mostrar as linhas e esperar o Lucas apagar pelo app as que não ficam (e
rodar o diagnóstico de novo).

---

### Task 9: Migration da etapa 1

**Files:**
- Create: `supabase/migrations/20261215120000_family_optional.sql`
- Test: `src/test/migrationFamilyOptional.test.ts`

**Interfaces:**
- Consumes: o resultado do diagnóstico (Parada A).
- Produces: `public.pay_card_invoice` sem `p_family_id`, com os parâmetros que a Task 5 chama, nos tipos da versão
  antiga.

- [ ] **Step 1: Escrever o teste** (ambiente node; `sql` = arquivo sem comentários `--`):
- começa com `begin;` e termina com `commit;`
- não casa com `/delete\s+from|drop\s+table|drop\s+column|truncate/i`
- casa com `/confrelid\s*=\s*'public\.families'::regclass/` e com `/drop not null/i`
- casa com `/unique\s*\(\s*user_id,\s*category_id,\s*month,\s*year\s*\)/i` e com `/raise exception 'orcamento duplicado/i`
- o bloco de `_invest_assert_owner` casa com `/if not found then/i` e o arquivo não casa com `/v_fam is null/`
- a lista de parâmetros entre `create or replace function public.pay_card_invoice(` e o `)` que fecha não contém
  `p_family_id`, e contém `p_description`, `p_amount`, `p_date`, `p_account_id`, `p_pending_ids`

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/test/migrationFamilyOptional.test.ts` · Expected: FAIL (ENOENT).

- [ ] **Step 3: Escrever a migration**, numa transação, nesta ordem:

1. Sem cascata: um bloco `do` que lê `pg_constraint` (`contype = 'f'`, `confrelid = 'public.families'::regclass`,
   `conrelid <> 'public.family_members'::regclass`) e roda `alter table … drop constraint …` para cada uma. Se o
   diagnóstico mostrar FK de tabela financeira para `family_members` com `on delete cascade`, ela sai também, pelo
   nome.
2. `family_id` opcional: um bloco `do` sobre `information_schema.columns` × `tables` (`BASE TABLE`, schema `public`,
   coluna `family_id`, `is_nullable = 'NO'`, tabela fora de `families` e `family_members`) com
   `alter column family_id drop not null`.
3. Orçamento por usuário: um bloco `do` que aborta com `raise exception 'orcamento duplicado por usuario: resolva
   antes (ver diagnostico)'` se houver duplicata; depois sai a unicidade com `family_id` de `budgets` (nome do
   diagnóstico) e entra `constraint budgets_user_category_period_key unique (user_id, category_id, month, year)`.
   Outra unicidade com `family_id` que o diagnóstico mostrar recebe a mesma troca (ledger).
4. `_invest_assert_owner`: mesma assinatura e retorno; `select family_id into v_fam … ; if not found then raise
   exception 'investimento invalido ou nao e seu'; end if;` e o resto igual.
5. `pay_card_invoice` nova: o corpo da definição do diagnóstico sem o parâmetro `p_family_id`; onde gravava
   `p_family_id` grava `null`; checagem de posse feita pela família (`is_family_member`, `family_id =
   p_family_id`) vira a de usuário (`user_id = auth.uid()`) sobre a conta e os lançamentos pendentes; mesmo
   `security definer`/`search_path`; `grant execute … to authenticated`. A antiga fica.
6. Política de tabela que não seja `families`/`family_members`/`profiles` exigindo família (seção `politica`) é
   recriada por usuário, mesmo comando; função que falharia com `family_id` nulo (seção `funcao`) é reescrita do
   mesmo jeito. Cada caso vira uma linha `Ruling:` no ledger. O esperado é não haver nenhum.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/test/migrationFamilyOptional.test.ts` · Expected: PASS.

- [ ] **Step 5: Revisor da migration.** Um revisor novo (modelo mais capaz) lê a migration contra o CSV do
  diagnóstico e o spec, procurando: perda de dado, FK para `families` que escape do bloco, coluna que continue
  obrigatória, `pay_card_invoice` nova diferente da antiga em algo além da família, ambiguidade de sobrecarga
  (default em `p_family_id` na antiga). Achado crítico ou importante: corrigir com teste antes da parada B.

- [ ] **Step 6: Commit e push** — `feat(db): family_id opcional e sem cascata (etapa 1)`.

- [ ] **Step 7: Parada B (Lucas).** O Lucas aplica a migration no SQL Editor e roda o diagnóstico de novo
  (`diagnostico-depois.csv`). Conferir e registrar no ledger: nenhuma `fk` para `families` fora de
  `family_members`; nenhum `coluna_family_id` `obrigatoria` fora de `families`/`family_members`; cada linha de
  `contagem` igual à de antes.

---

### Task 10: Conferência do Lucas e entrada na `main`

- [ ] **Step 1: Revisão final do branch** (fluxo do executor; achados críticos e importantes corrigidos com teste).
- [ ] **Step 2: Parada C (Lucas).** No branch, `npm run dev`, logado, a lista do spec ("Como conferir"): entrar vai
  ao Dashboard; criar e salvar conta, cartão, categoria, meta, orçamento, transação, investimento com aporte e
  dívida; pagar e desfazer o pagamento de uma fatura; uma recorrência gera a próxima ocorrência; dívida antiga de
  "membro" mostra o nome; Ajustes e menu sem Família; `/register` e `/family` dão página não encontrada; apagar
  pelo app o que foi criado.
- [ ] **Step 3: Entrar na `main`** com superpowers:finishing-a-development-branch (opção 1, merge local), rodar
  `npx vitest run` e `npm run build` no resultado e dar push na `main` (publica).
- [ ] **Step 4: Lucas desliga o cadastro** no painel do Supabase (Authentication → Sign In / Providers → "Allow new
  users to sign up").
- [ ] **Step 5: Memória.** Atualizar `project_sistema_pessoal.md` com a etapa 1 feita e a etapa 2 pendente.
