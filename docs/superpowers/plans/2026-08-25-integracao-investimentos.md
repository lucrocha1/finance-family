# Integração dos Investimentos ao Fluxo de Caixa — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer aporte/resgate moverem dinheiro real entre conta e investimento (transferência no extrato), mantendo o investido fora do caixa e num Patrimônio à parte, sem furar o modelo de saldo/projeção recém-auditado.

**Architecture:** Aporte/resgate = transação `type='transfer'` de uma perna (a conta) com `investment_id`; o estado do investimento é dirigido por **trigger** no `paid` da transação (sobe ao pagar, estorna ao excluir); `investment_movements` guarda o histórico; `current_value` é coluna **gerada** (`amount_invested + unrealized_pnl`). RPCs `SECURITY DEFINER` validam posse e são o único caminho de mutação.

**Tech Stack:** PostgreSQL (Supabase) + triggers/RPCs plpgsql; React + TS + Vite; `src/lib/projectedCash.ts`; Recharts.

**Spec:** `docs/superpowers/specs/2026-08-25-integracao-investimentos-design.md` (leia junto — o plano argumenta a partir dele).

## Global Constraints

- Modelo **por usuário**: RLS `user_id = auth.uid()`. Inserts gravam `user_id = auth.uid()`; NUNCA confiar em user_id/family_id do client; derivar `family_id` do registro possuído.
- **Invariante de saldo (pós-auditoria):** transação "paga" implica `date <= hoje`. Data futura nasce `pending`.
- **Trigger de saldo** `recompute_account_balance`: `type='transfer' AND transfer_direction='in' → +amount`, senão `-amount`. Ignora data; soma só `status='paid'`, `card_id null`.
- **Sem harness de teste unitário.** Verificação: banco = queries de asserção SQL rodadas no SQL Editor (as invariantes do spec); client = `npx tsc -p tsconfig.app.json --noEmit` + `npx eslint <arquivo>` + `npm run build` limpos + checagem manual descrita.
- **Supabase via SQL Editor** (MCP indisponível): cada tarefa de banco entrega (a) o SQL pra rodar, (b) a query de asserção, (c) o arquivo de migration versionado no repo (`supabase/migrations/`). Confirmar aplicação antes de publicar o client que depende dela.
- **Auth GitHub:** push já autentica como `lucrocha1`. Commit + push por tarefa. Fim de commit: `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.
- **Dinheiro:** nenhuma FK de transação/movimento pode ser `CASCADE`/`SET NULL` (só `RESTRICT`) — nunca apagar/orfanar uma transfer (o trigger de saldo re-creditaria a conta e "inventaria" dinheiro).

---

## Estrutura de arquivos

**Banco (migrations versionadas + aplicar via SQL Editor):**
- `supabase/migrations/20260825100000_investments_schema.sql` — colunas, tabelas novas, RLS, índices, checks.
- `supabase/migrations/20260825100100_investments_movement_trigger.sql` — trigger de aplicação/estorno.
- `supabase/migrations/20260825100200_investments_guard_trigger.sql` — guard de imutabilidade.
- `supabase/migrations/20260825100300_investments_rpcs.sql` — RPCs (contribute/redeem/settle/delete/delete_investment).
- `supabase/migrations/20260825100400_investments_backfill.sql` — abertura do legado.
- `supabase/migrations/20260825100500_investment_recurrences.sql` — regra + execução recorrente.

**Client:**
- `src/lib/projectedCash.ts` — assinar transfers de investimento pendentes.
- `src/lib/invest.ts` (novo) — wrappers das RPCs + helper `isInvestmentTransfer`.
- `src/pages/Dashboard.tsx` — selects, projeção, flowData (lockstep), Patrimônio, rótulo.
- `src/pages/Transactions.tsx` — selects; linha de investimento read-only.
- `src/pages/Investments.tsx` — Aportar/Resgatar, quick-update→unrealized_pnl, form travado, histórico, retorno total, excluir via RPC.
- `src/components/InvestmentMovementDialog.tsx` (novo) — diálogo aporte/resgate.
- `supabase/functions/generate-recurrences/index.ts` — materializar aportes recorrentes (fase 4).

---

## FASE 1 — Fundação no banco

### Task 1: Schema (colunas, tabelas, RLS, índices, checks)

**Files:**
- Create: `supabase/migrations/20260825100000_investments_schema.sql`

**Interfaces:**
- Produces: `investments.unrealized_pnl`, `investments.realized_gain_total`, `investments.current_value` (GENERATED), `transactions.investment_id`, tabela `investment_movements`, tabela `investment_recurrences` (schema só; execução na Task 14).

- [ ] **Step 1: Escrever a migration**

```sql
-- 20260825100000_investments_schema.sql
begin;

