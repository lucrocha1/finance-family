# Dívidas & Empréstimos reorganizada — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lista de dívidas agrupada por vencimento e tela da dívida no visual novo, com pagamento sempre por uma conta
(ou "fora do app"), desfazer, renegociar e excluir por funções do banco, e a transação do pagamento só de leitura no
extrato.

**Architecture:** Uma migration (`renegotiated_from`, `debt_pay`, `debt_undo_payment`, `debt_renegotiate`,
`debt_delete`, trava `guard_debt_tx`). As regras numa lib pura (`lib/dividas.ts`). Chamadas ao banco em
`lib/dividasBanco.ts` e leitura em dois hooks (`useDividas`, `useDivida`). Telas finas (`pages/Debts.tsx` e
`pages/DebtDetail.tsx`, reescritas) sobre componentes em `components/dividas/`. O gatilho
`debts_recompute_from_payments` continua quem atualiza pago, parcelas, situação e vencimento.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem tipos, RLS
por usuário), zod, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md`

## Global Constraints

- Ramo `flow-financas-dividas`, worktree `.claude/worktrees/flow-dividas` (`.env` já copiado). Antes da Task 1:
  `npm ci`. Nada de push no `main`.
- pt-BR com acentos; dinheiro `R$ 1.234,56`; datas `DD/MM` e `DD/MM/AAAA`. Formatos de
  `components/investimentos/formato.ts` (`brl`, `diaMes`, `dataCompleta`, `plural`, `hojeLocalIso`, `sinalBrl`,
  `corDoSinal`) e campos de `components/investimentos/campos.tsx` + `dinheiro.ts` (mesmo módulo).
- Cor: barra de pago e números em ciano (`data`); saldo verde/vermelho; atraso vermelho (`destructive`); prioridade Alta
  e Urgente em amarelo (`warning`), as outras não aparecem; nada de faixa colorida na lateral. Sem hex nem paleta do
  Tailwind fora de `lib/` (`noHardcodedColors`). Vidro `rounded-xl`/`rounded-2xl` (nunca `rounded-lg` junto de `glass`).
- Componentes base: `PageHeader` (título só na tela da dívida), `SegmentedControl`, `EmptyState`, `PageSkeleton`,
  `GroupedList` (o grupo "Quitadas e renegociadas" recolhido).
- Transação do pagamento como hoje: `expense` (eu devo) ou `income` (me devem), `paid`, descrição exatamente
  `Pagamento de dívida — <nome>` / `Recebimento de dívida — <nome>` (o resultado do mês já a tira por `debt_payments`).
- Parcela k vence em `start_date + k meses` (último dia do mês quando o dia não existe), como o gatilho e a Agenda.
- Pagar parcela: só a próxima em aberto (`installments_paid + 1`) ou "Valor livre" (sem parcela).
- Ficam onde estão: `pages/Debts.tsx`, `pages/DebtDetail.tsx` (`estrutura.test.ts`; `Debts.tsx` importa `EmptyState`
  de `@/components/base/EmptyState`), `lib/debtCounterpart.ts`.
- Datas de hoje: `hojeLocalIso()` no app e `p_hoje` nas funções (o banco está em UTC).
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run --testTimeout=30000` (a máquina fica
  carregada com outras sessões); tipos `npx tsc --noEmit -p tsconfig.app.json`; lint `npx eslint <arquivos mexidos>`;
  `npm run build`.

## Review Focus

1. Dívida sem parcelas (pagamento único) e parcelada lado a lado: próxima parcela, grupo e restante certos nas duas;
   a janela não mostra "Parcela" na sem parcelas. → Tasks 2 e 5.
2. Pagamento que quita a dívida: ela sai do grupo do vencimento e vai para "Quitadas e renegociadas"; desfazer o
   pagamento a traz de volta (o gatilho volta a situação para `active`). → Tasks 1 (texto da função) e 6.
3. Dívida renegociada: não soma no resumo, sem Pagar/Renegociar/Desfazer, com o aviso "continua em <nova>"; a nova
   com "Nasceu da renegociação de <antiga>" e Editar com os valores travados. → Tasks 2, 5 e 7.
