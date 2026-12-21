# Investimentos com evolução — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lista de Investimentos e tela de cada investimento no visual novo, com o gráfico investido × valor mês a
mês, pontos de valor gravados no banco ("Atualizar valores"), desfazer aporte/resgate, confirmar aporte agendado e
parar/editar o aporte recorrente.

**Architecture:** Uma migration (`investment_values`, `consolidado_em`, `_invest_recompute`, funções novas e
alteradas, reparos). As regras dos números numa lib pura (`lib/carteira.ts`), testada sem tela. Um hook
(`useInvestimentos`) lê tudo em páginas. Telas finas (`pages/Investments.tsx` reescrita e `pages/InvestmentDetail.tsx`
nova) sobre componentes em `components/investimentos/`. O cliente nunca grava `unrealized_pnl` nem `current_value`:
valores e dinheiro só pelas funções do banco.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Recharts, Supabase (cliente sem
tipos, RLS por usuário), zod, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md`

## Global Constraints

- Ramo `flow-financas-investimentos`, worktree `.claude/worktrees/flow-investimentos` (`.env` já copiado). Antes da
  Task 1: `npm ci` na worktree. Nada de push no `main`.
- Textos em pt-BR com acentos. Dinheiro `R$ 1.234,56`; datas `DD/MM` e `DD/MM/AAAA`. Formatos de
  `components/cartoes/cartao.ts` (`brl`, `ptCurrency`, `diaMes`, `dataCompleta`, `plural`, `hojeLocalIso`) são
  reusados (mesmo módulo).
- **Investido = líquido** (aporte e abertura somam `amount`, resgate subtrai `amount`, só consolidados). **Rendimento
  = valor − investido.** **% = rendimento / total aportado** (aportes + abertura, bruto); sem nada aportado, sem %.
  `amount_invested` (custo-base) nunca aparece na tela.
- Cor só pelos tokens: valor e barras em ciano (`data`/`DATA_RAMP`), investido em cinza (`CHART_COLORS.axis`),
  ganho `success`, perda `destructive`, desatualizado/sem valor conferido `warning`. Sem hex nem paleta do Tailwind
  fora de `lib/` (`noHardcodedColors.test.ts`).
- Painel `glass` com `rounded-xl`/`rounded-2xl` (nunca `rounded-lg`, `flowAdjustments.test.ts`). Abas com
  `SegmentedControl`; topo com `PageHeader`; vazio `EmptyState`; carregando `PageSkeleton`; grupo recolhido
  `GroupedList`.
- Desatualizado: mais de **35** dias desde o último ponto, ou nenhum ponto ("sem valor conferido").
- Ficam onde estão (`estrutura.test.ts`): `components/InvestmentMovementDialog.tsx`,
  `components/SchedulePlannedDialog.tsx`, `lib/invest.ts`, `lib/plannedItems.ts`, `pages/Investments.tsx`.
- Tabela nova com `user_id` e RLS `user_id = auth.uid()`, sem `family_id`. Módulo não importa outro módulo.
- O app abre sem a migration aplicada: lista sem gráfico, com aviso, e "Atualizar valores"/"Novo investimento"
  desabilitados.
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run`; tipos
  `npx tsc --noEmit -p tsconfig.app.json` (o build não confere tipos); lint só dos arquivos mexidos
  `npx eslint <arquivos>` (o `npm run lint` já falha na base); `npm run build`.

## Review Focus

1. Ponto com data passada no meio de aportes: o valor de cada mês sai do último ponto até ele, mais aportes e menos
   resgates depois; o mês do ponto fica conferido e os outros, estimados. → testes na Task 2.
2. Mesmo dia: ponto de manhã e aporte à tarde soma o aporte; aporte consolidado antes do ponto não soma. → Task 2
   (lib) e Task 1 (SQL do recálculo).
3. Investimento antigo sem ponto e sem foto: valor estimado = custo-base na data + `unrealized_pnl` de hoje; nunca
   conferido; aparece "sem valor conferido" em amarelo. → Tasks 2 e 4.
4. Resgate total: investimento encerrado (valor e custo zerados) sai da contagem, vai para "Encerrados" recolhido, e o
   rendimento dele usa o total aportado. → Tasks 2 e 6.
5. Tabela nova não aplicada (`investment_values` dá erro na leitura): a lista abre, o gráfico vira aviso e os dois
   botões que dependem dela ficam desabilitados. → Tasks 3 e 6.

---

### Task 1: Migration `investment_values`

**Files:**
- Create: `supabase/migrations/20261218120000_investment_values.sql`
- Test: `src/test/migrationInvestmentValues.test.ts` (padrão de `migrationCardBenefits.test.ts`: lê o SQL sem
  comentários, `// @vitest-environment node`)