-- investments: parcela nao-realizada + ganho realizado acumulado
alter table public.investments
  add column if not exists unrealized_pnl numeric not null default 0,
  add column if not exists realized_gain_total numeric not null default 0;

-- Backfill unrealized_pnl a partir do current_value atual ANTES de troca-lo por gerado,
-- pra preservar o valor de mercado ja registrado de cada posicao.
update public.investments set unrealized_pnl = coalesce(current_value,0) - coalesce(amount_invested,0);

-- current_value passa a ser DERIVADA (custo-base + nao-realizado)
alter table public.investments drop column current_value;
alter table public.investments
  add column current_value numeric
  generated always as (coalesce(amount_invested,0) + coalesce(unrealized_pnl,0)) stored;

alter table public.investments
  add constraint investments_amount_invested_nonneg check (amount_invested >= 0),
  add constraint investments_current_value_nonneg check (current_value >= 0);

-- transactions: link opcional pro investimento (aporte/resgate = transfer de 1 perna)
alter table public.transactions
  add column if not exists investment_id uuid references public.investments(id) on delete restrict;
create index if not exists idx_tx_investment on public.transactions (investment_id) where investment_id is not null;
-- direction obrigatorio em transfer (senao o resgate debita ao inves de creditar)
alter table public.transactions
  add constraint transactions_transfer_direction_req
  check (type <> 'transfer' or transfer_direction is not null) not valid;
alter table public.transactions validate constraint transactions_transfer_direction_req;