4. "Me devem": botão Receber, "Recebimento de dívida — …", "Para qual conta volta o dinheiro", "% recebido". → Tasks 4,
   5 e 6.
5. Pagamento fora do app: grava sem conta e o histórico mostra "fora do app; não mexeu em conta"; desfazer não fala
   em conta. → Tasks 1, 4 e 7.

---

### Task 1: Migration das funções de dívida

**Files:**
- Create: `supabase/migrations/20261221120000_debt_rpcs.sql`
- Test: `src/test/migrationDebtRpcs.test.ts` (padrão de `migrationInvestmentValues.test.ts`)

**Interfaces:**
- Produces (SQL):
  ```sql
  column public.debts.renegotiated_from uuid references public.debts (id) on delete set null
  function public.debt_pay(p_debt_id uuid, p_amount numeric, p_date date, p_account_id uuid default null,
    p_installment int default null, p_notes text default null, p_hoje date default null) returns uuid   -- id do pagamento
  function public.debt_undo_payment(p_payment_id uuid) returns void
  function public.debt_renegotiate(p_debt_id uuid, p_total numeric, p_installments int, p_first_due date,
    p_interest_rate numeric default null, p_hoje date default null) returns uuid                        -- id da nova
  function public.debt_delete(p_debt_id uuid) returns void
  function public.guard_debt_tx() + trigger trg_guard_debt_tx before update or delete on public.transactions
  ```

