# Agenda de pagamentos reorganizada — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Agenda (`/schedule`) no visual novo (resumo do mês, Calendário ou Lista, painéis Atrasados e dia), com o
compromisso pago por uma conta (ou "fora do app") pelas funções do banco, e com pagar parcela, fatura, transação
pendente e aporte direto dela.

**Architecture:** Uma migration (colunas `transaction_id`, `paid_amount`, `recurrence_day`; `schedule_pay`,
`schedule_undo`; trava em `transactions` e em `scheduled_payments`). As regras numa lib pura (`lib/agenda.ts`), que
monta os itens a partir de compromissos, transações pendentes, dívidas (`lib/dividas.ts`) e faturas
(`lib/faturas.ts`). Chamadas ao banco em `lib/agendaBanco.ts` e leitura num hook (`useAgenda`). Tela fina
(`pages/Schedule.tsx`, reescrita) sobre peças em `components/agenda/`, reaproveitando `PagamentoDialog` (Dívidas) e
`PagarFaturaDialog` (Cartões).

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem tipos, RLS
por usuário), zod, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md`

## Global Constraints

- Ramo `flow-financas-agenda`, worktree `.claude/worktrees/flow-agenda` (`.env` já copiado). Antes da Task 1:
  `npm ci`. Nada de push no `main`.
- `scheduled_payments` real (diagnóstico de 21/12): `id, created_at, description, amount, due_date, is_paid (nulo =
  falso), paid_at timestamptz, recurrence (nulo = once; once|weekly|monthly|yearly), type (payable|receivable),
  category_id, user_id, family_id`. **Não existe `status`** nem observação. O app nunca grava `is_paid`, `paid_at`,
  `paid_amount`, `transaction_id`, `recurrence_day` nem `status`.
- pt-BR com acentos; dinheiro `R$ 1.234,56`; datas `DD/MM` e `DD/MM/AAAA`. Formatos de
  `components/cartoes/cartao.ts` (`brl`, `diaMes`, `dataCompleta`, `plural`, `hojeLocalIso`, `quandoEm`), reexportados
  por `components/agenda/formato.ts` (como `components/dividas/formato.ts`). Campo de dinheiro:
  `CampoDinheiro` + `digitosDoValor`/`valorDe` de `components/investimentos/`; classes `campo`, `rotulo`, `dica` de
  `transacoes/formulario`.
- Cor: atrasado vermelho (`destructive`), a receber com o valor verde (`success`) e "+R$", números em JetBrains Mono,
  pago apagado (`muted-foreground`) com ✓, fechamento em itálico. Sem faixa lateral, sem emoji, sem selo "Pendente".
  Sem hex nem paleta do Tailwind fora de `lib/` (`noHardcodedColors`). Vidro `rounded-xl`/`rounded-2xl`.
- Componentes base: `PageHeader`, `SegmentedControl` (Calendário/Lista; Tipo e Repete nas janelas), `GroupedList`
  (Lista, "Pagos e recebidos" recolhido), `EmptyState`, `PageSkeleton`.
- Hoje do app: `hojeLocalIso()`; nas funções, `p_hoje` (o banco está em UTC). `paid_at` lido como o dia de São Paulo.
- **Ruling do plano:** transferência entre contas pendente (sem `investment_id`) sai da Agenda (é neutra, como na
  projeção da Visão geral, `lib/projectedCash.ts`); aporte agendado (`transfer`, `investment_id`,
  `transfer_direction = 'out'`) fica, com "Confirmar aporte".
- **Ruling do plano:** no resumo, Atrasados e Próximos 7 dias somam só o que é a pagar ("contas"), sem fechamento; a
  Lista mostra os dois sentidos. Os números do mockup fecham assim.
- Fica onde está: `pages/Schedule.tsx` (`estrutura.test.ts`).
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run --testTimeout=30000`; tipos
  `npx tsc --noEmit -p tsconfig.app.json`; lint `npx eslint <arquivos mexidos>`; `npm run build`. Radix Select no
  jsdom é lento: teste que abre Select com 15 s.

## Review Focus

1. Compromisso **a receber**: transação `income`, botão "Receber", "Recebi fora do app", "Para qual conta entra o
   dinheiro", texto "entra no saldo". → Tasks 1 e 5.
2. Mês visto ≠ mês de hoje: Atrasados continua global; num mês futuro Hoje e Próximos 7 dias ficam vazios e tudo vai
   para Depois; o resumo é o do mês visto. → Task 2.
3. Compromisso **pago** na edição: o formulário não manda campos de pagamento; excluir avisa que o pagamento fica em
   Transações; desfazer diz se o dinheiro volta para a conta ou "nenhuma conta muda". → Tasks 3, 5 e 6.
