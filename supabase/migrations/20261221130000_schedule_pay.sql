-- Agenda: pagar e desfazer um compromisso por funções do banco (a transação, a marca de pago e o próximo da repetição
-- juntos, ou nada), e as travas da transação do pagamento e do compromisso.
-- Desenho: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md ("Banco").
--
-- Aplicar ANTES de publicar o app novo, inteira, no SQL Editor.
-- Diagnóstico de 21/12/2026 (feito antes de escrever): scheduled_payments tem id, created_at, description, amount,
-- due_date, is_paid (padrão falso, aceita nulo), paid_at timestamptz, recurrence (padrão 'once'; CHECK once, weekly,
-- monthly, yearly), type (CHECK payable, receivable), category_id, user_id, family_id. Não tem status nem
-- observação; nenhum gatilho; nenhuma linha. Gatilhos em transactions: transactions_balance_after,
-- trg_guard_debt_tx, trg_guard_investment_tx, trg_investments_apply_movement. Nenhuma função schedule_* nossa.
-- Depois:
--   select column_name from information_schema.columns where table_schema = 'public'
--     and table_name = 'scheduled_payments' and column_name in ('transaction_id', 'paid_amount', 'recurrence_day');
--     -- três linhas
--   select to_regprocedure('public.schedule_pay(uuid, numeric, date, uuid, uuid, text, date)'),
--          to_regprocedure('public.schedule_undo(uuid)');                                -- nenhum nulo
--   select tgname from pg_trigger where not tgisinternal
--     and tgname in ('trg_guard_schedule_tx', 'trg_guard_scheduled_payment');            -- duas linhas
begin;

-- 1) No compromisso: a transação do pagamento pela conta, o que foi pago de fato (amount continua o previsto) e o dia
--    do mês em que a repetição vence (sem ele, "todo mês" no dia 31 escorregaria para 28 depois de fevereiro).
alter table public.scheduled_payments add column if not exists transaction_id uuid references public.transactions (id) on delete set null;
alter table public.scheduled_payments add column if not exists paid_amount numeric;
alter table public.scheduled_payments add column if not exists recurrence_day smallint;
alter table public.scheduled_payments drop constraint if exists scheduled_payments_recurrence_day_check;
alter table public.scheduled_payments add constraint scheduled_payments_recurrence_day_check check (recurrence_day between 1 and 31);
update public.scheduled_payments set recurrence_day = extract(day from due_date) where recurrence_day is null;

-- 2) O vencimento seguinte: semana = +7 dias; mês e ano = o mês seguinte (ou o mesmo mês do ano seguinte), no dia
--    p_day, limitado ao último dia daquele mês. Uma vez: nulo.
create or replace function public.schedule_next_due(p_due date, p_recurrence text, p_day int)
returns date language plpgsql immutable set search_path = public as $fn$
declare v_meses int; v_m int; v_base date; v_ultimo int;
begin
  if p_due is null then return null; end if;
  if p_recurrence = 'weekly' then return p_due + 7; end if;
  v_meses := case p_recurrence when 'monthly' then 1 when 'yearly' then 12 else null end;
  if v_meses is null then return null; end if;
  v_m := extract(month from p_due)::int - 1 + v_meses;
  v_base := make_date(extract(year from p_due)::int + v_m / 12, v_m % 12 + 1, 1);
  v_ultimo := extract(day from (v_base + interval '1 month' - interval '1 day'))::int;
  return v_base + (least(coalesce(p_day, extract(day from p_due)::int), v_ultimo) - 1);
end $fn$;