**Interfaces:**
- Produces (SQL, para as Tasks 3, 7 e 8):
  ```sql
  table public.investment_values (id, user_id, investment_id, valor_em date, valor numeric(14,2), origem text,
    transaction_id uuid null, created_at, updated_at)
  column public.investment_movements.consolidado_em timestamptz
  function public._invest_recompute(p_investment_id uuid) returns void            -- interna
  function public.invest_set_values(p_data date, p_itens jsonb) returns int          -- [{investment_id, valor}]
  function public.invest_delete_value(p_id uuid) returns void
  function public.invest_create(p_name text, p_type text, p_institution text, p_target_value numeric,
    p_target_date date, p_notes text, p_aplicado numeric, p_vale_hoje numeric, p_data date) returns uuid
  -- mesmas assinaturas de hoje: invest_contribute, invest_redeem, invest_settle, invest_delete_movement, invest_delete
  ```

- [ ] **Step 1: Testes** (`migrationInvestmentValues.test.ts`)
  - Uma transação só: começa em `begin;`, termina em `notify pgrst, 'reload schema';\s*commit;`.
  - Tabela: `investment_id uuid not null references public.investments (id) on delete cascade`,
    `user_id uuid not null default auth.uid()`, `valor numeric(14,2) not null check (valor >= 0)`,
    `check (origem in ('manual','abertura','resgate'))`, `transaction_id uuid references public.transactions (id) on delete cascade`.
  - Índice único parcial `(investment_id, valor_em) where origem <> 'resgate'`.
  - RLS ligada e **só** política de `select` (`user_id = auth.uid()`); nenhuma `for insert|update|delete|all` nela.
  - `alter table public.investment_movements add column if not exists consolidado_em timestamptz`, o `update ... set
    consolidado_em = created_at where consolidado_em is null` e o gatilho `apply_investment_movement` recriado
    gravando `consolidado_em = now()` ao consolidar.
  - `_invest_recompute`: ordena o ponto por `valor_em desc, updated_at desc`; compara movimento com
    `date > ... or (date = ... and consolidado_em > ...)`; `revoke execute ... from public, anon, authenticated`.
  - `invest_set_values`, `invest_delete_value`, `invest_create`: `security definer set search_path = public`, exigem
    `auth.uid()`; `grant execute ... to authenticated`.
  - Cada uma de `invest_contribute`, `invest_redeem`, `invest_settle`, `invest_delete_movement` e `invest_set_values`
    chama `perform public._invest_recompute(`.
  - `invest_contribute` insere a transferência `'pending'` e só depois `update ... set status = 'paid'` (o conserto
    de agosto continua).
  - `invest_redeem` insere em `investment_values` com `'resgate'` e o id da transação; `invest_settle` atualiza
    `investment_movements` com `date = current_date`; `invest_delete_movement` apaga de `investment_values` pelo
    `transaction_id` antes de apagar a transação; `invest_delete` só bloqueia com `kind in ('aporte','resgate')`.
  - Os dois reparos estão lá, o de agosto antes do da abertura (índice no texto).
  - Não cita `family_id` (as funções copiadas deixam de gravá-lo: a coluna já aceita nulo, e `_invest_assert_owner`
    passa a ser chamada com `perform`).
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/migrationInvestmentValues.test.ts`. Expected: FAIL.
- [ ] **Step 3: Escrever a migration**, nesta ordem: tabela + índices + gatilho `set_updated_at_timestamp` + RLS;
  `consolidado_em` (coluna, backfill, `default now()`); `apply_investment_movement` (copiar de
  `20260825100100_investments_movement_trigger.sql` e acrescentar `consolidado_em = now()` no consolidar e
  `consolidado_em = null` no estorno sem apagar); reparo de agosto (o bloco `do $$` de
  `20260826110000_fix_investment_rpc_ordering.sql`); reparo da abertura; `_invest_recompute`; as funções novas; as
  alteradas (copiar o corpo atual de `20260826110000` e `20260825100300`, sem `family_id`: inserir sem a coluna);
  grants. Cabeçalho com os diagnósticos de antes (`to_regclass('public.investment_values')` nulo; movimentos presos;
  investimentos que não batem) e de depois (os mesmos, zerados).
  O recálculo (regra do spec, "Valor de hoje"):
  ```sql
  create or replace function public._invest_recompute(p_investment_id uuid)
  returns void language plpgsql security definer set search_path = public as $fn$
  declare p public.investment_values; v_depois numeric;
  begin
    select * into p from public.investment_values where investment_id = p_investment_id
      order by valor_em desc, updated_at desc limit 1;
    if not found then return; end if;
    select coalesce(sum(case m.kind when 'resgate' then -m.amount else m.amount end), 0) into v_depois
      from public.investment_movements m
      where m.investment_id = p_investment_id and m.consolidated
        and (m.date > p.valor_em or (m.date = p.valor_em and m.consolidado_em > p.updated_at));
    update public.investments set unrealized_pnl = p.valor + v_depois - amount_invested where id = p_investment_id;
  end $fn$;
  ```
  Reparo da abertura: para cada investimento com `amount_invested − Σ(invested_delta consolidado, resgate negativo) >
  0.005`, insere `kind 'abertura'`, `amount = invested_delta = diferença`, `consolidated true`,
  `date = created_at::date`, `consolidado_em = created_at`, `transaction_id`/`account_id` nulos.
  `invest_set_values`: para cada item, confere posse, `valor >= 0`, `p_data <= current_date` e `p_data >=` a menor
  data de movimento consolidado do investimento (senão `raise exception 'data antes do inicio do investimento'`);
  `insert ... on conflict (investment_id, valor_em) where origem <> 'resgate' do update set valor, origem='manual'`;
  recalcula. `invest_delete_value`: só `origem in ('manual','abertura')` do usuário, senão
  `raise exception 'desfaca o resgate para tirar este valor'`.
- [ ] **Step 4: Rodar** — `npx vitest run src/test/migrationInvestmentValues.test.ts src/test/migrationInvestRecurrence.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add supabase/migrations/20261218120000_investment_values.sql src/test/migrationInvestmentValues.test.ts && git commit -m "feat(financas): pontos de valor dos investimentos no banco"`

### Task 2: Regras dos números (`lib/carteira.ts`)

**Files:**
- Create: `src/modules/financas/lib/carteira.ts`
- Test: `src/test/carteira.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type TipoInvestimento = "stocks" | "crypto" | "fixed_income" | "fund" | "savings" | "real_estate" | "other";
  export type Investimento = { id: string; name: string; type: TipoInvestimento; institution: string | null; notes: string | null;
    target_value: number | null; target_date: string | null; created_at: string;
    amount_invested: number; current_value: number; unrealized_pnl: number; realized_gain_total: number };
  export type Movimento = { id: string; investment_id: string; kind: "aporte" | "resgate" | "abertura"; amount: number;
    invested_delta: number; realized_gain: number; date: string; consolidated: boolean; consolidado_em: string | null;
    transaction_id: string | null; account_id: string | null; descricao: string | null };
  export type PontoValor = { id: string; investment_id: string; valor_em: string; valor: number;
    origem: "manual" | "abertura" | "resgate"; updated_at: string; transaction_id: string | null };
  export type FotoValor = { investment_id: string; snapshot_date: string; value: number };
  export type Periodo = "6m" | "12m" | "tudo";
  export type PontoSerie = { mes: string; data: string; rotulo: string; investido: number; valor: number; conferido: boolean };
  export type Recorrencia = { id: string; investment_id: string; account_id: string; amount: number; day: number;
    end_date: string | null; active: boolean; last_run: string | null };

  export const investidoAte: (movs: Movimento[], ateIso: string) => number;   // líquido, só consolidados
  export const custoAte: (movs: Movimento[], ateIso: string) => number;       // Σ invested_delta (resgate negativo)
  export const totalAportado: (movs: Movimento[]) => number;                   // aporte + abertura, bruto
  export const ultimoPonto: (pontos: PontoValor[], ateIso?: string) => PontoValor | null;
  export const valorNaData: (inv: Investimento, movs: Movimento[], pontos: PontoValor[], fotos: FotoValor[], dataIso: string)
    => { valor: number; base: "ponto" | "foto" | "estimado" };
  export const resumoInvestimento: (inv: Investimento, movs: Movimento[])
    => { valor: number; investido: number; rendimento: number; pct: number | null; ganhoResgatado: number; aportado: number };
  export const resumoCarteira: (invs: Investimento[], movs: Movimento[]) => ReturnType<typeof resumoInvestimento> & { quantidade: number };
  export const serieMensal: (invs: Investimento[], movs: Movimento[], pontos: PontoValor[], fotos: FotoValor[], hojeIso: string, periodo: Periodo) => PontoSerie[];
  export const segmentos: (serie: PontoSerie[]) => { solido: (number | null)[]; tracejado: (number | null)[] };
  export const diasDesdeAtualizacao: (pontos: PontoValor[], hojeIso: string) => number | null;
  export const desatualizado: (dias: number | null) => boolean;                 // null ou > 35
  export const encerrado: (inv: Investimento) => boolean;                       // current_value e amount_invested < 0,005
  export const proximoAporte: (r: Recorrencia, hojeIso: string) => string | null;
  export const progressoMeta: (valor: number, meta: number, dataMetaIso: string, hojeIso: string) => { pct: number; falta: number; porMes: number | null };
  export const historico: (movs: Movimento[], pontos: PontoValor[]) => ItemHistorico[];
  export type ItemHistorico = { chave: string; data: string; tipo: "aporte" | "resgate" | "abertura" | "ponto"; valor: number;
    pendente: boolean; mov: Movimento | null; ponto: PontoValor | null };  // do mais novo ao mais antigo
  ```
  Regras do spec, "Como os números funcionam". `serieMensal`: um ponto por mês; o do mês corrente tem `data = hojeIso`
  e `rotulo "hoje"`, os outros o último dia do mês e o mês abreviado (`"jan"`); `6m`/`12m` terminam no mês corrente,
  `tudo` começa no mês do primeiro movimento consolidado; investimento entra no mês só a partir do primeiro
  movimento; `conferido` = todo investimento presente no mês tem ponto com `valor_em` dentro do mês até `data`.
  `segmentos`: `solido[i] = valor` se `conferido[i]`; `tracejado[i] = valor` se `i` ou um vizinho não é conferido;
  senão `null` (o gráfico desenha o tracejado antes do sólido).

- [ ] **Step 1: Testes** — fixture: investimento `t` criado em `2026-01-15`; movimentos consolidados: abertura
  20.000 em 15/01, aporte 1.000 em 05/02, aporte 1.000 em 05/03, resgate 5.000 em 12/06 (`invested_delta 3795.70`,
  `realized_gain 1204.30`); ponto `manual` 21.500 em 28/02 (`updated_at 2026-03-01T12:00:00Z`).
  ```ts
  expect(investidoAte(movs, "2026-03-31")).toBe(22000);
  expect(investidoAte(movs, "2026-06-30")).toBe(17000);            // líquido: 22.000 − 5.000
  expect(totalAportado(movs)).toBe(22000);
  expect(valorNaData(t, movs, pontos, [], "2026-03-31")).toEqual({ valor: 22500, base: "ponto" });
  expect(valorNaData(t, movs, pontos, [{ investment_id: "t", snapshot_date: "2026-02-09", value: 21050 }], "2026-02-10"))
    .toEqual({ valor: 21050, base: "foto" });
  expect(valorNaData({ ...t, unrealized_pnl: 300 }, movs, [], [], "2026-02-10")).toEqual({ valor: 21300, base: "estimado" }); // custo 21.000 + 300
  ```
  - Mesmo dia: ponto 30.000 em 18/12 com `updated_at 2026-12-18T12:00:00Z`; aporte 500 em 18/12 com
    `consolidado_em 2026-12-18T15:00:00Z` → `valorNaData(..., "2026-12-18").valor === 30500`; com
    `consolidado_em 2026-12-18T08:00:00Z` → `30000`.
  - Exemplo do spec: aporte 1.000, ponto 1.500, resgate 750 (`invested_delta 500`, `realized_gain 250`) e ponto
    `resgate` 750 → `resumoInvestimento` = `{ investido: 250, rendimento: 500, pct: 50, ganhoResgatado: 250, aportado: 1000 }`
    (com `current_value 750`).
  - `serieMensal([t], movs, pontos, [], "2026-12-18", "12m")`: 12 pontos, `mes[0] === "2026-01"`, último
    `{ data: "2026-12-18", rotulo: "hoje" }`; só `"2026-02"` conferido; `investido` de janeiro 20.000. `"6m"` começa em
    `"2026-07"`; `"tudo"` em `"2026-01"`. Um segundo investimento que começa em 10/09 não entra antes de setembro e,
    sem ponto em setembro, deixa setembro estimado mesmo com ponto de `t`.
  - `segmentos` com conferido `[F,T,T,F]` e valores `[1,2,3,4]` → `solido [null,2,3,null]`, `tracejado [1,2,3,4]`;
    `[T,T]` → `solido [1,2]`, `tracejado [null,null]`.
  - `diasDesdeAtualizacao` com último ponto 30/11 e hoje 18/12 → 18; sem ponto → `null`; `desatualizado(36)`,
    `desatualizado(null)` verdadeiros; `desatualizado(35)` falso.
  - `encerrado` com `current_value 0, amount_invested 0` → true.
  - `proximoAporte`: dia 5, `last_run 2026-12-05`, hoje 18/12 → `"2027-01-05"`; dia 20, `last_run 2026-11-20` →
    `"2026-12-20"`; dia 31, hoje 10/02/2027, `last_run 2027-01-31` → `"2027-02-28"`; `end_date 2026-12-31` e próximo
    em 2027 → `null`; `active false` → `null`.
  - `progressoMeta(32418.55, 50000, "2028-12-31", "2026-12-18")` → `pct ≈ 64.84`, `falta 17581.45`, `porMes 732.56`
    (24 meses); data da meta já passada → `porMes null`.
  - `historico`: mistura movimentos e pontos, mais novo primeiro; no mesmo dia, pela hora (`consolidado_em` /
    `updated_at`); aporte não consolidado com `pendente true`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/carteira.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar** as assinaturas acima. Somas em centavos (`Math.round(x*100)`) para não acumular erro;
  datas só em ISO local (comparação de strings `yyyy-mm-dd`).
- [ ] **Step 4: Rodar** — `npx vitest run src/test/carteira.test.ts` e `npx tsc --noEmit -p tsconfig.app.json`. Expected: PASS, sem erro.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/carteira.ts src/test/carteira.test.ts && git commit -m "feat(financas): regras da evolução dos investimentos"`