4. "Todo mês" no dia 31 e "todo ano" em 29/02: 31/01 → 28/02 → 31/03; 29/02/2028 → 28/02/2029 → 29/02/2032. → Tasks 1
   (PGlite) e 2.
5. Dívida com duas parcelas atrasadas: as duas em Atrasados, só a mais antiga com "Pagar", a outra "Ver dívida". →
   Task 2.

---

### Task 1: Migration das funções da Agenda

**Files:**
- Create: `supabase/migrations/20261221130000_schedule_pay.sql`
- Test: `src/test/migrationSchedulePay.test.ts` (padrão de `migrationDebtRpcs.test.ts`)
- Fora do repositório: `scratchpad/pglite/agenda.mjs` (a partir de `dividas.mjs`)

**Interfaces:**
- Produces (SQL):
  ```sql
  column public.scheduled_payments.transaction_id uuid references public.transactions (id) on delete set null
  column public.scheduled_payments.paid_amount numeric
  column public.scheduled_payments.recurrence_day smallint check (recurrence_day between 1 and 31)
  function public.schedule_pay(p_id uuid, p_amount numeric, p_date date, p_account_id uuid default null,
    p_category_id uuid default null, p_notes text default null, p_hoje date default null) returns uuid  -- id da transação ou nulo
  function public.schedule_undo(p_id uuid) returns void
  function public.guard_schedule_tx() + trigger trg_guard_schedule_tx before update or delete on public.transactions
  function public.guard_scheduled_payment() + trigger trg_guard_scheduled_payment before insert or update on public.scheduled_payments
  ```

