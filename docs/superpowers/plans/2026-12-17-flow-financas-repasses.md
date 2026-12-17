# Repasses — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Botão Repasse em Transações que lança o gasto e as devoluções ligados, fora do resultado do mês, e uma aba Repasses com o que cada pessoa ainda deve.

**Architecture:** Duas colunas em `transactions` (`repasse_id`, `repasse_pessoa`). As regras puras ficam em `src/modules/financas/lib/repasses.ts`; a tela ganha `RepasseDialog` e `RepassesView` em `components/transacoes/`; a exclusão do resultado entra em `counts()` (`lib/monthResult.ts`), nos Relatórios e no resumo mensal dos avisos.

**Tech Stack:** React 18 + TS, Tailwind 4, shadcn/Radix, lucide, Supabase, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md`

## Global Constraints

- Cor só com significado: ciano (`data`) para o "Falta receber" e as barras; vermelho para atrasada; verde para "em dia"; valores de repasse na lista em `text-foreground/80`.
- Sem `space-x/y-[..]`, `-px` nem `reverse` (teste `tailwind4`); sem cor escrita à mão fora de `lib/` (teste `noHardcodedColors`); sem `family_id`.
- Módulo não importa outro módulo; componentes em `src/modules/financas/components/transacoes/`.
- Moeda R$ 1.000,00; data DD/MM/AAAA. Textos em pt-BR.
- Devoluções: 2 a 48 parcelas; mesmo dia dos meses seguintes (`splitInstallments`).

## Review Focus

1. Centavos: R$ 100,00 em 3 devoluções → 33,34 + 33,33 + 33,33, soma exata.
2. Repasse no cartão: o gasto nasce pendente (na fatura) e a linha não oferece "marcar como paga".
3. Migration não aplicada: a aba Repasses mostra aviso; a lista do mês continua funcionando.
4. Editar uma linha de repasse salva sem categoria; editar uma linha comum continua exigindo.
5. Excluir o gasto apaga o repasse inteiro; excluir uma devolução apaga só ela.

---

### Task 1: Banco e regras puras

**Files:**
- Create: `supabase/migrations/20261217090000_transactions_repasse.sql`
- Create: `src/modules/financas/lib/repasses.ts`
- Modify: `src/modules/financas/lib/transacoes.ts` (`TransactionRow` ganha `repasse_id?`, `repasse_pessoa?`)
- Test: `src/test/repasses.test.ts`

**Interfaces — Produces:**
- `PESSOAS_FAMILIA = ["Mãe", "Pai", "Irmã"]`, `ehAmigo(pessoa: string): boolean`, `isRepasse(tx: { repasse_id?: string | null }): boolean`
- `type Devolve = { modo: "uma"; data: string } | { modo: "parcelas"; quantidade: number; primeira: string }`
- `type NovoRepasse = { userId; repasseId; todayIso; pessoa; descricao; amountCents; dataGasto; pagarCom: { tipo: "account"; accountId } | { tipo: "card"; cardId }; devolve: Devolve; contaVolta }`
- `montarRepasse(input: NovoRepasse): RepasseInsert[]` — `[gasto, ...devoluções]`
- `dicaDevolucoes(amountCents: number, devolve: Devolve): string`
- `type RepasseTx = TransactionRow & { repasse_id: string; repasse_pessoa: string }`
- `type Repasse = { id; pessoa; amigo; descricao; data; gasto: RepasseTx | null; valorCents; devolvidoCents; faltaCents; devolucoes: RepasseTx[]; proxima: { tx: RepasseTx; indice: number; total: number } | null; atrasada; quitado }`
- `agruparRepasses(rows: RepasseTx[], todayIso: string): Repasse[]` (data do gasto, mais nova primeiro)
- `type PessoaResumo = { pessoa; amigo; gastouCents; devolvidoCents; faltaCents; atrasados }`
- `resumoPorPessoa(repasses: Repasse[]): PessoaResumo[]` (maior falta primeiro, depois nome)
- `recebidoNoMes(repasses: Repasse[], mes: string /* "2026-12" */): number` (centavos)
- `nomesDeAmigos(repasses: Repasse[]): string[]` (únicos, do uso mais recente)

- [ ] **Step 1: Testes que falham** (`src/test/repasses.test.ts`): `montarRepasse` de uma vez (2 linhas: gasto expense paid sem categoria na conta; devolução income pending na conta de volta; mesmo repasse_id/pessoa); em 3 parcelas de R$ 100,00 (33,34/33,33/33,33; datas 10/01, 10/02, 10/03; descrições "(1/3)"…); no cartão (gasto `card_id`, `account_id` nulo, pending); data futura (gasto pending); `dicaDevolucoes` ("3× de R$ 200,00 · 10/01, 10/02 e 10/03", "cerca de" sem divisão exata, intervalo com mais de 4, "Volta R$ 600,00 de uma vez em 10/01/2027"); `agruparRepasses` (devolvido, falta, próxima "1 de 3", atrasada, quitado, descrição sem sufixo quando o gasto falta); `resumoPorPessoa` (somas, ordem, atrasados, amigo); `recebidoNoMes`; `nomesDeAmigos`; `ehAmigo`.
- [ ] **Step 2:** `npx vitest run src/test/repasses.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `lib/repasses.ts` e a migration (colunas, check, índice parcial, como no spec).
- [ ] **Step 4:** `npx vitest run src/test/repasses.test.ts` → PASS.
- [ ] **Step 5:** Commit `feat(financas): regras do repasse e colunas no banco`.

