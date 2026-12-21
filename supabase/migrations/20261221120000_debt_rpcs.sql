-- Dívidas: pagar, desfazer, renegociar e excluir por funções do banco (tudo de uma vez ou nada), e a trava das
-- transações de pagamento. Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md ("Banco").
-- O gatilho debts_recompute_from_payments (20260721124000) continua quem recalcula pago, parcelas, situação e o
-- próximo vencimento a cada pagamento.
--
-- Aplicar ANTES de publicar o app novo, inteira, no SQL Editor.
-- Diagnóstico antes:
--   select to_regprocedure('public.debts_recompute_from_payments()');          -- não pode dar nulo
--   select column_name from information_schema.columns
--     where table_schema = 'public' and table_name = 'debts' and column_name = 'renegotiated_from';   -- nenhuma linha
--   select count(*) from public.transactions t
--     where (t.description like 'Pagamento de dívida — %' or t.description like 'Recebimento de dívida — %')
--       and not exists (select 1 from public.debt_payments p where p.transaction_id = t.id);
--     -- transações de pagamento sem ligação (de antes de julho/2026): não são religadas; ficam como comuns.
--   select tgname from pg_trigger where tgrelid = 'public.transactions'::regclass and not tgisinternal;
--     -- gatilhos que já existem em transactions (um BEFORE que mude status ou data esbarraria na trava)
--   select proname, pg_get_function_identity_arguments(oid) from pg_proc where proname like 'debt\_%';
--     -- funções debt_* que já existam com outros parâmetros (nenhuma linha é o esperado)
-- Depois: as quatro funções existem (to_regprocedure('public.debt_pay(uuid, numeric, date, uuid, int, text, date)')
-- e as outras) e a coluna renegotiated_from aparece.
begin;

-- 1) Na dívida nova, a renegociada de onde ela veio.
alter table public.debts add column if not exists renegotiated_from uuid references public.debts (id) on delete set null;