- [ ] **Step 1: Testes** (`migrationSchedulePay.test.ts`, lendo o SQL sem comentários)
  - `begin;` … `notify pgrst, 'reload schema';\s*commit;`; não cita `family`; nenhum `update public.scheduled_payments
    set` com `status`.
  - As três colunas com `add column if not exists` e os tipos acima.
  - As duas funções: `security definer set search_path = public`, `auth.uid()`; grants para `authenticated` com
    `schedule_pay(uuid, numeric, date, uuid, uuid, text, date)` e `schedule_undo(uuid)`; `revoke ... from public, anon`.
  - `schedule_pay`: posse (`user_id = auth.uid()`) do compromisso, da conta e da categoria; "ja esta pago"; categoria
    obrigatória com conta; insere em `transactions` com `case when ... 'receivable' then 'income' else 'expense' end`
    e `'paid'`; `at time zone 'America/Sao_Paulo'`; `set_config('app.schedule_ctx', 'on', true)`; insere o próximo em
    `scheduled_payments` com `recurrence_day`.
  - `schedule_undo`: apaga de `transactions` com `user_id = auth.uid()`; zera `paid_amount` e `transaction_id`.
  - `guard_schedule_tx`: com `app.schedule_ctx` passa; `scheduled_payments where transaction_id = old.id` recusa
    `DELETE` e mudança de `amount`, `type`, `status`, `date` (`is distinct from`).
  - `guard_scheduled_payment`: fora do marcador recusa `is_paid`, `paid_at`, `paid_amount`, `transaction_id` mudando
    (no insert: preenchidos) e põe `recurrence_day` = dia de `due_date` no insert e quando `due_date` muda.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/migrationSchedulePay.test.ts`. Expected: FAIL.
- [ ] **Step 3: Escrever a migration** como o spec ("Banco"), no molde de `20261221120000_debt_rpcs.sql`. `p_hoje`:
  `coalesce(p_hoje, current_date)`, recusa fora de `current_date ± 1`; `p_date` até `v_hoje`; valor > 0. Próximo:
  semana `due_date + 7`; mês/ano: primeiro dia do mês + 1 (ou 12) meses e o dia `least(coalesce(recurrence_day, dia
  de due_date), último dia daquele mês)`; não cria se já houver um igual (descrição, tipo, data, mesmo usuário).
  Cabeçalho: o diagnóstico de 21/12 resumido e o de depois (as três colunas, as duas funções, os dois gatilhos).
- [ ] **Step 4: Rodar** — o arquivo. Expected: PASS.
- [ ] **Step 5: PGlite** — `agenda.mjs` com a `scheduled_payments` real (sem `status`), `accounts`, `categories`,
  `transactions` (com `notes`, `category_id`, `account_id`), `auth.uid()` simulado e a migration. Cenários: pagar pela
  conta (a pagar e a receber), fora do app, já pago, valor 0, data depois de hoje, conta e compromisso de outro,
  categoria faltando; desfazer (a transação some, o próximo fica; pagar de novo não duplica o próximo); 31/01 → 28/02 →
  31/03; 29/02/2028 → 28/02/2029 e 28/02/2031 (dia 29) → 29/02/2032; semana; uma vez sem próximo; trava da transação
  (valor e apagar recusados, conta livre, solta depois de excluir o compromisso); trava do compromisso (`is_paid` por
  fora e insert já pago recusados; descrição livre; `recurrence_day` no insert e ao mudar o vencimento); `paid_at` no
  dia certo em São Paulo. Run: `node agenda.mjs`. Expected: todos ok.
- [ ] **Step 6: Commit** — `git add supabase/migrations/20261221130000_schedule_pay.sql src/test/migrationSchedulePay.test.ts && git commit -m "feat(financas): funções da Agenda no banco"`

### Task 2: Regras (`lib/agenda.ts`)

**Files:**
- Create: `src/modules/financas/lib/agenda.ts`
- Test: `src/test/agenda.test.ts`

**Interfaces:**
- Consumes: `Divida`, `vencimentoParcela`, `proximaParcela`, `restante`, `diasEntre`, `somarMeses` (`lib/dividas.ts`);
  `Fatura` (`lib/faturas.ts`).
- Produces:
  ```ts
  export type Recorrencia = "once" | "weekly" | "monthly" | "yearly";
  export type Compromisso = { id: string; description: string; amount: number; due_date: string; type: "payable" | "receivable";
    recurrence: Recorrencia; recurrence_day: number | null; category_id: string | null; is_paid: boolean;
    paid_at: string | null; paid_amount: number | null; transaction_id: string | null; conta_id: string | null }; // conta da transação
  export type TransacaoPendente = { id: string; description: string | null; amount: number; date: string; type: string;
    transfer_direction: string | null; investment_id: string | null; account_id: string | null; repasse_id: string | null };
  export type CartaoAgenda = { id: string; name: string; faturas: Fatura[] };
  export type DadosAgenda = { compromissos: Compromisso[]; transacoes: TransacaoPendente[]; dividas: Divida[]; cartoes: CartaoAgenda[];
    contas: { id: string; name: string }[]; categorias: { id: string; name: string; type: string | null }[] };
  export type Origem = "compromisso" | "transacao" | "aporte" | "parcela" | "fatura" | "fechamento";
  export type Acao = "pagar_compromisso" | "desfazer_compromisso" | "pagar_transacao" | "confirmar_aporte"
    | "pagar_parcela" | "ver_divida" | "pagar_fatura" | "ver_fatura" | null;
  export type ItemAgenda = { chave: string; origem: Origem; nome: string; detalhe: string; valor: number; data: string;
    sentido: "pagar" | "receber"; pago: boolean; acao: Acao;
    compromisso?: Compromisso; transacao?: TransacaoPendente; divida?: Divida; fatura?: Fatura; cartao?: { id: string; name: string } };
  export type Mes = { inicio: string; fim: string };
  export const mesDe: (iso: string) => Mes;                                    // "2026-12-21" → 2026-12-01..2026-12-31
  export const diaEmSaoPaulo: (instante: string) => string;                    // timestamptz → AAAA-MM-DD
  export const proximoVencimento: (c: Pick<Compromisso, "due_date" | "recurrence" | "recurrence_day">) => string | null;
  export const ROTULO_RECORRENCIA: Record<Recorrencia, string>;                // once "uma vez", weekly "toda semana", monthly "todo mês", yearly "todo ano"
  export const montarItens: (dados: DadosAgenda, hojeIso: string, mes: Mes) => ItemAgenda[];
  export const atrasado: (item: ItemAgenda, hojeIso: string) => boolean;      // !pago, data < hoje, nunca fechamento
  export const resumoDoMes: (itens: ItemAgenda[], hojeIso: string, mes: Mes) => { aPagar: number; aPagarQtd: number; jaPago: number;
    aReceber: number; aReceberQtd: number; jaRecebido: number; atrasados: { valor: number; qtd: number; diasMaisAntigo: number };
    proximos7: { valor: number; qtd: number; ate: string } };
  export const gruposDaLista: (itens: ItemAgenda[], hojeIso: string, mes: Mes) => Record<"atrasados" | "hoje" | "proximos7" | "depois" | "pagos", ItemAgenda[]>;
  export const itensDoDia: (itens: ItemAgenda[], dia: string) => ItemAgenda[];
  export const semanasDoMes: (mes: Mes) => { dia: string; doMes: boolean }[][];   // domingo primeiro
  ```
  Regras de `montarItens` (ordenados por data, depois nome; entra o que cai no mês, mais o não pago até hoje + 7):
  - compromisso: `c:<id>`; nome = descrição; detalhe = `compromisso · <recorrência, menos "uma vez"> · <categoria>`;
    valor = pago ? `paid_amount ?? amount` : `amount`; ação `desfazer_compromisso` ou `pagar_compromisso`.
  - transação: `t:<id>`; `income` receber, `expense` pagar, ação `pagar_transacao`, detalhe `transação · a receber ·
    <conta>` (sem "a receber" no que sai); aporte (`transfer` + `investment_id` + `out`): origem `aporte`, detalhe
    `aporte agendado`, ação `confirmar_aporte`; as outras transferências não entram.
  - dívida ativa parcelada: `p:<id>:<k>` para cada parcela k (vence `vencimentoParcela`), paga se `k ≤
    installments_paid`; detalhe `parcela k/n`; valor da próxima = `proximaParcela().valor`, das outras
    `installment_amount`; ação: paga → `null`, `k = installments_paid + 1` → `pagar_parcela`, senão `ver_divida`. Sem
    parcelas: um item no `due_date` com o `restante`, detalhe `dívida`, ação `pagar_parcela`. `they_owe` → receber.
  - fatura: `f:<cartão>:<fechamento>`, nome `Fatura do <cartão>`, no vencimento; valor = paga ? `total` : `pendente`
    (pula se 0 e não paga); ação `a_pagar`/`vencida` → `pagar_fatura`, `aberta`/`proxima` → `ver_fatura`, paga →
    `null`. Fechamento (aberta e próxima com total > 0): `x:<cartão>:<fechamento>`, nome `Fecha a fatura do <cartão>`,
    valor = `total`, ação `ver_fatura`; entra só no mês ou de hoje a hoje + 7; nunca soma no resumo.
  Grupos: Atrasados de todos os meses; Hoje, Próximos 7 dias (amanhã até hoje + 7) e Depois só do mês visto e não
  pagos; Pagos do mês visto; fechamento de antes de hoje fica fora.

- [ ] **Step 1: Testes** — hoje `2026-12-21`, mês dezembro, a fixture do mockup:
  compromissos `spotify` (payable 21,90, 21/12, monthly, Assinaturas), `academia` (payable 119,90, 22/12, monthly),
  `internet` (pago, 119,90, 10/12, `paid_at "2026-12-10T15:00:00+00:00"`), `aluguel` (pago, 1.800, 15/12,
  `paid_amount` nulo), `salario` (receivable pago 6.500, 05/12); transações `luz` (expense 214,37, 10/12, conta Itaú),
  `freelance` (income 1.200, 21/12, "Freelance · Studio Ana", Itaú), `aporte` (transfer out, `investment_id`, 1.000,
  26/12, "Aporte · Tesouro Selic"), `transferencia` (transfer sem investimento, 500, 20/12); dívidas `emprestimo` e
  `moto` da fixture de `dividas.test.ts`; cartão Nubank com a fatura aberta (fecha 23/12, vence 30/12, total e
  pendente 2.341,80).
  ```ts
  expect(resumoDoMes(itens, hoje, dez)).toEqual({ aPagar: 4900.17, aPagarQtd: 7, jaPago: 1919.9, aReceber: 1200, aReceberQtd: 1,
    jaRecebido: 6500, atrasados: { valor: 726.67, qtd: 2, diasMaisAntigo: 16 }, proximos7: { valor: 1831.7, qtd: 4, ate: "2026-12-28" } });
  const g = gruposDaLista(itens, hoje, dez);
  expect(g.atrasados.map((i) => i.nome)).toEqual(["Empréstimo pessoal", "Conta de luz"]);
  expect(g.hoje.map((i) => i.nome)).toEqual(["Freelance · Studio Ana", "Spotify"]);   // mesma data: por nome
  expect(g.proximos7.map((i) => i.origem)).toEqual(["compromisso", "fechamento", "aporte", "parcela"]);
  expect(g.depois.map((i) => i.nome)).toEqual(["Fatura do Nubank"]);
  expect(g.pagos).toHaveLength(3);
  expect(itens.find((i) => i.nome === "Spotify")?.detalhe).toBe("compromisso · todo mês · Assinaturas");
  expect(itens.some((i) => i.transacao?.id === "transferencia")).toBe(false);
  expect(proximoVencimento({ due_date: "2027-01-31", recurrence: "monthly", recurrence_day: 31 })).toBe("2027-02-28");
  expect(proximoVencimento({ due_date: "2027-02-28", recurrence: "monthly", recurrence_day: 31 })).toBe("2027-03-31");
  expect(proximoVencimento({ due_date: "2027-01-31", recurrence: "monthly", recurrence_day: null })).toBe("2027-02-28");
  expect(proximoVencimento({ due_date: "2026-12-29", recurrence: "weekly", recurrence_day: 29 })).toBe("2027-01-05");
  expect(proximoVencimento({ due_date: "2028-02-29", recurrence: "yearly", recurrence_day: 29 })).toBe("2029-02-28");
  expect(proximoVencimento({ due_date: "2031-02-28", recurrence: "yearly", recurrence_day: 29 })).toBe("2032-02-29");
  expect(proximoVencimento({ due_date: "2026-12-21", recurrence: "once", recurrence_day: 21 })).toBeNull();
  expect(diaEmSaoPaulo("2026-12-22T02:00:00+00:00")).toBe("2026-12-21");
  expect(semanasDoMes(mesDe("2026-12-01"))[0][0]).toEqual({ dia: "2026-11-29", doMes: false });
  expect(semanasDoMes(mesDe("2026-12-01")).at(-1)!.at(-1)).toEqual({ dia: "2027-01-02", doMes: false });
  ```
  - Pago com `paid_amount` 231 e `amount` 200: valor 231 e soma 231 em "já pago".
  - Janeiro visto (hoje ainda 21/12): `atrasados` com os mesmos 2; `hoje` e `proximos7` vazios; a parcela 5 do
    empréstimo (05/01) em `depois`; resumo de janeiro soma a parcela 5.
  - Empréstimo com `installments_paid 2`: parcelas 3 (05/11) e 4 (05/12) atrasadas; a 3 `pagar_parcela`, a 4
    `ver_divida`.
  - `they_owe` vira `receber`; fatura `vencida` é atrasada com `pagar_fatura`; fatura paga entra em `pagos` com o total.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/agenda.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** com somas em centavos e datas em ISO local.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/agenda.ts src/test/agenda.test.ts && git commit -m "feat(financas): regras da Agenda"`