### Task 3: Dados — funções do banco e o hook

**Files:**
- Modify: `src/modules/financas/lib/invest.ts`
- Create: `src/modules/financas/hooks/useInvestimentos.ts`
- Test: `src/test/investimentosDados.test.ts` (cliente simulado com `Proxy`, como `cartoesCarga.test.ts`)

**Interfaces:**
- Consumes: tipos da Task 2; funções da Task 1.
- Produces:
  ```ts
  // lib/invest.ts (novos; os de hoje ficam)
  export function setValues(data: string, itens: { investmentId: string; valor: number }[]): Promise<{ error?: string; gravados?: number }>;
  export function deleteValue(id: string): Promise<{ error?: string }>;
  export function settleMovement(transactionId: string): Promise<{ error?: string }>;          // invest_settle
  export function createInvestment(p: { name: string; type: TipoInvestimento; institution: string | null;
    targetValue: number | null; targetDate: string | null; notes: string | null;
    aplicado: number; valeHoje: number | null; data: string }): Promise<{ id?: string; error?: string }>;
  // hooks/useInvestimentos.ts
  export const useInvestimentos: (userId: string | undefined) => {
    carregando: boolean; erro: boolean; semPontos: boolean;
    investimentos: Investimento[]; movimentos: Movimento[]; pontos: PontoValor[]; fotos: FotoValor[];
    recorrencias: Recorrencia[]; contas: { id: string; name: string }[]; planejados: PlannedItemRow[];
    recarregar: () => Promise<void>;
    pararRecorrencia: (id: string) => Promise<boolean>;
    editarRecorrencia: (id: string, campos: { amount: number; day: number; account_id: string }) => Promise<boolean>;
  };
  ```
  O hook chama `runRecurrences()` antes de ler. Lê `investments`, `investment_movements` (com
  `transactions ( description )` embutido → `descricao`), `investment_values`, `investment_snapshots` e
  `investment_recurrences` (`active = true`) em páginas (`fetchAllRows` com ordem estável e `range`), mais `accounts`
  e `planned_items` (`kind = investment`). Erro só em `investment_values` → `semPontos: true` e o resto carrega; erro
  em `investments` → `erro: true`. Recorrência: `update` direto (RLS própria), com `requireUser`; erros viram
  `toast.error` e `false`.