-- 3) Pagar (ou receber). Com conta: lança a transação paga na conta e liga ao compromisso. Sem conta: só marca
--    ("fora do app"). Nos dois: pago, paid_at no dia escolhido (meio-dia de São Paulo), paid_amount, e o próximo da
--    repetição com o valor previsto. p_hoje é o dia do app (o banco está em UTC).
create or replace function public.schedule_pay(
  p_id uuid, p_amount numeric, p_date date, p_account_id uuid default null, p_category_id uuid default null,
  p_notes text default null, p_hoje date default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare sp public.scheduled_payments; v_tx uuid; v_dia int; v_proximo date; v_hoje date := coalesce(p_hoje, current_date);
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if v_hoje > current_date + 1 or v_hoje < current_date - 1 then raise exception 'data invalida'; end if;
  select * into sp from public.scheduled_payments where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'compromisso invalido'; end if;
  if coalesce(sp.is_paid, false) then raise exception 'compromisso ja esta pago'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_date is null or p_date > v_hoje then raise exception 'data invalida: ate hoje'; end if;

  perform set_config('app.schedule_ctx', 'on', true);
  if p_account_id is not null then
    if not exists (select 1 from public.accounts where id = p_account_id and user_id = auth.uid()) then
      raise exception 'conta invalida ou nao e sua';
    end if;
    if p_category_id is null then raise exception 'categoria obrigatoria para pagar pela conta'; end if;
    if not exists (select 1 from public.categories where id = p_category_id and user_id = auth.uid()) then
      raise exception 'categoria invalida ou nao e sua';
    end if;
    insert into public.transactions (user_id, type, description, amount, date, status, account_id, category_id, notes)
    values (auth.uid(),
            case when sp.type = 'receivable' then 'income' else 'expense' end,
            sp.description, round(p_amount, 2), p_date, 'paid', p_account_id, p_category_id,
            nullif(btrim(coalesce(p_notes, '')), ''))
    returning id into v_tx;
  end if;

  update public.scheduled_payments
     set is_paid = true,
         paid_at = (p_date + time '12:00') at time zone 'America/Sao_Paulo',
         paid_amount = round(p_amount, 2),
         transaction_id = v_tx
   where id = sp.id;

  v_dia := coalesce(sp.recurrence_day, extract(day from sp.due_date)::int);
  v_proximo := public.schedule_next_due(sp.due_date, coalesce(sp.recurrence, 'once'), v_dia);
  if v_proximo is not null and not exists (
       select 1 from public.scheduled_payments
        where user_id = auth.uid() and description = sp.description and type = sp.type and due_date = v_proximo) then
    insert into public.scheduled_payments (user_id, description, amount, due_date, type, recurrence, category_id, recurrence_day, is_paid)
    values (auth.uid(), sp.description, sp.amount, v_proximo, sp.type, sp.recurrence, sp.category_id, v_dia, false);
  end if;
  return v_tx;
end $fn$;

-- 4) Desfazer: o compromisso volta a em aberto e a transação ligada some (o dinheiro volta para a conta pelo gatilho
--    de saldo). O próximo da repetição fica.
create or replace function public.schedule_undo(p_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare sp public.scheduled_payments; v_tx uuid;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into sp from public.scheduled_payments where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'compromisso invalido'; end if;
  if not coalesce(sp.is_paid, false) then raise exception 'compromisso nao esta pago'; end if;

  perform set_config('app.schedule_ctx', 'on', true);
  v_tx := sp.transaction_id;
  update public.scheduled_payments
     set is_paid = false, paid_at = null, paid_amount = null, transaction_id = null
   where id = sp.id;
  if v_tx is not null then
    delete from public.transactions where id = v_tx and user_id = auth.uid();
  end if;
end $fn$;

-- 5) Trava da transação: ligada a um compromisso, não se apaga nem muda valor, tipo, situação ou data fora das
--    funções; conta, categoria e observação continuam livres. Excluído o compromisso, ela fica solta.
create or replace function public.guard_schedule_tx()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if coalesce(current_setting('app.schedule_ctx', true), '') = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if exists (select 1 from public.scheduled_payments where transaction_id = old.id) then
    if tg_op = 'DELETE'
       or new.amount is distinct from old.amount
       or new.type is distinct from old.type
       or new.status is distinct from old.status
       or new.date is distinct from old.date then
      raise exception 'Transacao de pagamento de compromisso so muda pela Agenda';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $fn$;

drop trigger if exists trg_guard_schedule_tx on public.transactions;
create trigger trg_guard_schedule_tx
  before update or delete on public.transactions
  for each row execute function public.guard_schedule_tx();

-- 6) Trava do compromisso: fora das funções, o pagamento (is_paid, paid_at, paid_amount, transaction_id) não muda e
--    um compromisso novo nasce em aberto; o resto continua livre. O dia da repetição acompanha o vencimento que o app
--    grava (a função, ao criar o próximo, manda o dela).
create or replace function public.guard_scheduled_payment()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if coalesce(current_setting('app.schedule_ctx', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.is_paid, false) or new.paid_at is not null or new.paid_amount is not null or new.transaction_id is not null then
      raise exception 'Compromisso novo nasce em aberto: o pagamento e pela Agenda';
    end if;
    new.recurrence_day := extract(day from new.due_date);
    return new;
  end if;
  if coalesce(new.is_paid, false) is distinct from coalesce(old.is_paid, false)
     or new.paid_at is distinct from old.paid_at
     or new.paid_amount is distinct from old.paid_amount
     or new.transaction_id is distinct from old.transaction_id then
    raise exception 'Pagamento do compromisso so muda pela Agenda';
  end if;
  if new.due_date is distinct from old.due_date then
    new.recurrence_day := extract(day from new.due_date);
  end if;
  return new;
end $fn$;

drop trigger if exists trg_guard_scheduled_payment on public.scheduled_payments;
create trigger trg_guard_scheduled_payment
  before insert or update on public.scheduled_payments
  for each row execute function public.guard_scheduled_payment();

revoke execute on function public.schedule_pay(uuid, numeric, date, uuid, uuid, text, date) from public, anon;
grant execute on function public.schedule_pay(uuid, numeric, date, uuid, uuid, text, date) to authenticated;
revoke execute on function public.schedule_undo(uuid) from public, anon;
grant execute on function public.schedule_undo(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