### Task 3: Dados — funções e hook

**Files:**
- Create: `src/modules/financas/lib/agendaBanco.ts`, `src/modules/financas/hooks/useAgenda.ts`
- Modify: `src/test/investimentosLigacoes.test.tsx` (sai o bloco "Agenda", que lia o texto da tela antiga; o mesmo
  comportamento passa a ser testado em `agendaDados.test.ts`)
- Test: `src/test/agendaDados.test.ts` (cliente simulado com `Proxy`, como `dividasDados.test.ts`)

**Interfaces:**
- Consumes: Task 1 (funções), Task 2 (tipos), `paraDivida` (`hooks/useDividas.ts`), `lerComprasDosCartoes`
  (`components/cartoes/carga.ts`), `montarFaturas`, `settleMovement` (`lib/invest.ts`), `patchAoMarcarPago`
  (`lib/transacoes.ts`).
- Produces:
  ```ts
  // lib/agendaBanco.ts — cada uma devolve { error?: string }
  pagarCompromisso(p: { id: string; amount: number; date: string; accountId: string | null; categoryId: string | null; notes: string | null }): Promise<{ transacaoId?: string | null; error?: string }>;
  desfazerCompromisso(id: string): Promise<{ error?: string }>;
  salvarCompromisso(p: { id: string | null; userId: string; description: string; amount: number; dueDate: string;
    type: "payable" | "receivable"; recurrence: Recorrencia; categoryId: string | null }): Promise<{ error?: string }>;
  excluirCompromisso(id: string): Promise<{ error?: string }>;
  marcarTransacaoPaga(tx: TransacaoPendente, hojeIso: string): Promise<{ error?: string }>;
  // hooks/useAgenda.ts
  export const paraCompromisso: (r: Record<string, unknown>) => Compromisso;
  useAgenda(userId: string | undefined, mes: Mes, hojeIso: string): { carregando: boolean; erro: boolean; dados: DadosAgenda; recarregar: () => Promise<void> };
  ```
  Leituras do hook: `scheduled_payments` do mês (`*`) e os não pagos até hoje + 7 (`.not("is_paid", "is", true)`),
  juntos sem repetir; as contas das transações dos pagos (`transactions` `id, account_id` com `in` nos
  `transaction_id`) viram `conta_id`; `transactions` pendentes sem cartão do mês e até hoje + 7 (`id, description,
  amount, date, type, transfer_direction, investment_id, account_id, repasse_id`); `debts` ativas (`*`, `paraDivida`);
  `cards` (`id, name, closing_day, due_day`) e `lerComprasDosCartoes(ids, "id, card_id, amount, status, date",
  hojeIso)` → `montarFaturas` por cartão com ciclo; `accounts` (`id, name`); `categories` (`id, name, type`).

