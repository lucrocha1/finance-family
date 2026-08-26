-- Integração dos investimentos ao fluxo de caixa — FASE 1 / Task 1: schema.
-- Colunas em investments (unrealized_pnl, realized_gain_total, current_value GERADA),
-- transactions.investment_id, tabelas investment_movements e investment_recurrences,
-- RLS, índices e checks. Ver docs/superpowers/plans/2026-08-25-integracao-investimentos.md
begin;

-- investments: parcela não-realizada + ganho realizado acumulado
alter table public.investments
  add column if not exists unrealized_pnl numeric not null default 0,
  add column if not exists realized_gain_total numeric not null default 0;

-- Preserva o valor de mercado já registrado de cada posição ANTES de current_value virar gerada.
update public.investments set unrealized_pnl = coalesce(current_value, 0) - coalesce(amount_invested, 0);

-- current_value passa a ser DERIVADA (custo-base + não-realizado): fonte única, sem "dono-duplo".
alter table public.investments drop column current_value;
alter table public.investments
  add column current_value numeric
  generated always as (coalesce(amount_invested, 0) + coalesce(unrealized_pnl, 0)) stored;

alter table public.investments
  add constraint investments_amount_invested_nonneg check (amount_invested >= 0);

-- transactions: link opcional pro investimento (aporte/resgate = transfer de 1 perna)
alter table public.transactions
  add column if not exists investment_id uuid references public.investments(id) on delete restrict;
create index if not exists idx_tx_investment on public.transactions (investment_id) where investment_id is not null;

-- direction obrigatório em transfer (senão o resgate DEBITA a conta em vez de creditar).
-- NOT VALID: enforça em linhas NOVAS sem revalidar as antigas (evita falha em transfer legada).
alter table public.transactions
  add constraint transactions_transfer_direction_req
  check (type <> 'transfer' or transfer_direction is not null) not valid;

-- movimentos do investimento (histórico rico) — gravação só via RPC SECURITY DEFINER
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
-- SELECT own-row apenas. SEM policy de insert/update/delete: só as RPCs (DEFINER) gravam.
drop policy if exists investment_movements_select_own on public.investment_movements;
create policy investment_movements_select_own on public.investment_movements
  for select to authenticated using (user_id = auth.uid());

-- regra de aporte recorrente (schema; execução na Task 13)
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