- [ ] **Step 1: Testes**
  - `setValues("2026-12-18", [{ investmentId: "t", valor: 32540.1 }])` chama `rpc("invest_set_values", { p_data: "2026-12-18", p_itens: [{ investment_id: "t", valor: 32540.1 }] })`.
  - `createInvestment` manda os 9 parâmetros `p_name … p_data`; `settleMovement("x")` chama `invest_settle` com `p_transaction_id: "x"`; `deleteValue("p")` chama `invest_delete_value` com `p_id: "p"`.
  - Hook: lê `investment_values`, `investment_movements` e `investment_snapshots` com `range` (páginas); com 1005
    pontos devolve 1005; erro em `investment_values` → `semPontos true`, `erro false`, investimentos carregados;
    `pararRecorrencia("r")` faz `update({ active: false })` com `eq("id", "r")`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/investimentosDados.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Normalizar números (`Number(...)`) e o embutido da transação.
- [ ] **Step 4: Rodar** — o arquivo, `npx tsc --noEmit -p tsconfig.app.json`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/invest.ts src/modules/financas/hooks/useInvestimentos.ts src/test/investimentosDados.test.ts && git commit -m "feat(financas): leitura e funções dos investimentos"`

### Task 4: Peças da lista — resumo, gráfico, por tipo, linha

**Files:**
- Create em `src/modules/financas/components/investimentos/`: `tipos.ts` (rótulo e ícone por tipo),
  `ResumoCarteira.tsx`, `EvolucaoGrafico.tsx`, `PorTipo.tsx`, `InvestimentoLinha.tsx`
- Test: `src/test/investimentosTela.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  ```ts
  export const TIPOS: { value: TipoInvestimento; label: string; Icon: LucideIcon }[]; // Ações, Cripto, Renda fixa, Fundos, Poupança, Imóveis, Outro
  export const rotuloTipo: (t: string) => string;  // desconhecido → "Outro"
  ResumoCarteira({ resumo: ReturnType<typeof resumoCarteira>; desatualizados: number; recorrenteMes: number;
    recorrentes: number; proximoAporte: string | null })
  EvolucaoGrafico({ serie: PontoSerie[]; periodo: Periodo; onPeriodo: (p: Periodo) => void; aviso?: ReactNode })
  PorTipo({ investimentos: Investimento[] })   // toCategorySlices por tipo, pelo valor atual
  InvestimentoLinha({ investimento: Investimento; resumo: ReturnType<typeof resumoInvestimento>; dias: number | null;
    ultimoPontoEm: string | null; recorrencia: Recorrencia | null; href: string })
  ```