- [ ] **Step 1: Testes** — `pagarCompromisso` chama `rpc("schedule_pay", { p_id, p_amount, p_date, p_account_id,
  p_category_id, p_notes, p_hoje })` (com `Date` fixo, `p_hoje: "2026-12-21"`); `desfazerCompromisso` chama
  `rpc("schedule_undo", { p_id })`; erro do banco volta como `{ error }`; `salvarCompromisso` sem id faz `insert` com
  `user_id` e só `description, amount, due_date, type, recurrence, category_id`; com id faz `update(...).eq("id", id)`
  com os mesmos campos (nenhum `is_paid`, `paid_at`, `paid_amount`, `transaction_id`, `recurrence_day`, `status`);
  `marcarTransacaoPaga` num aporte chama `settleMovement` e não faz `update`; numa despesa futura (28/12) faz
  `update({ status: "paid", date: "2026-12-21" }).eq("id", ...)`; `paraCompromisso` normaliza números, `is_paid` nulo
  → `false`, `recurrence` nula → `"once"`, colunas novas ausentes (antes da migration) → `null`; `useAgenda` junta o
  compromisso que aparece nas duas leituras uma vez só, monta as faturas do cartão e põe `conta_id` no pago.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** `p_hoje` com o `hojeLocalIso` local (como `dividasBanco.ts`).