-- movimentos do investimento (historico rico)
create table if not exists public.investment_movements (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments(id) on delete restrict,
  account_id uuid references public.accounts(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete restrict,
  kind text not null check (kind in ('aporte','resgate','abertura')),
  amount numeric not null check (amount >= 0),
  invested_delta numeric not null default 0,
  realized_gain numeric not null default 0,
  market_value_at numeric,
  consolidated boolean not null default false,
  date date not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_mov_investment on public.investment_movements (investment_id);
create index if not exists idx_mov_user_investment on public.investment_movements (user_id, investment_id);
create unique index if not exists uq_mov_transaction on public.investment_movements (transaction_id) where transaction_id is not null;

alter table public.investment_movements enable row level security;
-- SELECT own-row. SEM policy de insert/update/delete: gravacao so via RPC SECURITY DEFINER.
drop policy if exists investment_movements_select_own on public.investment_movements;
create policy investment_movements_select_own on public.investment_movements
  for select to authenticated using (user_id = auth.uid());

-- regra de aporte recorrente (schema; execucao na Task 14)
create table if not exists public.investment_recurrences (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  amount numeric not null check (amount > 0),
  day smallint not null check (day between 1 and 31),
  end_date date,
  active boolean not null default true,
  last_run date,
  created_at timestamptz not null default now()
);
alter table public.investment_recurrences enable row level security;
drop policy if exists investment_recurrences_own on public.investment_recurrences;
create policy investment_recurrences_own on public.investment_recurrences
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
```

- [ ] **Step 2: Rodar no SQL Editor e verificar (asserção)**

Rodar a migration. Depois:
```sql
-- current_value gerada bate com custo-base + nao-realizado em TODAS as posicoes
select count(*) as inconsistentes
from public.investments
where current_value <> coalesce(amount_invested,0) + coalesce(unrealized_pnl,0);
```
Esperado: `inconsistentes = 0`. E `select current_value from investments` deve bater com os valores de antes da migration (spot-check 1-2 posições).

- [ ] **Step 3: Commit da migration versionada**

```bash
git add supabase/migrations/20260825100000_investments_schema.sql
git commit -m "feat(invest): schema - investment_id, investment_movements, current_value gerada"
git push
```

---

### Task 2: Trigger de aplicação/estorno do movimento

**Files:**
- Create: `supabase/migrations/20260825100100_investments_movement_trigger.sql`

**Interfaces:**
- Consumes: colunas/tabelas da Task 1.
- Produces: trigger `trg_investments_apply_movement` em `transactions`. Contrato: o movimento pendente (criado pelas RPCs) é consolidado e aplicado ao investimento quando a transação está/fica `paid`; estornado ao sair de `paid` ou ser deletada.

- [ ] **Step 1: Escrever a migration**

```sql
-- 20260825100100_investments_movement_trigger.sql
create or replace function public.apply_investment_movement()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  mv public.investment_movements;
  sign int;
begin
  -- Consolidar + aplicar quando a transacao (com investment_id) esta paga
  if (tg_op in ('INSERT','UPDATE')) and new.investment_id is not null and new.status = 'paid'
     and (tg_op = 'INSERT' or old.status is distinct from 'paid') then
    select * into mv from public.investment_movements
      where transaction_id = new.id and consolidated = false limit 1;
    if found then
      if mv.kind = 'aporte' then
        update public.investments set amount_invested = amount_invested + mv.invested_delta
          where id = mv.investment_id;
      elsif mv.kind = 'resgate' then
        update public.investments set
          amount_invested = greatest(0, amount_invested - mv.invested_delta),
          unrealized_pnl = unrealized_pnl - mv.realized_gain,
          realized_gain_total = realized_gain_total + mv.realized_gain
          where id = mv.investment_id;
      end if;
      update public.investment_movements set consolidated = true where id = mv.id;
    end if;
  end if;

  -- Estornar quando sai de paga (UPDATE paid->outro) ou DELETE de uma consolidada
  if (tg_op = 'UPDATE' and old.investment_id is not null and old.status = 'paid' and new.status is distinct from 'paid')
     or (tg_op = 'DELETE' and old.investment_id is not null) then
    select * into mv from public.investment_movements
      where transaction_id = old.id and consolidated = true limit 1;
    if found then
      if mv.kind = 'aporte' then
        update public.investments set amount_invested = greatest(0, amount_invested - mv.invested_delta)
          where id = mv.investment_id;
      elsif mv.kind = 'resgate' then
        update public.investments set
          amount_invested = amount_invested + mv.invested_delta,
          unrealized_pnl = unrealized_pnl + mv.realized_gain,
          realized_gain_total = realized_gain_total - mv.realized_gain
          where id = mv.investment_id;
      end if;
      if tg_op = 'DELETE' then
        delete from public.investment_movements where id = mv.id;
      else
        update public.investment_movements set consolidated = false where id = mv.id;
      end if;
    elsif tg_op = 'DELETE' then
      -- movimento pendente (nao consolidado) some junto
      delete from public.investment_movements where transaction_id = old.id;
    end if;
  end if;

  return coalesce(new, old);
end $fn$;

drop trigger if exists trg_investments_apply_movement on public.transactions;
create trigger trg_investments_apply_movement
  after insert or update or delete on public.transactions
  for each row execute function public.apply_investment_movement();
```

- [ ] **Step 2: Asserção (usa a RPC da Task 4 — reordenar se preferir, mas o teste real vem lá)**

Provisório agora: `select tgname from pg_trigger where tgname = 'trg_investments_apply_movement';` deve retornar 1 linha. A verificação numérica completa está na Task 4 (após as RPCs existirem).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260825100100_investments_movement_trigger.sql
git commit -m "feat(invest): trigger aplica/estorna movimento no paid da transacao"
git push
```

---

### Task 3: Guard de imutabilidade da transação de investimento

**Files:**
- Create: `supabase/migrations/20260825100200_investments_guard_trigger.sql`

**Interfaces:**
- Produces: trigger `trg_guard_investment_tx` (BEFORE UPDATE/DELETE) que rejeita mutação direta de linha com `investment_id` fora do contexto das RPCs (flag `app.investment_ctx`).

- [ ] **Step 1: Escrever a migration**

```sql
-- 20260825100200_investments_guard_trigger.sql
create or replace function public.guard_investment_tx()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if coalesce((case when tg_op='DELETE' then old.investment_id else new.investment_id end), null) is not null
     and coalesce(current_setting('app.investment_ctx', true), '') <> 'on' then
    raise exception 'Transacao de investimento so pode ser alterada/excluida pelo fluxo de Investimentos';
  end if;
  return case when tg_op='DELETE' then old else new end;
end $fn$;

drop trigger if exists trg_guard_investment_tx on public.transactions;
create trigger trg_guard_investment_tx
  before update or delete on public.transactions
  for each row execute function public.guard_investment_tx();
```

- [ ] **Step 2: Asserção**

```sql
-- Sem o flag, UPDATE direto de uma linha com investment_id deve FALHAR.
-- (rodar apos ter 1 aporte criado pela RPC; ou testar na Task 4)
-- Esperado: erro 'Transacao de investimento so pode ...'
```
Registrar que a verificação real acontece na Task 4 (tentar excluir um aporte pela via genérica → deve falhar).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260825100200_investments_guard_trigger.sql
git commit -m "feat(invest): guard rejeita mutacao direta de tx de investimento fora das RPCs"
git push
```

---

### Task 4: RPCs (contribute, redeem, settle, delete_movement, delete_investment)

**Files:**
- Create: `supabase/migrations/20260825100300_investments_rpcs.sql`

**Interfaces:**
- Consumes: schema (T1), trigger de aplicação (T2), guard (T3).
- Produces (assinaturas que o client em `src/lib/invest.ts` vai chamar):
  - `invest_contribute(p_investment_id uuid, p_account_id uuid, p_amount numeric, p_date date, p_description text) returns uuid` (retorna transaction_id)
  - `invest_redeem(p_investment_id uuid, p_account_id uuid, p_amount numeric, p_market_value numeric, p_description text) returns uuid`
  - `invest_settle(p_transaction_id uuid) returns void`
  - `invest_delete_movement(p_transaction_id uuid) returns void`
  - `invest_delete(p_investment_id uuid) returns void`

- [ ] **Step 1: Escrever a migration**

```sql
-- 20260825100300_investments_rpcs.sql

-- valida posse do investimento e da conta; devolve family_id do investimento
create or replace function public._invest_assert_owner(p_investment_id uuid, p_account_id uuid)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid;
begin
  select family_id into v_fam from public.investments where id = p_investment_id and user_id = auth.uid();
  if v_fam is null then raise exception 'investimento invalido ou nao e seu'; end if;
  if p_account_id is not null and not exists (select 1 from public.accounts where id = p_account_id and user_id = auth.uid()) then
    raise exception 'conta invalida ou nao e sua';
  end if;
  return v_fam;
end $fn$;

create or replace function public.invest_contribute(p_investment_id uuid, p_account_id uuid, p_amount numeric, p_date date, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_status text; v_tx uuid; v_name text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name into v_name from public.investments where id = p_investment_id;
  v_status := case when p_date <= current_date then 'paid' else 'pending' end;
  perform set_config('app.investment_ctx','on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'out', coalesce(p_description, 'Aporte → '||coalesce(v_name,'investimento')), p_amount, p_date, p_account_id, null, v_status, p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'aporte', p_amount, p_amount, 0, p_date, false);
  -- o trigger consolida+aplica se v_status='paid' (aporte a vista); pendente sobe so no settle
  return v_tx;
end $fn$;

create or replace function public.invest_redeem(p_investment_id uuid, p_account_id uuid, p_amount numeric, p_market_value numeric, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_tx uuid; v_name text; v_i numeric; v_v numeric; v_delta numeric; v_gain numeric;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_market_value is null or p_market_value < 0 then raise exception 'valor de mercado invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name, amount_invested into v_name, v_i from public.investments where id = p_investment_id;
  -- captura o valor de mercado informado: unrealized_pnl = mercado - custo-base
  update public.investments set unrealized_pnl = p_market_value - v_i where id = p_investment_id;
  v_v := p_market_value;
  if p_amount > v_v + 0.005 then raise exception 'resgate maior que o valor atual da posicao'; end if;
  if v_v <= 0 then
    v_delta := v_i; v_gain := -v_i;                       -- realizar perda total
  elsif p_amount >= v_v - 0.005 then
    v_delta := v_i; v_gain := p_amount - v_i;             -- resgate total: zera exato
  else
    v_delta := round(p_amount * (v_i / v_v), 2);
    v_gain := p_amount - v_delta;
  end if;
  perform set_config('app.investment_ctx','on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'in', coalesce(p_description, 'Resgate ← '||coalesce(v_name,'investimento')), p_amount, current_date, p_account_id, null, 'paid', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, market_value_at, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'resgate', p_amount, v_delta, v_gain, v_v, current_date, false);
  -- transacao nasce 'paid' -> o trigger consolida+aplica na mesma transacao
  return v_tx;
end $fn$;

-- quita um aporte PENDENTE (agendado/recorrente): realinha data pra hoje e marca paga -> trigger aplica
create or replace function public.invest_settle(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.transactions where id = p_transaction_id and user_id = auth.uid() and investment_id is not null) then
    raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx','on', true);
  update public.transactions set status = 'paid', date = current_date
    where id = p_transaction_id and status <> 'paid';
end $fn$;

-- exclui (estorna) um aporte/resgate: apaga a transacao -> triggers estornam conta + investimento + movimento
create or replace function public.invest_delete_movement(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.transactions where id = p_transaction_id and user_id = auth.uid() and investment_id is not null) then
    raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx','on', true);
  delete from public.transactions where id = p_transaction_id;
end $fn$;

-- exclui um investimento: bloqueia se houver movimento (resgate tudo antes)
create or replace function public.invest_delete(p_investment_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.investments where id = p_investment_id and user_id = auth.uid()) then
    raise exception 'investimento invalido'; end if;
  if exists (select 1 from public.investment_movements where investment_id = p_investment_id) then
    raise exception 'Resgate todo o valor antes de excluir este investimento';
  end if;
  delete from public.investments where id = p_investment_id;
end $fn$;
```

- [ ] **Step 2: Asserção end-to-end (roda no SQL Editor; substitua os UUIDs pelos seus)**

```sql
-- Pega uma conta e cria um investimento de teste
-- 1) saldo da conta ANTES
select balance from accounts where id = '<ACC>';
-- 2) aporte a vista de 100
select invest_contribute('<INV>','<ACC>',100,current_date,null);
-- ESPERADO: accounts.balance caiu 100; investments.amount_invested subiu 100; current_value subiu 100
select balance from accounts where id='<ACC>';
select amount_invested, current_value from investments where id='<INV>';
-- 3) guard: excluir a transfer pela via generica deve FALHAR
delete from transactions where investment_id='<INV>';         -- ESPERADO: erro do guard
-- 4) resgate de 100 (mercado 100) volta pra conta e zera
select invest_redeem('<INV>','<ACC>',100,100,null);
select balance from accounts where id='<ACC>';                 -- ESPERADO: voltou ao valor do passo 1
select amount_invested, current_value, realized_gain_total from investments where id='<INV>'; -- 0,0,0
-- 5) resgate credita (nao debita): se o saldo tivesse CAIDO, transfer_direction estaria errado
```
Esperado: saldo cai no aporte e volta no resgate; guard bloqueia; nenhum valor negativo.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260825100300_investments_rpcs.sql
git commit -m "feat(invest): RPCs contribute/redeem/settle/delete + validacao de posse"
git push
```

---

### Task 5: Backfill de abertura do legado

**Files:**
- Create: `supabase/migrations/20260825100400_investments_backfill.sql`

**Interfaces:**
- Produces: 1 `investment_movements` `kind='abertura'` por investimento existente (sem transaction, sem debitar conta), tornando `Σ(invested_delta) == amount_invested` auditável.

- [ ] **Step 1: Escrever a migration**

```sql
-- 20260825100400_investments_backfill.sql
insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
select i.id, null, i.user_id, i.family_id, null, 'abertura', coalesce(i.amount_invested,0), coalesce(i.amount_invested,0), 0, coalesce(i.created_at::date, current_date), true
from public.investments i
where not exists (select 1 from public.investment_movements m where m.investment_id = i.id);
```

- [ ] **Step 2: Asserção**

```sql
select count(*) as desync
from public.investments i
left join (select investment_id, sum(invested_delta) s from public.investment_movements where consolidated group by investment_id) m
  on m.investment_id = i.id
where coalesce(m.s,0) <> coalesce(i.amount_invested,0);
```
Esperado: `desync = 0`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260825100400_investments_backfill.sql
git commit -m "feat(invest): movimento de abertura do legado (invariante custo-base auditavel)"
git push
```

---

## FASE 2 — Client: núcleo do fluxo de caixa

### Task 6: `projectedCash.ts` assina transfers de investimento pendentes

**Files:**
- Modify: `src/lib/projectedCash.ts` (tipo `PendingTx` linhas 26-31; soma pendingIncome/Expense linhas 99-110; resultado)

**Interfaces:**
- Consumes: nada novo.
- Produces: `PendingTx` ganha `investment_id?: string|null` e `transfer_direction?: 'in'|'out'|null`; `ProjectedCashResult` ganha `investmentInflow` e `investmentOutflow`; `projected` passa a somar transfers pendentes de investimento (out −, in +).

- [ ] **Step 1: Estender o tipo e a soma**

Em `PendingTx` adicionar os 2 campos. Depois de `pendingExpense` (linha ~104), adicionar:
```ts
const investmentOutflow = input.cumulativePendingTxs
  .filter((tx) => tx.type === "transfer" && tx.investment_id && tx.transfer_direction === "out")
  .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
const investmentInflow = input.cumulativePendingTxs
  .filter((tx) => tx.type === "transfer" && tx.investment_id && tx.transfer_direction === "in")
  .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
```
No cálculo de `projected` (linha ~194) somar `+ investmentInflow - investmentOutflow`. Incluir `investmentInflow, investmentOutflow` no objeto de retorno e no tipo `ProjectedCashResult`.

- [ ] **Step 2: Verificar**

`npx tsc -p tsconfig.app.json --noEmit` limpo. Checagem manual: transfer entre contas (investment_id null) continua neutra (não entra em nenhuma soma).

- [ ] **Step 3: Commit** (`fix(invest): projectedCash conta aporte/resgate pendente (sinal por direcao)`) + push.

---

### Task 7: Queries + flowData (lockstep) + Patrimônio no Dashboard

**Files:**
- Modify: `src/pages/Dashboard.tsx` — `cumulativePendingRes` select (~273-279), `txCurrent` select (~222), `paidSinceRes` select+reduce (~256-263 / ~296-302), `flowData` (~617-657), `TransactionRow` type; novo memo `patrimonio`.

**Interfaces:**
- Consumes: Task 6 (`investmentInflow/Outflow`, PendingTx fields).
- Produces: `patrimonio` (número) = `totalBankBalance + Σ current_value`; `flowData` conta transfers de investimento (realizado: pagas em lockstep com `paidNetSinceMonthStart`; projetado: pendentes).

- [ ] **Step 1: Selects** — adicionar `investment_id, transfer_direction` aos 3 selects (`cumulativePendingRes`, `txCurrent`, `paidSinceRes`); `paidSinceRes` também precisa `type` já traz — incluir transfers de investimento no `.in("type", [...])` trocando por `.or("type.in.(income,expense),and(type.eq.transfer,investment_id.not.is.null)")` ou buscar transfers de investimento à parte. Adicionar `investment_id`/`transfer_direction` a `TransactionRow`.

- [ ] **Step 2: `paidNetSinceMonthStart` (lockstep)** — no reduce, somar as pernas de investimento pagas assinadas: `in → +amount`, `out → −amount` (transfer entre contas continua fora).

- [ ] **Step 3: `flowData`** — no filtro (linha ~617) manter `type income/expense` **e** `type transfer com investment_id`; no forEach de change, para transfer de investimento aplicar `+amount` (in) / `−amount` (out). Só na aba correspondente: pagas contam na Realizado (com o flowOpening já corrigido pelo Step 2), pendentes na Projetado.

- [ ] **Step 4: Patrimônio** — `const patrimonio = useMemo(() => totalBankBalance + investments.reduce((s,i)=>s+Number(i.current_value||0),0), [totalBankBalance, investments])` (o Dashboard já carrega investments no card existente). Renderizar um card "Patrimônio" (contas + investido + rendimento total). Trocar o subtítulo de "Variação Prevista" de "Receitas − despesas pendentes" por "Entradas − saídas previstas".

- [ ] **Step 5: Verificar** — `tsc`+`eslint`+`build` limpos. **Asserção manual (invariante):** com um único aporte pago no mês, a curva **Realizado** fecha no **Saldo Atual** (não some/dobra o aporte). Aporte pendente reduz Caixa Projetado mas **não** muda Patrimônio.

- [ ] **Step 6: Commit** (`feat(invest): Dashboard - Patrimonio + fluxo/projecao contam aporte/resgate`) + push.

---

### Task 8: Transações — selects + linha de investimento read-only

**Files:**
- Modify: `src/pages/Transactions.tsx` — `cumulativePendingRes` select (~264-268), `TransactionRow` type, render da linha (~1245-1275), `openEdit`/`executeDelete`/`markPaid` guards, `computeProjectedCash` já usa cumulativePendingTxs (herda Task 6).

**Interfaces:**
- Consumes: Task 6.
- Produces: transação com `investment_id` é read-only no extrato (sem editar/excluir/marcar-pago), com selo "Investimento".

- [ ] **Step 1: Selects/tipo** — adicionar `investment_id, transfer_direction` ao `cumulativePendingRes` select e ao tipo. (A lista principal usa `select("*")` → já traz.)

- [ ] **Step 2: Guards no client** — em `openEdit` (linha ~1259 onClick da linha), `markPaid` (~932) e `executeDelete` (~825): se `tx.investment_id`, não abrir editor / mostrar toast "Gerencie pelo card do Investimento" e retornar. No render, esconder os botões editar/excluir/pago da linha e mostrar um selo "Investimento" com link pra `/investments`.

- [ ] **Step 3: Verificar** — `tsc`+`eslint`+`build`. Manual: clicar numa linha de aporte no extrato não abre edição; botões some/roteiam.

- [ ] **Step 4: Commit** (`feat(invest): tx de investimento read-only no extrato`) + push.

---

## FASE 3 — Client: aba de Investimentos

### Task 9: `src/lib/invest.ts` — wrappers das RPCs

**Files:**
- Create: `src/lib/invest.ts`

**Interfaces:**
- Produces:
```ts
export const isInvestmentTransfer = (tx: { type?: string|null; investment_id?: string|null }) =>
  tx.type === "transfer" && Boolean(tx.investment_id);
export async function contribute(p: {investmentId:string; accountId:string; amount:number; date:string}): Promise<{error?:string}>
export async function redeem(p: {investmentId:string; accountId:string; amount:number; marketValue:number}): Promise<{error?:string}>
export async function deleteMovementTx(transactionId:string): Promise<{error?:string}>
export async function deleteInvestment(investmentId:string): Promise<{error?:string}>
```

- [ ] **Step 1: Escrever** — cada função chama `supabase.rpc("invest_contribute"|...)` com os params snake_case, retornando `{error: error?.message}`.
- [ ] **Step 2: Verificar** — `tsc`+`eslint`.
- [ ] **Step 3: Commit** (`feat(invest): wrappers das RPCs (src/lib/invest.ts)`) + push.

---

### Task 10: Diálogo Aportar/Resgatar + botões no card

**Files:**
- Create: `src/components/InvestmentMovementDialog.tsx`
- Modify: `src/pages/Investments.tsx` — botões no card (~687-706), estado do diálogo, carregar contas.

**Interfaces:**
- Consumes: Task 9 (`contribute`, `redeem`), lista de contas (novo fetch em Investments).
- Produces: diálogo que coleta conta + valor + data (aporte) / conta + valor + valor-de-mercado (resgate) e chama a RPC; `onDone` chama `loadData`.

- [ ] **Step 1: Fetch de contas** em Investments.loadData (`supabase.from("accounts").select("id,name")`).
- [ ] **Step 2: Diálogo** — modo `aporte|resgate`; aporte: Select conta + valor + data (default hoje); resgate: Select conta + "valor atual da posição hoje" (pré-preenchido `current_value`) + valor a resgatar (valida `<=` mercado). Botão chama `contribute`/`redeem`; toast; fecha; `onDone`.
- [ ] **Step 3: Botões** Aportar/Resgatar no card do investimento, abrindo o diálogo.
- [ ] **Step 4: Verificar** — `tsc`+`eslint`+`build`. Manual: aporte debita a conta e sobe o investido; resgate credita.
- [ ] **Step 5: Commit** (`feat(invest): dialogo Aportar/Resgatar`) + push.

---

### Task 11: `current_value` derivada — quick-update e form travado

**Files:**
- Modify: `src/pages/Investments.tsx` — `saveQuickUpdate` (~366-385), `saveInvestment` payload (~314-327), `openEdit` (~269-282), `formSchema` (~87-102), render dos campos (~741-761).

**Interfaces:**
- Consumes: coluna `unrealized_pnl` (T1); flag `has_movements` (contar movimentos por investimento no loadData).
- Produces: quick-update grava `unrealized_pnl = valor − amount_invested`; form não grava `amount_invested`/`current_value` quando há movimento.

- [ ] **Step 1: loadData** — carregar contagem de movimentos por investimento (`select investment_id, count(*) from investment_movements group by ...`) → `hasMovements: Set<string>`.
- [ ] **Step 2: quick-update** — trocar `.update({current_value})` por `.update({ unrealized_pnl: newValue - item.amount_invested })`.
- [ ] **Step 3: form** — no `saveInvestment`, se `hasMovements.has(editing.id)`: remover `amount_invested` e `current_value` do payload (edita só nome/tipo/instituição/meta/notas); no render, desabilitar esses inputs com aviso "gerido pelos aportes/resgates". `zod`: relaxar `amountInvestedCents` para `min(0)`.
- [ ] **Step 4: Verificar** — `tsc`+`eslint`+`build`. Manual: editar instituição não muda os valores; "atualizar valor" muda o rendimento.
- [ ] **Step 5: Commit** (`feat(invest): current_value derivada - quick-update grava nao-realizado, form travado`) + push.

---

### Task 12: Histórico + retorno total + excluir via RPC

**Files:**
- Modify: `src/pages/Investments.tsx` — summary (~200-206), card profit (~599), render do card (histórico), `deleteInvestment` (~341-354).

**Interfaces:**
- Consumes: `investment_movements` (histórico), `realized_gain_total`, Task 9 `deleteInvestment`.
- Produces: histórico de movimentos no card; "Rendimento" = retorno total `(current_value − amount_invested) + realized_gain_total` (% sobre custo-base original); excluir bloqueado com movimento.

- [ ] **Step 1: Carregar movimentos** em loadData e agrupar por investimento; render de uma lista no card (data, tipo, valor, ganho realizado; abertura marcada "sem saída de caixa").
- [ ] **Step 2: Retorno total** — trocar `profit`/`summary.profit` por `(current_value − amount_invested) + realized_gain_total`; manter `%` sobre `amount_invested` original (guardar/derivar); posição zerada com selo "encerrada".
- [ ] **Step 3: Excluir** — `deleteInvestment` chama `invest.deleteInvestment(id)`; se erro do bloqueio, mostrar a mensagem específica ("Resgate todo o valor antes de excluir").
- [ ] **Step 4: Verificar** — `tsc`+`eslint`+`build`. Manual: após resgate total o card mostra o resultado histórico (não some); excluir com movimento é bloqueado com mensagem clara.
- [ ] **Step 5: Commit** (`feat(invest): historico de movimentos + retorno total + excluir via RPC`) + push.

---

## FASE 4 — Aporte recorrente

### Task 13: Materialização + execução do aporte recorrente

**Files:**
- Modify: `supabase/functions/generate-recurrences/index.ts` (materializar aportes recorrentes como transfer pendente + `invest_settle` na data).
- Modify: `src/pages/Investments.tsx` — UI de criar regra recorrente (reusar o diálogo com toggle "repetir mensalmente").
- Create: `supabase/migrations/20260825100500_investment_recurrences.sql` (só se precisar de índice/cron adicional; a tabela já veio na T1).

**Interfaces:**
- Consumes: `investment_recurrences` (T1), `invest_contribute`/`invest_settle` (T4).
- Produces: cada ocorrência mensal vira uma transfer pendente com `investment_id` (saída comprometida na projeção); ao chegar a data, é quitada via `invest_settle` (sobe o investimento na data, uma vez).

- [ ] **Step 1: Diálogo** — no InvestmentMovementDialog (modo aporte), toggle "repetir todo mês (dia X)"; ao salvar, insere em `investment_recurrences` em vez de `invest_contribute` imediato (ou além dele).
- [ ] **Step 2: Materialização** — na edge `generate-recurrences`, para cada `investment_recurrences` ativa, gerar as ocorrências futuras da janela como transfer pendente com `investment_id`/`transfer_direction='out'` (dedup por (investment_id, date) — usar uma UNIQUE constraint não-parcial, lição da campanha anterior).
- [ ] **Step 3: Execução** — para ocorrências pendentes cuja data chegou, chamar `invest_settle(transaction_id)` (sobe o investimento na data).
- [ ] **Step 4: Verificar** — SQL: uma regra dia 5, 3 meses; as 3 transfers nascem pendentes com investment_id; ao "chegar a data" (settle), o investimento sobe uma vez e a conta debita; Patrimônio não infla antes.
- [ ] **Step 5: Deploy da edge (quando o MCP/deep voltar) + Commit** (`feat(invest): aporte recorrente (materializa pendente, executa na data)`) + push.

---

## Self-Review (cobertura do spec)

- Estado por trigger → T2. Guard imutabilidade → T3. RPCs + posse + transfer_direction → T4. current_value gerada → T1+T11. Resgate captura mercado + custo-base + arredondamento/V=0 → T4. Projeção/flow lockstep + só-pendentes → T6+T7+T8. Patrimônio + rótulo → T7. Histórico + ganho realizado/retorno total → T12. Legado/abertura → T5. Excluir investimento bloqueado + FK RESTRICT → T1+T4+T12. Recorrente → T13. RLS/índices/checks → T1.
- **Lacuna conhecida (aceita no spec):** resgate agendado e rastreio de cotas ficam fora da v1.
- **Dependência operacional:** as Fases 1 e 4 tocam o banco/edge — aplicar via SQL Editor / deploy quando disponível **antes** de publicar o client que depende (Fase 2/3 dependem das colunas/RPCs da Fase 1).