- [ ] **Step 1: Testes** (`migrationDebtRpcs.test.ts`, lendo o SQL sem comentários)
  - `begin;` … `notify pgrst, 'reload schema';\s*commit;`; não cita `family`.
  - `alter table public.debts add column if not exists renegotiated_from uuid references public.debts (id) on delete set null`.
  - As quatro funções: `security definer set search_path = public`, exigem `auth.uid()`; `grant execute ... to authenticated` com as assinaturas
    `debt_pay(uuid, numeric, date, uuid, int, text, date)`, `debt_undo_payment(uuid)`,
    `debt_renegotiate(uuid, numeric, int, date, numeric, date)`, `debt_delete(uuid)`.
  - `debt_pay`: confere posse (`user_id = auth.uid()`), `status <> 'active'` recusa, "valor maior que o restante", só a
    próxima parcela (`p_installment <> coalesce(d.installments_paid, 0) + 1` recusa), conta do usuário; com conta insere
    em `transactions` com `'Pagamento de dívida — '` / `'Recebimento de dívida — '`, `'paid'`, e o pagamento com
    `transaction_id`; liga `set_config('app.debt_ctx', 'on', true)` antes.
  - `debt_undo_payment`: recusa `renegotiated`; apaga de `debt_payments` antes de apagar de `transactions`.
  - `debt_renegotiate`: só `active`; insere em `debts` com `'loan'`, `renegotiated_from`, `round(p_total / p_installments, 2)`;
    atualiza a antiga para `'renegotiated'`.
  - `debt_delete`: recusa com pagamentos ("desfaca"); recusa `renegotiated`; depois de apagar, volta a antiga para
    `'active'` quando a apagada tinha `renegotiated_from`.
  - `guard_debt_tx`: deixa passar com `app.debt_ctx` = `on`; com pagamento ligado (`debt_payments where transaction_id = old.id`)
    recusa `DELETE` e mudança de `amount`, `type`, `status` ou `date` (`is distinct from`); o gatilho
    `before update or delete on public.transactions`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/migrationDebtRpcs.test.ts`. Expected: FAIL.
- [ ] **Step 3: Escrever a migration** como o spec ("Banco"), cabeçalho com os diagnósticos de antes e depois (inclusive
  a contagem de transações "Pagamento de dívida — %" / "Recebimento de dívida — %" sem pagamento ligado). `p_hoje`:
  `coalesce(p_hoje, current_date)` e recusa fora de `current_date ± 1`. `debt_pay` aceita `p_date` até `v_hoje`.
  `debt_renegotiate`: `n` de 1 a 360, `p_total` ≥ 0,01, `p_first_due` ≥ `v_hoje`; restante da antiga > 0,005.
- [ ] **Step 4: Rodar** — o arquivo. Expected: PASS.
- [ ] **Step 5: Commit** — `git add supabase/migrations/20261221120000_debt_rpcs.sql src/test/migrationDebtRpcs.test.ts && git commit -m "feat(financas): funções de dívida no banco"`

### Task 2: Regras (`lib/dividas.ts`)

**Files:**
- Create: `src/modules/financas/lib/dividas.ts`
- Test: `src/test/dividas.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Divida = { id: string; name: string; description: string | null; type: "debt" | "loan"; direction: "i_owe" | "they_owe";
    counterpart_name: string | null; counterpart_type: string | null; original_amount: number; total_with_interest: number | null;
    iof_amount: number | null; amount_paid: number; has_interest: boolean; interest_rate: number | null;
    interest_type: "monthly" | "yearly" | "total" | null; has_installments: boolean; total_installments: number | null;
    installments_paid: number | null; installment_amount: number | null; start_date: string; due_date: string | null;
    status: "active" | "paid_off" | "renegotiated"; priority: "low" | "medium" | "high" | "urgent"; created_at: string;
    renegotiated_from: string | null };
  export type PagamentoDivida = { id: string; debt_id: string; amount: number; date: string; installment_number: number | null;
    notes: string | null; transaction_id: string | null; account_id: string | null };
  export type Grupo = "atrasadas" | "proximos" | "depois" | "encerradas";
  export type Ordem = "vencimento" | "restante" | "prioridade";
  export const totalDivida: (d: Divida) => number;
  export const restante: (d: Divida) => number;                       // nunca negativo, em centavos
  export const pctPago: (d: Divida) => number;                         // 0–100
  export const somarMeses: (iso: string, n: number) => string;        // último dia do mês quando o dia não existe
  export const vencimentoParcela: (d: Divida, k: number) => string;    // start_date + k meses
  export const atrasada: (d: Divida, hojeIso: string) => boolean;
  export const proximaParcela: (d: Divida) => { numero: number | null; valor: number; vence: string | null } | null;
  export const grupoDaDivida: (d: Divida, hojeIso: string) => Grupo;
  export const agrupar: (ds: Divida[], hojeIso: string, ordem: Ordem) => Record<Grupo, Divida[]>;
  export const resumoDividas: (ds: Divida[], hojeIso: string) => { euDevo: number; euDevoQtd: number; atrasadas: number;
    meDevem: number; pessoas: number; saldo: number; proximo: { divida: Divida; valor: number; vence: string; dias: number } | null };
  export const parcelas: (d: Divida, pagamentos: PagamentoDivida[], hojeIso: string) => { numero: number; vence: string; valor: number;
    situacao: "paga" | "atrasada" | "a_vencer"; pagamento: PagamentoDivida | null; dias: number }[];
  export const simular: (restante: number, porMes: number, hojeIso: string) => { meses: number; ate: string } | null; // ate "jun/2027"
  export const previaRenegociacao: (total: number, n: number, primeira: string, restanteHoje: number)
    => { parcela: number; ultima: string; diferenca: number };
  ```

- [ ] **Step 1: Testes** — fixture do mockup (hoje `2026-12-21`):
  `emprestimo` (loan, i_owe, start `2026-08-05`, 12 × 512,30, total 6.147,60, pago 1.536,90, `installments_paid 3`,
  due `2026-12-05`, active, high); `moto` (loan, 36 × 689,90, total 24.836,40, pago 8.278,80, `installments_paid 12`,
  start `2025-11-28`, due `2026-12-28`: a parcela 13 vence em `start + 13 meses`); `notebook` (debt, sem parcelas, total 2.400, pago 800, due `2027-01-10`);
  `rafael` (they_owe, debt, 1.500, pago 500, due `2027-02-15`, nome da outra parte "Rafael"); `quitada` (paid_off).
  ```ts
  expect(restante(emprestimo)).toBe(4610.7);
  expect(Math.round(pctPago(emprestimo))).toBe(25);
  expect(vencimentoParcela(emprestimo, 4)).toBe("2026-12-05");
  expect(somarMeses("2027-01-31", 1)).toBe("2027-02-28");
  expect(atrasada(emprestimo, "2026-12-21")).toBe(true);
  expect(proximaParcela(emprestimo)).toEqual({ numero: 4, valor: 512.3, vence: "2026-12-05" });
  expect(proximaParcela(notebook)).toEqual({ numero: null, valor: 1600, vence: "2027-01-10" });
  expect(grupoDaDivida(moto, "2026-12-21")).toBe("proximos");          // 28/12, em 7 dias
  expect(grupoDaDivida(notebook, "2026-12-21")).toBe("proximos");      // 10/01, em 20 dias
  expect(grupoDaDivida(rafael, "2026-12-21")).toBe("depois");
  expect(grupoDaDivida(quitada, "2026-12-21")).toBe("encerradas");
  expect(resumoDividas([emprestimo, moto, notebook, rafael, quitada], "2026-12-21")).toMatchObject({
    euDevo: 22768.3, euDevoQtd: 3, atrasadas: 1, meDevem: 1000, pessoas: 1, saldo: -21768.3,
    proximo: { valor: 689.9, vence: "2026-12-28", dias: 7 } });
  ```
  - `parcelas(emprestimo, [pagamento da parcela 1 em 04/09 com account "nubank"], "2026-12-21")`: 12 linhas; 1–3
    `paga` (a 1 com o pagamento), 4 `atrasada`, 5 `a_vencer` com `dias: 15` e vence `2027-01-05`, 12 vence `2027-08-05`.
  - Renegociada não soma no resumo e vai para `encerradas`; `agrupar(..., "restante")` ordena por restante dentro do grupo.
  - `simular(4610.7, 800, "2026-12-21")` → `{ meses: 6, ate: "jun/2027" }`; `simular(100, 0, …)` → `null`.
  - `previaRenegociacao(4900, 10, "2027-01-05", 4610.7)` → `{ parcela: 490, ultima: "2027-10-05", diferenca: 289.3 }`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/dividas.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** com somas em centavos e datas em ISO local.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/dividas.ts src/test/dividas.test.ts && git commit -m "feat(financas): regras das dívidas"`