- [ ] **Step 4: Rodar** — o arquivo, `investimentosLigacoes.test.tsx`, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): leitura e funções da Agenda"`

### Task 4: Peças da tela

**Files:**
- Create em `src/modules/financas/components/agenda/`: `formato.ts`, `AgendaResumo.tsx`, `AgendaLinha.tsx`,
  `AgendaPainel.tsx`, `AgendaCalendario.tsx`, `AgendaLista.tsx`
- Test: `src/test/agendaTela.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  ```ts
  // formato.ts: reexporta brl, diaMes, dataCompleta, plural, hojeLocalIso, quandoEm; e
  valorCurto(v: number): string;                 // 6500 → "6.500", 512.3 → "512,30"
  rotuloDaAcao(item: ItemAgenda): string | null; // Pagar/Receber, Confirmar aporte, Pagar fatura, Ver dívida, Ver fatura, Desfazer
  nomeDoMes(mes: Mes): string;                   // "Dezembro de 2026"
  AgendaResumo({ resumo: ReturnType<typeof resumoDoMes>; mes: Mes })
  AgendaLinha({ item: ItemAgenda; hojeIso: string; jeito: "painel" | "lista"; comBotao: boolean;
    onAcao: (item: ItemAgenda) => void; onEditar?: (c: Compromisso) => void })
  AgendaPainel({ titulo: string; tom?: "destructive"; total?: number; itens: ItemAgenda[]; hojeIso: string; vazio: string;
    onAcao; onEditar; rodape?: ReactNode })
  AgendaCalendario({ mes: Mes; itens: ItemAgenda[]; hojeIso: string; diaEscolhido: string; onEscolher: (dia: string) => void })
  AgendaLista({ grupos: ReturnType<typeof gruposDaLista>; hojeIso: string; onAcao; onEditar })
  ```

- [ ] **Step 1: Testes** (fixture da Task 2)
  - `AgendaResumo`: "A pagar em dezembro", "R$ 4.900,17", "7 em aberto · R$ 1.919,90 já pago"; "A receber em
    dezembro", "R$ 1.200,00", "1 em aberto · R$ 6.500,00 já recebido"; "Atrasados", "R$ 726,67" (`text-destructive`),
    "2 contas · a mais antiga há 16 dias"; "Próximos 7 dias", "R$ 1.831,70", "4 contas até 28/12". Sem atrasados: "R$
    0,00" sem vermelho e "nenhuma conta".
  - `AgendaLinha` (painel): parcela atrasada "Empréstimo pessoal", "parcela 4/12 · venceu 05/12 (há 16 dias)" e botão
    "Pagar" que chama `onAcao`; freelance "transação · a receber · Itaú", "+R$ 1.200,00" (`text-success`), "Receber";
    Spotify com lápis `aria-label="Editar Spotify"` que chama `onEditar`; pago "Desfazer". (lista): "05/12 · parcela
    4/12 · há 16 dias"; academia "22/12 · amanhã · compromisso"; `comBotao false`: a linha inteira é o botão
    (`aria-label="Pagar Academia"`); item sem ação não é clicável.
  - `AgendaCalendario`: cabeçalho "Dom" … "Sáb"; 35 dias de 29/11 a 02/01; a célula 21 tem "Spotify" e "+1.200"
    (`text-success`); a 05 tem "Empréstimo pessoal" com `bg-destructive/15`; a 10 "Internet" com "✓"; a 23 "Fecha a
    fatura do Nubank" em `italic`; clicar no 22 chama `onEscolher("2026-12-22")`; o dia escolhido tem
    `aria-pressed="true"`; célula com mais de 3 itens mostra "+N".
  - `AgendaLista`: títulos "Atrasados · 2" (`text-destructive`), "Hoje · 2", "Próximos 7 dias · 4", "Depois · 1",
    "Pagos e recebidos · 3" recolhido; grupo vazio some.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup (linhas `flex-wrap`; valor em cima do botão no painel).
- [ ] **Step 4: Rodar** — o arquivo, `noHardcodedColors`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src/modules/financas/components/agenda src/test/agendaTela.test.tsx && git commit -m "feat(financas): peças da Agenda"`