- [ ] **Step 1: Testes**
  - `ResumoCarteira` com valor 79.378,05, investido 73.000, rendimento 6.378,05, `pct 8.7`, ganho resgatado 1.204,30,
    2 desatualizados, recorrente 2.000/mês em 2 investimentos, próximo `2027-01-05`: mostra "R$ 79.378,05",
    "R$ 73.000,00", "+R$ 6.378,05" com `text-success`, "+8,7%", "R$ 1.204,30 de ganho já resgatado",
    "2 sem atualizar há mais de 35 dias" com `text-warning`, "R$ 2.000,00", "próximo 05/01". Sem recorrente, sem o
    quarto número. Rendimento negativo em `text-destructive` com "−".
  - `InvestimentoLinha`: "Tesouro Selic 2029", "Renda fixa · Nubank", "R$ 1.000 todo dia 5", "atualizado 30/11"
    (dias 18); com dias 47 → "há 47 dias" em `text-warning`; sem ponto → "sem valor conferido" em `text-warning`;
    é um link para `href`.
  - `PorTipo`: barras com "Renda fixa" 61% e o valor; mais de 5 tipos → "Outros".
  - `EvolucaoGrafico`: botões 6m/12m/Tudo (`SegmentedControl`), clicar "Tudo" chama `onPeriodo("tudo")`; legenda
    "Valor", "Investido", "Estimado"; com `aviso` mostra o aviso no lugar do gráfico. (O desenho das linhas não é
    testado no jsdom; o teste de fonte confere que o gráfico usa `segmentos`, `strokeDasharray` e `isAnimationActive={false}`.)
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/investimentosTela.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Gráfico: `ComposedChart` como `visao-geral/CashFlowChart.tsx` (eixo Y com
  `compactBrl`, grade `CHART_COLORS.grid`); investido `Line` cinza; valor em duas `Line` (`tracejado` com
  `strokeDasharray="6 5"` primeiro, `solido` depois) em `hsl(var(--data))`, `connectNulls={false}`, bolinha só nos
  conferidos; dica com mês, valor, investido, rendimento e "conferido"/"estimado". Linha em `flex-wrap` como o mockup.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `npx eslint` nos arquivos novos. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src/modules/financas/components/investimentos src/test/investimentosTela.test.tsx && git commit -m "feat(financas): peças da lista de investimentos"`

### Task 5: Janelas — atualizar valores, novo, editar, aportar/resgatar

**Files:**
- Create em `components/investimentos/`: `AtualizarValoresDialog.tsx`, `NovoInvestimentoDialog.tsx`, `EditarInvestimentoDialog.tsx`
- Modify: `src/modules/financas/components/InvestmentMovementDialog.tsx` (visual novo, "Resgatar tudo")
- Test: `src/test/investimentosJanelas.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`valorNaData`, `ultimoPonto`, `encerrado`), Task 4 (`TIPOS`).
- Produces:
  ```ts
  AtualizarValoresDialog({ open, onOpenChange, investimentos: Investimento[]; movimentos: Movimento[]; pontos: PontoValor[];
    fotos: FotoValor[]; hojeIso: string; somente?: string;   // id: só ele (tela do investimento)
    onSalvar: (data: string, itens: { investmentId: string; valor: number }[]) => Promise<boolean> })
  type NovoInvestimento = { nome: string; tipo: TipoInvestimento; instituicao: string | null; metaValor: number | null;
    metaData: string | null; notas: string | null } & (
    { origem: "aplicado"; aplicado: number; valeHoje: number; desde: string } |
    { origem: "conta"; contaId: string; valor: number; data: string });
  NovoInvestimentoDialog({ open, onOpenChange, contas: { id: string; name: string }[]; hojeIso: string;
    onCriar: (n: NovoInvestimento) => Promise<boolean> })
  EditarInvestimentoDialog({ open, onOpenChange, investimento: Investimento | null; podeExcluir: boolean;
    onSalvar: (c: { name: string; type: TipoInvestimento; institution: string | null; target_value: number | null;
      target_date: string | null; notes: string | null }) => Promise<boolean>; onExcluir: () => Promise<boolean> })
  // InvestmentMovementDialog: props de hoje; `investment.current_value` preenche o valor de mercado no resgate
  ```

