-- Flow sem família, etapa 1: o banco só afrouxa (nada é apagado).
-- Spec: docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md
-- Escrita a partir do diagnóstico de 15/12/2026 (supabase/diagnostics/2026-12-15-familia.sql).
--
-- 1. Remove as chaves estrangeiras para families (18 com ON DELETE CASCADE + a de profiles), menos a de
--    family_members. Com elas, apagar uma linha de families apagaria as finanças.
-- 2. family_id deixa de ser obrigatório (menos em families e family_members).
-- 3. budgets: unicidade por usuário no lugar da por família (aborta se houver duplicata).
-- 4. _invest_assert_owner confere posse pela existência da linha, não pela família.
-- 5. pay_card_invoice ganha uma versão sem p_family_id (a antiga fica até a etapa 2). A nova também exige
--    login e confere que a conta é do usuário (a antiga não conferia; revisão de 15/12/2026).
--
-- Compatível com o app antigo (que ainda manda family_id). Rodar no SQL Editor, inteiro.

begin;

-- 1) Sem apagamento em cascata.
do $$
declare r record;
begin
  for r in
    select con.conrelid::regclass as tbl, con.conname
    from pg_constraint con
    where con.contype = 'f'
      and con.confrelid = 'public.families'::regclass
      and con.conrelid <> 'public.family_members'::regclass
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

-- 2) family_id opcional.
do $$
declare r record;
begin
  for r in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'family_id'
      and c.is_nullable = 'NO'
      and t.table_type = 'BASE TABLE'
      and c.table_name not in ('families', 'family_members')
  loop
    execute format('alter table public.%I alter column family_id drop not null', r.table_name);
  end loop;
end $$;

-- 3) Orçamento único por usuário (antes: por família).
do $$
begin
  if exists (
    select 1 from public.budgets
    group by user_id, category_id, month, year
    having count(*) > 1
  ) then
    raise exception 'orcamento duplicado por usuario: resolva antes (ver diagnostico)';
  end if;
end $$;

alter table public.budgets drop constraint if exists budgets_category_id_month_year_family_id_key;
drop index if exists public.budgets_category_id_month_year_family_id_key;
alter table public.budgets
  add constraint budgets_user_category_period_key unique (user_id, category_id, month, year);

do $$
begin
  if exists (
    select 1
    from pg_index ix
    join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = any(ix.indkey)
    where ix.indrelid = 'public.budgets'::regclass
      and ix.indisunique
      and a.attname = 'family_id'
  ) then
    raise exception 'unicidade antiga de orcamento ainda existe';
  end if;
end $$;

-- 4) Posse do investimento pela linha: family_id agora pode ser nulo.
create or replace function public._invest_assert_owner(p_investment_id uuid, p_account_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare v_fam uuid;
begin
  select family_id into v_fam from public.investments where id = p_investment_id and user_id = auth.uid();
  if not found then raise exception 'investimento invalido ou nao e seu'; end if;
  if p_account_id is not null and not exists (
    select 1 from public.accounts where id = p_account_id and user_id = auth.uid()
  ) then raise exception 'conta invalida ou nao e sua'; end if;
  return v_fam;
end $fn$;

-- 5) Pagar fatura sem família. Corpo da versão antiga, com family_id nulo, mais duas checagens:
--    login obrigatório e conta do próprio usuário (a função é security definer e passa por cima da RLS).
create or replace function public.pay_card_invoice(p_description text, p_amount numeric, p_date date, p_account_id uuid, p_pending_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Valor de pagamento invalido';
  end if;
  if not exists (select 1 from accounts where id = p_account_id and user_id = auth.uid()) then
    raise exception 'conta invalida ou nao e sua';
  end if;

  -- marca as compras pendentes desta fatura como pagas (libera o limite)
  update transactions
  set status = 'paid'
  where id = any(p_pending_ids) and user_id = auth.uid();

  -- registra o pagamento na conta (debita o saldo via trigger); is_invoice_payment
  -- tira o pagamento dos totais de gasto
  insert into transactions (user_id, type, description, amount, date, account_id, card_id, status, is_invoice_payment)
  values (auth.uid(), 'expense', p_description, p_amount, p_date, p_account_id, null, 'paid', true);
end $fn$;

revoke execute on function public.pay_card_invoice(text, numeric, date, uuid, uuid[]) from public, anon;
grant execute on function public.pay_card_invoice(text, numeric, date, uuid, uuid[]) to authenticated;

-- O PostgREST passa a enxergar a função nova assim que a transação termina.
notify pgrst, 'reload schema';

commit;