### Task 5: Janelas — pagar compromisso e o formulário

**Files:**
- Create em `components/agenda/`: `PagarCompromissoDialog.tsx`, `CompromissoDialog.tsx`
- Test: `src/test/agendaJanelas.test.tsx`

**Interfaces:**
- Consumes: Tasks 2 e 3 (tipos).
- Produces:
  ```ts
  export type NovoPagamentoCompromisso = { amount: number; date: string; accountId: string | null; categoryId: string | null; notes: string | null };
  PagarCompromissoDialog({ open, onOpenChange, compromisso: Compromisso | null; contas: { id: string; name: string }[];
    categorias: { id: string; name: string; type: string | null }[]; hojeIso: string; onPagar: (p: NovoPagamentoCompromisso) => Promise<boolean> })
  export type DadosCompromisso = { description: string; amount: number; dueDate: string; type: "payable" | "receivable"; recurrence: Recorrencia; categoryId: string | null };
  CompromissoDialog({ open, onOpenChange, compromisso: Compromisso | null; categorias; hojeIso: string;
    onSalvar: (d: DadosCompromisso) => Promise<boolean>; onExcluir: () => Promise<boolean> })
  ```
  Categorias da janela: as do tipo (`expense` para a pagar, `income` para a receber), como em Transações.

- [ ] **Step 1: Testes**
  - `PagarCompromissoDialog` (Spotify): título "Pagar compromisso", "Spotify · todo mês · vence hoje, 21/12/2026"; Valor
    começa em "R$ 21,90"; Data em hoje; "De qual conta sai o dinheiro" na primeira conta; Categoria em Assinaturas;
    "Paguei fora do app" com "Não mexe em conta: só marca o compromisso como pago."; o texto "Vira uma transação paga
    em Transações, na categoria Assinaturas: sai do saldo da conta e entra nas despesas do mês."; pé "Próximo:
    21/01/2027"; "Registrar pagamento" chama `onPagar({ amount: 21.9, date: "2026-12-21", accountId: "nubank",
    categoryId: "assinaturas", notes: null })`. Fora do app: conta, categoria e observação somem e chama com
    `accountId: null, categoryId: null, notes: null`. Sem categoria: "Escolha a categoria" e não chama. Data depois de
    hoje: "A data não pode ser depois de hoje". Uma vez: sem "Próximo".
  - A receber (salário em aberto): "Receber compromisso", "Para qual conta entra o dinheiro", "Recebi fora do app",
    "… entra no saldo da conta e nas receitas do mês.", "Registrar recebimento".
  - `CompromissoDialog` novo: "Novo compromisso", "Uma conta que vence numa data, uma vez ou repetindo. Com juros ou
    parcelas, use Dívidas & Empréstimos." (link `/debts`); Tipo "A pagar"/"A receber"; Repete "Uma vez", "Toda semana",
    "Todo mês", "Todo ano"; com Todo mês e vence 31/01/2027: "Ao pagar, o próximo é criado sozinho para 28/02/2027.";
    Categoria com "É a categoria da transação que nasce quando você paga."; "Criar compromisso" chama `onSalvar({
    description: "Academia", amount: 119.9, dueDate: "2026-12-22", type: "payable", recurrence: "monthly", categoryId:
    "saude" })`; sem descrição ou valor 0: erro e não chama. Edição de um pago: "Já foi pago: mudar aqui não mexe no
    pagamento feito."; "Excluir" confirma com "O pagamento já feito continua em Transações." e chama `onExcluir`; não
    pago: confirmação sem essa frase.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** no visual de `components/dividas/PagamentoDialog.tsx`.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src/modules/financas/components/agenda src/test/agendaJanelas.test.tsx && git commit -m "feat(financas): janelas da Agenda"`