### Task 2: Fora do resultado

**Files:**
- Modify: `src/modules/financas/lib/monthResult.ts` (`ResultTx.repasse_id?`; `counts()` exclui repasse)
- Modify: `src/modules/financas/pages/Transactions.tsx` (o `totals` repassa `repasse_id`)
- Modify: `src/modules/financas/hooks/useVisaoGeralData.ts` (`TX_COLUMNS` com `repasse_id`)
- Modify: `src/modules/financas/pages/Reports.tsx` (seleciona `repasse_id`; tira repasses antes das contas)
- Modify: `supabase/functions/generate-notifications/index.ts` (resumo mensal: seleciona `repasse_id` e pula)
- Test: `src/test/repasses.test.ts`

- [ ] **Step 1: Testes que falham:** `computeMonthResult` ignora gasto e devolução com `repasse_id`; `groupByCategory` também; leitura da fonte: Transactions passa `repasse_id` no `totals`, `TX_COLUMNS` tem `repasse_id`, Reports usa `isRepasse`, o resumo mensal da função seleciona e pula `repasse_id`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar → PASS; `npx tsc --noEmit -p tsconfig.app.json` limpo.
- [ ] **Step 5:** Commit `feat(financas): repasse fora do resultado do mês`.

### Task 3: Lista, edição e exclusão

**Files:**
- Modify: `src/modules/financas/components/transacoes/TransacoesTabela.tsx`
- Create: `src/modules/financas/components/transacoes/formulario.ts` (as classes `campo`, `campoBloco`, `rotulo`, `dica`, `caixaEdicao`, `trilhoCheio` saem de `Transactions.tsx`)
- Modify: `src/modules/financas/pages/Transactions.tsx`
- Test: `src/test/transacoesTela.test.tsx`

- [ ] **Step 1: Testes que falham:** a tabela mostra "Repasse · Mãe" na categoria, o selo "Devolução" na receita de repasse, o valor com sinal em `text-foreground/80`; a devolução pendente oferece "Marcar … como recebida"; leitura da fonte: o schema aceita sem categoria quando a linha é repasse, a edição troca Categoria pela nota "Fica fora do resultado do mês", `executeDelete` apaga por `repasse_id` quando o alvo é o gasto, o diálogo de exclusão avisa que apaga o repasse inteiro.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar (o CSV leva "Repasse · Pessoa" na categoria).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(financas): repasse na lista, na edição e na exclusão`.

### Task 4: Formulário "Novo repasse"

**Files:**
- Create: `src/modules/financas/components/transacoes/RepasseDialog.tsx`
- Modify: `src/modules/financas/pages/Transactions.tsx` (botão Repasse, `onSave` com `montarRepasse` + insert)
- Test: `src/test/transacoesTela.test.tsx`

**Interfaces — Produces:** `RepasseDialog({ open, onOpenChange, accounts, cards, amigos, onSave })`, com `onSave(input: Omit<NovoRepasse, "userId" | "repasseId" | "todayIso">): Promise<boolean>`.

- [ ] **Step 1: Testes que falham:** começa em Mãe e "De uma vez"; Amigo mostra o campo do nome e os nomes já usados (tocar preenche); Salvar desabilitado sem valor, sem descrição ou com amigo sem nome; "Em parcelas" mostra `ParcelasInput` e a dica; sem cartão não mostra Conta | Cartão; Salvar chama `onSave` com pessoa, centavos, pagarCom, devolve e contaVolta; leitura da fonte da página: botão "Repasse" ao lado de "Nova transação" e insert de `montarRepasse`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(financas): formulário Novo repasse`.

### Task 5: Aba Repasses

**Files:**
- Create: `src/modules/financas/components/transacoes/RepassesView.tsx`
- Modify: `src/modules/financas/pages/Transactions.tsx` (consulta dos repasses, aba com contagem, Recebi/Editar/Excluir, Novo repasse)
- Test: `src/test/transacoesTela.test.tsx`

**Interfaces — Produces:** `RepassesView({ repasses, todayIso, erro, onNovo, onReceber, onEditar, onExcluir })`.

- [ ] **Step 1: Testes que falham:** resumo com "Falta receber" em `text-data`, "Recebido em <mês>", cartão por pessoa (falta, "1 atrasada", "em dia", selo amigo); lista em aberto com "Recebi" (chama `onReceber` com a próxima devolução), "Atrasada", "1 de 3"/"de uma vez"; filtro Quitados e Pessoa; estado vazio com Novo repasse; `erro` mostra aviso.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` inteiro, `npx tsc --noEmit -p tsconfig.app.json`, `npm run build` → tudo verde.
- [ ] **Step 5:** Commit `feat(financas): aba Repasses`.