- [ ] **Step 1: Testes**
  - `AtualizarValoresDialog` (Tesouro com ponto 31.418,55 em 30/11 e aporte 1.000 em 05/12; Bitcoin sem ponto; um
    encerrado): data começa em hoje; linha do Tesouro com "último R$ 31.418,55 em 30/11" e "estimado R$ 32.418,55";
    Bitcoin "sem valor conferido"; o encerrado não aparece; digitar `3254010` no Tesouro mostra "+R$ 121,55 · +0,4%"
    (`text-success`); "Salvar 1 valor" chama `onSalvar("2026-12-18", [{ investmentId: "t", valor: 32540.1 }])`; com
    nada preenchido o botão fica desabilitado; data com ponto `manual` já gravado vem preenchida; data antes do início
    de um investimento desabilita a linha dele com "começou em dd/mm/aaaa"; `somente="t"` mostra só o Tesouro.
  - `NovoInvestimentoDialog`: "Já está aplicado" com aplicado 1.000 e vale hoje 1.050 chama `onCriar` com
    `{ origem: "aplicado", aplicado: 1000, valeHoje: 1050, desde: hoje, … }`; vale hoje começa igual ao aplicado;
    "Sai de uma conta agora" pede conta e chama com `{ origem: "conta", contaId, valor, data }`; nome com 1 letra →
    "Dê um nome com pelo menos 2 letras"; meta com valor sem data → "Informe a data da meta".
  - `EditarInvestimentoDialog`: não tem campos de valor; com `podeExcluir false` o "Excluir" fica desabilitado com
    "Tem aportes ou resgates: desfaça-os antes de excluir."; com `true`, pede confirmação e chama `onExcluir`.
  - `InvestmentMovementDialog` resgate: valor de mercado vem com o `current_value`; "Resgatar tudo" põe o valor
    inteiro; confirmar chama `redeem` com `marketValue` (módulo `lib/invest` simulado).
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/investimentosJanelas.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** com `Dialog` e os campos de `components/transacoes/formulario` (`campo`, `campoBloco`,
  `rotulo`, `dica`); dinheiro digitado em centavos como nas outras janelas; zod com mensagens em português.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint` nos mexidos. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src/modules/financas/components src/test/investimentosJanelas.test.tsx && git commit -m "feat(financas): janelas dos investimentos"`