### Task 6: Tela Agenda

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Schedule.tsx`
- Modify: `src/test/flowAdjustments.test.ts` (sai `Schedule.tsx` da lista "mostra Pendente em amarelo")
- Test: `src/test/agendaPagina.test.tsx` (hook e `lib/agendaBanco`, `lib/dividasBanco` simulados)

**Interfaces:**
- Consumes: Tasks 2–5; `PagamentoDialog` + `pagarDivida`; `PagarFaturaDialog`; `usePreferencia`; `useIsMobile`.
- Vista: `usePreferencia<"calendario" | "lista" | null>("flow.agenda.vista", null)`; sem escolha, Lista no celular e
  Calendário no computador. `?dia=AAAA-MM-DD` abre no mês e no dia dele.

- [ ] **Step 1: Testes** — descrição "Tudo o que vence no mês: contas, parcelas, faturas e o que você tem a receber." e
  "Novo compromisso"; resumo; "Dezembro de 2026" com "Mês anterior"/"Próximo mês" (muda o mês pedido ao hook) e
  "Hoje"; Calendário/Lista; painéis "Atrasados · 2" com "R$ 726,67" e "Hoje · segunda, 21/12" com "2 itens"; clicar no
  dia 22 troca o painel para "Terça, 22/12"; "Ver o mês em lista" troca a vista. Ações: Pagar do Spotify abre a janela e
  registrar chama `pagarCompromisso` e `recarregar`; Desfazer confirma com "O dinheiro volta para a conta Nubank e a
  transação sai de Transações." (sem conta: "Nenhuma conta muda.") e chama `desfazerCompromisso`; Receber do
  freelance chama `marcarTransacaoPaga`; Pagar da parcela abre "Registrar pagamento" (Dívidas) e chama `pagarDivida`;
  Pagar fatura abre a janela de Cartões; Ver fatura leva a `/cards/<id>`; Ver dívida a `/debts/<id>`; lápis abre
  "Editar compromisso" e salvar chama `salvarCompromisso` com o id. `?dia=2027-01-05` abre em "Janeiro de 2027" com o
  painel do dia 05. Erro: `EmptyState` "Não foi possível carregar a agenda". Pé com a nota do mockup.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup; toasts curtos ("Pago", "Próximo criado para dd/mm/aaaa" quando repete,
  "Aporte confirmado", "Pagamento desfeito").
- [ ] **Step 4: Rodar** — o arquivo, `flowAdjustments`, `estrutura`, `semLovable`, `noHardcodedColors`, `tsc`,
  `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Agenda reorganizada"`

### Task 7: Ligações — Transações e Visão geral

**Files:**
- Modify: `src/modules/financas/pages/Transactions.tsx` (lê `scheduled_payments` `transaction_id, due_date` com
  `transaction_id` não nulo, erro ignorado; abrir a linha leva a `/schedule?dia=<due_date>`),
  `src/modules/financas/components/transacoes/TransacoesTabela.tsx` (prop `compromissoDaTransacao?: Map<string,
  string>`, link "Agenda" como "Dívida"), `src/modules/financas/lib/monthResult.ts` (`agendaIncome` soma
  `receivable`, `agendaExpense` soma `payable`)
- Test: `src/test/transacoesTela.test.tsx` (caso novo), `src/test/monthResult.test.ts` (fixture com
  `receivable`/`payable`)

- [ ] **Step 1: Testes** — a tabela com `compromissoDaTransacao` mostra o link "Agenda" para `/schedule?dia=2026-12-21`;
  a fonte de `Transactions.tsx` leva a `navigate(\`/schedule?dia=${...}\`)`; `summarizeMonthExtras` com `[receivable
  400 em aberto, payable 90 em aberto, payable 60 pago, payable 10 is_paid nulo]` → `agendaIncome 400, agendaExpense
  100`.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — os dois arquivos, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): pagamento de compromisso leva à Agenda; Visão geral conta a Agenda"`

### Task 8: Fechamento

**Files:**
- Modify: `CLAUDE.md` (Tabelas: nota da Agenda — pagar e desfazer só por `schedule_pay`/`schedule_undo`, migration
  `20261221130000_schedule_pay.sql`; a trava; `scheduled_payments` não tem `status`; `recurrence_day`)

- [ ] **Step 1:** CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run --testTimeout=30000`, `tsc`, `eslint` nos mexidos,
  `npm run build`. Expected: verde.
- [ ] **Step 3: Olhar no app** — se o navegador conectado não alcançar o servidor local, anotar (como antes). Sem
  gravar nada (o `npm run dev` usa o banco real).
- [ ] **Step 4: Commit** — `git commit -am "docs: funções da Agenda no CLAUDE.md"`