### Task 3: Dados — funções e hooks

**Files:**
- Create: `src/modules/financas/lib/dividasBanco.ts`, `src/modules/financas/hooks/useDividas.ts`
- Test: `src/test/dividasDados.test.ts` (cliente simulado com `Proxy`, como `investimentosDados.test.ts`)

**Interfaces:**
- Consumes: Task 1 (funções), Task 2 (tipos).
- Produces:
  ```ts
  // lib/dividasBanco.ts — cada uma devolve { error?: string } (e o id quando cria)
  pagarDivida(p: { debtId: string; amount: number; date: string; accountId: string | null; installment: number | null; notes: string | null }): Promise<{ id?: string; error?: string }>;
  desfazerPagamentoDivida(paymentId: string): Promise<{ error?: string }>;
  renegociarDivida(p: { debtId: string; total: number; installments: number; firstDue: string; interestRate: number | null }): Promise<{ id?: string; error?: string }>;
  excluirDivida(debtId: string): Promise<{ error?: string }>;
  // hooks/useDividas.ts
  export const paraDivida: (r: Record<string, unknown>) => Divida;
  useDividas(userId: string | undefined): { carregando: boolean; erro: boolean; dividas: Divida[]; contas: { id: string; name: string }[]; recarregar: () => Promise<void> };
  useDivida(userId: string | undefined, id: string | undefined): { carregando: boolean; erro: boolean; divida: Divida | null;
    pagamentos: PagamentoDivida[]; contas: { id: string; name: string }[]; origem: Divida | null; sucessora: Divida | null; recarregar: () => Promise<void> };
  ```
  `pagarDivida` e `renegociarDivida` mandam `p_hoje` (dia local). Os pagamentos são lidos com
  `transactions ( account_id )` embutido (vira `account_id`), do mais novo ao mais antigo; `origem` é a dívida de
  `renegotiated_from`; `sucessora`, a que tem `renegotiated_from = id`.