-- 2) Pagar (ou receber). Com conta: lança a transação na conta e o pagamento ligado a ela. Sem conta: só o pagamento
--    ("fora do app"). p_hoje é o dia do app (o banco está em UTC). A parcela, quando vem, é a próxima em aberto: o
--    gatilho fecha sempre a mais antiga (floor(pago / parcela)).
create or replace function public.debt_pay(
  p_debt_id uuid, p_amount numeric, p_date date, p_account_id uuid default null, p_installment int default null,
  p_notes text default null, p_hoje date default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare d public.debts; v_restante numeric; v_tx uuid; v_pay uuid; v_hoje date := coalesce(p_hoje, current_date);
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if v_hoje > current_date + 1 or v_hoje < current_date - 1 then raise exception 'data invalida'; end if;
  select * into d from public.debts where id = p_debt_id and user_id = auth.uid();
  if not found then raise exception 'divida invalida'; end if;
  if d.status <> 'active' then raise exception 'divida nao esta em aberto'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  v_restante := coalesce(d.total_with_interest, d.original_amount) - coalesce(d.amount_paid, 0);
  if p_amount > v_restante + 0.009 then raise exception 'valor maior que o restante'; end if;
  if p_date is null or p_date > v_hoje then raise exception 'data invalida'; end if;
  if p_installment is not null then
    if not coalesce(d.has_installments, false) or p_installment <> coalesce(d.installments_paid, 0) + 1 then
      raise exception 'parcela invalida: so a proxima em aberto';
    end if;
  end if;
  if p_account_id is not null then
    if not exists (select 1 from public.accounts where id = p_account_id and user_id = auth.uid()) then
      raise exception 'conta invalida ou nao e sua';
    end if;
    perform set_config('app.debt_ctx', 'on', true);
    insert into public.transactions (user_id, type, description, amount, date, status, account_id, notes)
    values (auth.uid(),
            case when d.direction = 'they_owe' then 'income' else 'expense' end,
            case when d.direction = 'they_owe' then 'Recebimento de dívida — ' else 'Pagamento de dívida — ' end || d.name,
            round(p_amount, 2), p_date, 'paid', p_account_id, nullif(btrim(coalesce(p_notes, '')), ''))
    returning id into v_tx;
  end if;
  insert into public.debt_payments (debt_id, amount, date, installment_number, notes, user_id, transaction_id)
  values (d.id, round(p_amount, 2), p_date, p_installment, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid(), v_tx)
  returning id into v_pay;
  return v_pay;
end $fn$;

-- 3) Desfazer um pagamento: o pagamento sai (o gatilho recalcula a dívida) e a transação ligada também. A dívida
--    renegociada fica congelada: o restante dela virou a nova.
create or replace function public.debt_undo_payment(p_payment_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_tx uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select p.transaction_id, d.status into v_tx, v_status
    from public.debt_payments p join public.debts d on d.id = p.debt_id
    where p.id = p_payment_id and d.user_id = auth.uid();
  if not found then raise exception 'pagamento invalido'; end if;
  if v_status = 'renegotiated' then raise exception 'divida renegociada: desfaca a renegociacao antes'; end if;
  perform set_config('app.debt_ctx', 'on', true);
  delete from public.debt_payments where id = p_payment_id;
  if v_tx is not null then
    delete from public.transactions where id = v_tx and user_id = auth.uid();
  end if;
end $fn$;

-- 4) Renegociar: a dívida de hoje fica renegociada (sai do total) e nasce um empréstimo novo, ligado a ela. Com 2 ou
--    mais parcelas, a parcela 1 vence em p_first_due (start_date = um mês antes); com 1, vence em p_first_due.
create or replace function public.debt_renegotiate(
  p_debt_id uuid, p_total numeric, p_installments int, p_first_due date, p_interest_rate numeric default null,
  p_hoje date default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare d public.debts; v_restante numeric; v_parcela numeric; v_total numeric; v_nova uuid;
  v_hoje date := coalesce(p_hoje, current_date); v_parcelada boolean := coalesce(p_installments, 0) >= 2;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if v_hoje > current_date + 1 or v_hoje < current_date - 1 then raise exception 'data invalida'; end if;
  select * into d from public.debts where id = p_debt_id and user_id = auth.uid();
  if not found then raise exception 'divida invalida'; end if;
  if d.status <> 'active' then raise exception 'divida nao esta em aberto'; end if;
  v_restante := round(coalesce(d.total_with_interest, d.original_amount) - coalesce(d.amount_paid, 0), 2);
  if v_restante <= 0.005 then raise exception 'divida sem restante'; end if;
  if p_total is null or p_total < 0.01 then raise exception 'total invalido'; end if;
  if p_installments is null or p_installments < 1 or p_installments > 360 then raise exception 'parcelas invalidas'; end if;
  if p_first_due is null or p_first_due < v_hoje then raise exception 'primeira parcela invalida'; end if;
  -- Parcela k vence em start_date + k meses: um dia 29 a 31 que o mês anterior não tem faria a parcela 1 cair antes.
  if v_parcelada and ((p_first_due - interval '1 month')::date + interval '1 month')::date <> p_first_due then
    raise exception 'primeira parcela: escolha um dia ate 28 (com esse dia as parcelas venceriam em outro)';
  end if;
  if p_interest_rate is not null and (p_interest_rate < 0 or p_interest_rate > 999) then raise exception 'juros invalidos'; end if;
  v_parcela := round(p_total / p_installments, 2);
  v_total := case when v_parcelada then v_parcela * p_installments else round(p_total, 2) end;

  insert into public.debts (
    user_id, name, description, type, direction, counterpart_name, counterpart_type, original_amount,
    total_with_interest, iof_amount, amount_paid, has_interest, interest_rate, interest_type, has_installments,
    total_installments, installments_paid, installment_amount, start_date, due_date, status, priority, renegotiated_from)
  values (
    auth.uid(), d.name, d.description, 'loan', d.direction, d.counterpart_name, d.counterpart_type, v_restante,
    v_total, 0, 0, v_total > v_restante + 0.005,
    case when coalesce(p_interest_rate, 0) > 0 then p_interest_rate end,
    case when coalesce(p_interest_rate, 0) > 0 then 'monthly' end,
    v_parcelada,
    case when v_parcelada then p_installments end,
    case when v_parcelada then 0 end,
    case when v_parcelada then v_parcela end,
    case when v_parcelada then (p_first_due - interval '1 month')::date else v_hoje end,
    p_first_due, 'active', d.priority, d.id)
  returning id into v_nova;

  update public.debts set status = 'renegotiated' where id = d.id;
  return v_nova;
end $fn$;

-- 5) Excluir: só sem pagamentos (desfaça-os antes). A renegociada não se exclui (exclua a nova primeiro); excluir a
--    nova, que nasceu de uma renegociação, desfaz a renegociação: a antiga volta a ficar em aberto.
create or replace function public.debt_delete(p_debt_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare d public.debts;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into d from public.debts where id = p_debt_id and user_id = auth.uid();
  if not found then raise exception 'divida invalida'; end if;
  if d.status = 'renegotiated' then raise exception 'divida renegociada: exclua a nova primeiro'; end if;
  if exists (select 1 from public.debt_payments where debt_id = p_debt_id) then
    raise exception 'Tem pagamentos: desfaca-os antes de excluir';
  end if;
  delete from public.debts where id = p_debt_id;
  if d.renegotiated_from is not null then
    update public.debts set status = 'active'
      where id = d.renegotiated_from and user_id = auth.uid() and status = 'renegotiated';
  end if;
end $fn$;

-- 6) Trava: a transação ligada a um pagamento de dívida não se apaga nem muda valor, tipo, situação ou data fora das
--    funções acima. Trocar a conta, a categoria ou a observação continua livre (excluir uma conta solta as transações
--    dela e segue funcionando).
create or replace function public.guard_debt_tx()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if coalesce(current_setting('app.debt_ctx', true), '') = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if exists (select 1 from public.debt_payments where transaction_id = old.id) then
    if tg_op = 'DELETE'
       or new.amount is distinct from old.amount
       or new.type is distinct from old.type
       or new.status is distinct from old.status
       or new.date is distinct from old.date then
      raise exception 'Transacao de pagamento de divida so muda pela tela da divida';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $fn$;

drop trigger if exists trg_guard_debt_tx on public.transactions;
create trigger trg_guard_debt_tx
  before update or delete on public.transactions
  for each row execute function public.guard_debt_tx();

revoke execute on function public.debt_pay(uuid, numeric, date, uuid, int, text, date) from public, anon;
grant execute on function public.debt_pay(uuid, numeric, date, uuid, int, text, date) to authenticated;
revoke execute on function public.debt_undo_payment(uuid) from public, anon;
grant execute on function public.debt_undo_payment(uuid) to authenticated;
revoke execute on function public.debt_renegotiate(uuid, numeric, int, date, numeric, date) from public, anon;
grant execute on function public.debt_renegotiate(uuid, numeric, int, date, numeric, date) to authenticated;
revoke execute on function public.debt_delete(uuid) from public, anon;
grant execute on function public.debt_delete(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