### Task 6: Tela Investimentos (lista)

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Investments.tsx`
- Create: `components/investimentos/PlanejadosLista.tsx` (a aba Planejados de hoje, visual novo)
- Modify: `src/test/pieSlices.test.ts` (mínimo de telas com pizza: 3 → 2)
- Test: `src/test/investimentosLista.test.tsx` (hook `useInvestimentos` e `lib/invest` simulados)

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces: a tela; links `/investments/:id`.

- [ ] **Step 1: Testes**
  - Topo: `SegmentedControl` Atuais / "Planejados 2"; "Atualizar valores" e "Novo investimento".
  - Com dados: resumo, gráfico (período padrão 12m), "Por tipo", "5 investimentos" e uma linha por investimento
    ordenada por maior valor; ordenar por "Atualizado há mais tempo" põe primeiro os sem ponto.
  - Encerrado vai para "Encerrados · 1", recolhido (`GroupedList`), e não conta em "5 investimentos".
  - `semPontos true`: aviso "O histórico dos valores ainda não está no banco" no lugar do gráfico; "Atualizar valores" e
    "Novo investimento" desabilitados.
  - Sem investimento: `EmptyState` "Nenhum investimento" com "Novo investimento".
  - Salvar na janela de atualizar chama `setValues` e `recarregar`; criar "Já está aplicado" chama `createInvestment`
    com `aplicado`/`valeHoje`; criar "Sai de uma conta agora" chama `createInvestment` com `aplicado 0, valeHoje null`
    e depois `contribute` com a conta, o valor e a data.
  - Planejados: lista de hoje (Agendar, editar, excluir) no visual novo.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/investimentosLista.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** a tela como o mockup ("Investimentos · proposta"): `PageHeader` (descrição "Quanto vale o
  que você investiu e como cresceu."), resumo, linha com gráfico (`flex: 999 1 560px`) e por tipo (`flex: 1 1 260px`),
  lista com o select de ordem, pé com o texto do spec. Tira a rosca, as pílulas de tipo, a edição rápida de valor e o
  formulário antigo. Ajusta `pieSlices.test.ts`.
- [ ] **Step 4: Rodar** — `npx vitest run src/test/investimentosLista.test.tsx src/test/pieSlices.test.ts src/test/flowAdjustments.test.ts`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Investimentos com evolução"`

### Task 7: Tela do investimento

**Files:**
- Create: `src/modules/financas/pages/InvestmentDetail.tsx`; em `components/investimentos/`:
  `MovimentacoesLista.tsx`, `AporteRecorrenteCard.tsx`, `MetaCard.tsx`