- [ ] **Step 1: Testes** — `pagarDivida` chama `rpc("debt_pay", { p_debt_id, p_amount, p_date, p_account_id, p_installment, p_notes, p_hoje })`
  (com `Date` fixo, `p_hoje: "2026-12-21"`); `renegociarDivida` manda os 6 parâmetros; erro do banco volta como
  `{ error: mensagem }`; `useDividas` lê `debts` e `accounts`; `paraDivida` normaliza números e `renegotiated_from`
  ausente (antes da migration) como `null`; `useDivida` acha `origem` e `sucessora`, e o pagamento ganha o `account_id`
  da transação embutida.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** Ler `debts` com `select("*")` (a coluna nova pode não existir antes da migration).
- [ ] **Step 4: Rodar** — o arquivo, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/dividasBanco.ts src/modules/financas/hooks/useDividas.ts src/test/dividasDados.test.ts && git commit -m "feat(financas): leitura e funções das dívidas"`

### Task 4: Peças das telas

**Files:**
- Create em `src/modules/financas/components/dividas/`: `DividasResumo.tsx`, `DividaLinha.tsx`, `ParcelasLista.tsx`,
  `PagamentosLista.tsx`, `CondicoesCard.tsx`, `SimularCard.tsx`
- Test: `src/test/dividasTela.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  ```ts
  DividasResumo({ resumo: ReturnType<typeof resumoDividas>; hojeIso: string })
  DividaLinha({ divida: Divida; hojeIso: string; onPagar: (d: Divida) => void })        // link para /debts/:id
  ParcelasLista({ divida: Divida; pagamentos: PagamentoDivida[]; contas; hojeIso: string; onPagar: () => void })
  PagamentosLista({ divida: Divida; pagamentos: PagamentoDivida[]; contas; onDesfazer: (p: PagamentoDivida) => Promise<boolean> })
  CondicoesCard({ divida: Divida })
  SimularCard({ restante: number; padrao: number; hojeIso: string })
  ```