- Modify: `src/App.tsx` (rota `/investments/:id`)
- Test: `src/test/investimentoDetalhe.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–5; `deleteMovementTx`, `settleMovement`, `deleteValue` de `lib/invest`.
- Produces:
  ```ts
  MovimentacoesLista({ itens: ItemHistorico[]; contas: { id: string; name: string }[];
    onDesfazer: (m: Movimento) => Promise<boolean>; onConfirmar: (m: Movimento) => Promise<boolean>;
    onCancelar: (m: Movimento) => Promise<boolean>; onApagar: (p: PontoValor) => Promise<boolean> })
  AporteRecorrenteCard({ recorrencias: Recorrencia[]; contas; hojeIso: string;
    onEditar: (id: string, c: { amount: number; day: number; account_id: string }) => Promise<boolean>; onParar: (id: string) => Promise<boolean> })
  MetaCard({ valor: number; meta: number; data: string; hojeIso: string })
  ```

- [ ] **Step 1: Testes**
  - Cabeçalho: link "Investimentos" para `/investments`; nome em `h2` (`PageHeader title`); "Renda fixa · Nubank ·
    desde 15/01/2026"; botões Aportar, Resgatar, Atualizar valor e Editar (`aria-label="Editar investimento"`).
  - Resumo: "atualizado 30/11 (há 18 dias), mais o aporte de 05/12"; rendimento com "R$ … em aberto e R$ … já resgatado".
  - Id que não existe: `EmptyState` "Investimento não encontrado" com link para a lista.
  - `MovimentacoesLista`: filtro Todas / Aportes e resgates / Valores; 10 itens e "Ver mais"; ações e textos de
    confirmação exatos:
    - aporte pago → "Desfazer" → "Desfazer o aporte de R$ 1.000,00 de 05/12/2026?" / "O dinheiro volta para a conta
      Nubank e sai do investido." → `onDesfazer`;
    - resgate → "Desfazer o resgate de R$ 5.000,00 de 12/06/2026?" / "O dinheiro sai da conta Nubank e volta para o
      investimento.";
    - aporte agendado → "Confirmar" ("Confirmar o aporte de R$ 1.000,00? Sai da conta Nubank hoje.") e "Cancelar"
      ("Cancelar o aporte agendado de R$ 1.000,00 para 05/01/2027?" / "Nada saiu da conta ainda.");
    - ponto `manual`/`abertura` → "Apagar" ("Apagar o valor de R$ 31.418,55 de 30/11/2026?" / "Ele sai do gráfico; o
      valor de hoje passa a vir do ponto anterior.");
    - ponto `resgate` e abertura: sem botão; aporte de recorrência mostra "aporte recorrente".
  - `AporteRecorrenteCard`: "R$ 1.000,00 todo dia 5", "sai da conta Nubank · próximo em 05/01/2027"; "Parar" pede
    confirmação ("Parar não desfaz os aportes já feitos.") e chama `onParar("r")`; "Editar" abre valor, dia (1–31) e
    conta e chama `onEditar`.
  - `MetaCard`: "R$ 50.000,00 até 12/2028", "65%", "faltam R$ 17.581,45 · cerca de R$ 733 por mês até lá".
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/investimentoDetalhe.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup ("Tela de um investimento · proposta"): gráfico do investimento
  (`serieMensal` só com ele), coluna da direita com recorrente e meta (só se houver), movimentações, pé com o texto do
  spec e as notas. Ações recarregam pelo hook; erro de RPC vira `toast.error` com a mensagem do banco. Rota no
  `App.tsx` ao lado de `/investments`.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela de um investimento"`

### Task 8: Agenda, Agendar planejado e Visão geral

**Files:**
- Modify: `src/modules/financas/pages/Schedule.tsx`, `src/modules/financas/lib/plannedItems.ts`,
  `src/modules/financas/components/SchedulePlannedDialog.tsx`, `src/modules/financas/hooks/useVisaoGeralData.ts`,
  `src/modules/financas/pages/Dashboard.tsx`
- Test: `src/test/investimentosLigacoes.test.ts(x)`; ajustar `src/test/visaoGeral.test.tsx` se ele montar os totais.

**Interfaces:**
- Consumes: `settleMovement`, `createInvestment`, `contribute`; `resumoCarteira` (Task 2).
- Produces:
  ```ts
  schedulePlannedInvestment(item: PlannedItemRow, date: string,
    options: { userId: string | null | undefined; investmentType?: string; accountId: string })
    : Promise<{ ok: true; investmentId: string } | { ok: false; message: string }>
  ```

- [ ] **Step 1: Testes**
  - `schedulePlannedInvestment` (cliente simulado): chama `invest_create` com `p_aplicado 0`, `p_vale_hoje null` e
    depois `invest_contribute` com a conta, `item.amount` e a data; só então apaga o planejado; erro no aporte →
    `{ ok: false }` sem apagar o planejado; não faz `insert` em `investments`.
  - `SchedulePlannedDialog` para investimento: pede tipo **e conta** (obrigatória).
  - Agenda (teste de fonte, como os de `flowAdjustments`): `TX_SELECT` lê `investment_id`; `togglePaid` chama
    `settleMovement` quando a linha tem `investment_id`; a linha de investimento paga não mostra "Desfazer".
  - Visão geral: `useVisaoGeralData` lê `id, type, amount_invested, current_value, unrealized_pnl, realized_gain_total`
    e os movimentos consolidados (em páginas); o painel mostra o rendimento de `resumoCarteira` (com um resgate com
    ganho, o mesmo número da tela Investimentos).
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** No planejado, criar com `createInvestment` e aportar com `contribute`; o aviso
  ("Aporte de R$ X para dd/mm") continua.
- [ ] **Step 4: Rodar** — os arquivos de teste, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "fix(financas): confirmar aporte agendado, agendar planejado e rendimento na Visão geral"`

### Task 9: Fechamento

**Files:**
- Modify: `CLAUDE.md` ("Tabelas no Supabase": `investment_values`, e uma linha sobre os pontos de valor: só pelas
  funções `invest_set_values`/`invest_delete_value`; o valor de hoje sai do ponto mais recente)

- [ ] **Step 1:** CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run`, `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint` nos
  arquivos mexidos, `npm run build`. Expected: tudo verde (o `npm run lint` da base continua com os problemas antigos).
- [ ] **Step 3: Olhar no app** — `npm run dev` na worktree (porta livre; banco real, sem a migration ainda: confere o
  aviso de "tabela não aplicada" e o resto; nada salvo). Se o navegador conectado não alcançar a porta, anotar.
- [ ] **Step 4: Commit** — `git commit -am "docs: pontos de valor dos investimentos no CLAUDE.md"`