- [ ] **Step 1: Testes** (fixture da Task 2)
  - `DividasResumo`: "R$ 22.768,30", "3 dívidas", "1 atrasada" (`text-destructive`), "R$ 1.000,00", "1 pessoa",
    "−R$ 21.768,30" (`text-destructive`), "R$ 689,90", "Financiamento da moto · 28/12 (em 7 dias)".
  - `DividaLinha` (emprestimo): "Empréstimo pessoal", "Empréstimo · Banco Inter", selo "Alta" (`text-warning`), "25% pago
    · R$ 1.536,90 de R$ 6.147,60", "R$ 4.610,70", "parcela 4/12 · R$ 512,30", "venceu 05/12 (há 16 dias)"
    (`text-destructive`), botão "Pagar" chama `onPagar`; link para `/debts/<id>`. `rafael`: "Receber", "33% recebido";
    `notebook`: "vence 10/01 (em 20 dias)", sem "parcela"; prioridade média: sem selo.
  - `ParcelasLista`: 6 linhas e "Ver as 6 restantes, até 05/08/2027"; "Paga" com "em 04/09 · Nubank" e "em …· fora do
    app" sem conta; "Atrasada" (`text-destructive`); só a parcela 4 tem "Pagar".
  - `PagamentosLista`: "Parcela 3", "da conta Nubank" / "fora do app; não mexeu em conta"; "Desfazer" confirma ("Desfazer o
    pagamento de R$ 512,30 de 07/11/2026?", "O dinheiro volta para a conta Nubank e a parcela reabre." ou "A parcela
    reabre; nenhuma conta muda.") e chama `onDesfazer`; dívida `renegotiated`: sem "Desfazer".
  - `CondicoesCard`: "2,49% a.m.", "iguais (Tabela Price)", "R$ 98,40", "Alta"; sem juros: "sem juros".
  - `SimularCard`: com R$ 800,00 → "quita em 6 meses, em jun/2027".
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup (linhas `flex-wrap`, como `components/investimentos/InvestimentoLinha.tsx`).
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src/modules/financas/components/dividas src/test/dividasTela.test.tsx && git commit -m "feat(financas): peças das telas de dívidas"`

### Task 5: Janelas — pagamento, renegociar e o formulário

**Files:**
- Create em `components/dividas/`: `PagamentoDialog.tsx`, `RenegociarDialog.tsx`, `DividaFormDialog.tsx` (o formulário de
  hoje de `pages/Debts.tsx`, levado para cá com os mesmos campos, cálculos e o `saveDebt`, no visual novo)
- Modify: `src/test/debtCounterpart.test.ts` (a lista "não oferece membro da família" ganha `DividaFormDialog.tsx`)
- Test: `src/test/dividasJanelas.test.tsx`

**Interfaces:**
- Consumes: Tasks 2 e 3.
- Produces:
  ```ts
  PagamentoDialog({ open, onOpenChange, divida: Divida | null; contas: { id: string; name: string }[]; hojeIso: string;
    onPagar: (p: { amount: number; date: string; accountId: string | null; installment: number | null; notes: string | null }) => Promise<boolean> })
  RenegociarDialog({ open, onOpenChange, divida: Divida | null; hojeIso: string;
    onRenegociar: (p: { total: number; installments: number; firstDue: string; interestRate: number | null }) => Promise<boolean> })
  DividaFormDialog({ open, onOpenChange, divida: Divida | null; userId: string | undefined; travarValores: boolean;
    podeExcluir: boolean; avisoExcluir: string | null; onSalvo: () => void; onExcluir: () => Promise<boolean> })
  ```

- [ ] **Step 1: Testes**
  - `PagamentoDialog` (emprestimo): título "Registrar pagamento"; "Parcela" com só "4 de 12 · venceu 05/12/2026 ·
    R$ 512,30" e "Valor livre"; Valor começa em "R$ 512,30"; conta começa na primeira; "Paguei fora do app" liga e
    esconde a conta; pé "Depois dele: restante R$ 4.098,40 · faltam 8 parcelas"; Registrar chama
    `onPagar({ amount: 512.3, date: hoje, accountId: "nubank", installment: 4, notes: null })`; "Valor livre" →
    `installment: null`; valor acima do restante → "Valor maior que o restante" e não chama. `rafael`: "Registrar
    recebimento", "Para qual conta volta o dinheiro", "Recebi fora do app", sem "Parcela".
  - `RenegociarDialog`: "hoje: restante R$ 4.610,70"; total 4.900, 10 parcelas, primeira `2027-01-05` → "10 × R$ 490,00",
    "de 05/01/2027 a 05/10/2027 · R$ 289,30 a mais que o restante de hoje"; Renegociar chama
    `onRenegociar({ total: 4900, installments: 10, firstDue: "2027-01-05", interestRate: null })`; 0 parcelas → erro.
  - `DividaFormDialog`: nova dívida grava pelo cliente simulado com os mesmos campos de hoje (um caso: empréstimo
    12× com 1,99% a.m. grava `installment_amount` e `total_with_interest` iguais aos de hoje para os mesmos números);
    `travarValores` → os campos de valor ficam desabilitados e o `update` manda só `name`, `description`,
    `counterpart_name`, `counterpart_type`, `priority`; `podeExcluir false` → Excluir desabilitado com "Tem pagamentos:
    desfaça-os antes de excluir"; `avisoExcluir` aparece na confirmação.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** No formulário, levar `debtSchema`, a prévia de juros e o `saveDebt` de `pages/Debts.tsx`
  sem mudar a conta; só o visual (campos de `transacoes/formulario`, tipo e direção em `SegmentedControl`).
- [ ] **Step 4: Rodar** — o arquivo, `src/test/debtCounterpart.test.ts`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): janelas das dívidas"`

### Task 6: Tela Dívidas (lista)

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Debts.tsx`
- Test: `src/test/dividasLista.test.tsx` (hook e `lib/dividasBanco` simulados)

- [ ] **Step 1: Testes** — descrição "O que você deve e o que te devem, parcela por parcela." e "Nova dívida"; resumo;
  aba Todas / Eu devo / Me devem (Me devem só mostra `rafael`); grupos "Atrasadas · 1" (título `text-destructive`),
  "Próximos 30 dias · 2", "Depois · 1" e "Quitadas e renegociadas · 1" recolhido; "Ordenar" (`<select>` nativo:
  Vencimento mais próximo, Maior restante, Prioridade); Pagar abre a janela e registrar chama `pagarDivida` e
  `recarregar`; vazio: `EmptyState` "Nenhuma dívida ou empréstimo" com "Nova dívida"; pé com a nota do spec.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup.
- [ ] **Step 4: Rodar** — o arquivo, `src/test/flowAdjustments.test.ts`, `src/test/estrutura.test.ts`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Dívidas reorganizada"`

### Task 7: Tela da dívida

**Files:**
- Modify (reescrever): `src/modules/financas/pages/DebtDetail.tsx`
- Modify: `src/test/flowAdjustments.test.ts` (sai `DebtDetail.tsx` da lista "mostra Pendente em amarelo": a tela nova
  não tem o rótulo "Pendente"; ganha "A vencer" em cinza)
- Test: `src/test/dividaDetalhe.test.tsx`

- [ ] **Step 1: Testes** — link "Dívidas & Empréstimos"; `h2` "Empréstimo pessoal"; "Empréstimo · Banco Inter · você
  deve · desde 05/08/2026"; botões Registrar pagamento, Renegociar, Editar (`aria-label="Editar dívida"`); aviso "A
  parcela 4 venceu em 05/12/2026 (há 16 dias)." com "Pagar agora"; resumo ("R$ 4.610,70", "25% pago", "R$ 5.000,00 +
  juros R$ 1.049,20 + IOF R$ 98,40", "3 de 12 parcelas"); parcelas, condições, simular e pagamentos; Desfazer chama
  `desfazerPagamentoDivida`; Renegociar chama `renegociarDivida` e leva à nova (`/debts/<id novo>`); renegociada:
  "Renegociada em … : continua em <nome>" com link, sem Registrar pagamento/Renegociar; nascida de renegociação:
  "Nasceu da renegociação de <nome>" e Editar com `travarValores`; Excluir chama `excluirDivida` e volta para `/debts`;
  id inexistente: `EmptyState` "Dívida não encontrada".
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup.
- [ ] **Step 4: Rodar** — o arquivo, `flowAdjustments`, `debtCounterpart`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela da dívida"`

### Task 8: Transações — pagamento de dívida só de leitura

**Files:**
- Modify: `src/modules/financas/pages/Transactions.tsx` (lê `debt_payments` com `transaction_id, debt_id`; abrir a linha
  de um pagamento de dívida leva a `/debts/<debt_id>`), `src/modules/financas/components/transacoes/TransacoesTabela.tsx`
  (link "Dívida" como o "Investimento")
- Test: `src/test/transacoesTela.test.tsx` (caso novo)

- [ ] **Step 1: Teste** — a tabela com `dividaDaTransacao` (`Map` tx → dívida) mostra, na linha do pagamento, o link
  "Dívida" para `/debts/d1`; clicar na linha chama `onOpen` (a tela decide ir para a dívida); fonte de
  `Transactions.tsx` leva a `navigate(\`/debts/${...}\`)` para essas linhas.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): pagamento de dívida leva à dívida no extrato"`

### Task 9: Fechamento

**Files:**
- Modify: `CLAUDE.md` (Tabelas: nota de Dívidas: pagar, desfazer, renegociar e excluir só pelas funções `debt_*`; a
  trava das transações de dívida; `renegotiated_from`)

- [ ] **Step 1:** CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run --testTimeout=30000`, `tsc`, `eslint` nos mexidos,
  `npm run build`. Expected: verde.
- [ ] **Step 3: Olhar no app** — se o navegador conectado não alcançar o servidor local, anotar (como em Investimentos).
- [ ] **Step 4: Commit** — `git commit -am "docs: funções de dívida no CLAUDE.md"`
