-- FASE 1 / Task 4: RPCs (SECURITY DEFINER). Único caminho de mutação de aporte/
-- resgate. Validam POSSE (investimento e conta são do auth.uid()) e setam o flag
-- app.investment_ctx pra passar pelo guard. Aporte à-vista/pendente, resgate imediato.

-- valida posse do investimento e (se houver) da conta; devolve family_id do investimento
create or replace function public._invest_assert_owner(p_investment_id uuid, p_account_id uuid)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid;
begin
  select family_id into v_fam from public.investments where id = p_investment_id and user_id = auth.uid();
  if v_fam is null then raise exception 'investimento invalido ou nao e seu'; end if;
  if p_account_id is not null and not exists (
    select 1 from public.accounts where id = p_account_id and user_id = auth.uid()
  ) then
    raise exception 'conta invalida ou nao e sua';
  end if;
  return v_fam;
end $fn$;

-- APORTE: cria a transfer (out) + o movimento pendente; o trigger aplica quando paga.
create or replace function public.invest_contribute(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_date date, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_status text; v_tx uuid; v_name text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name into v_name from public.investments where id = p_investment_id;
  v_status := case when p_date <= current_date then 'paid' else 'pending' end;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'out',
          coalesce(p_description, 'Aporte → ' || coalesce(v_name, 'investimento')),
          p_amount, p_date, p_account_id, null, v_status, p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'aporte', p_amount, p_amount, 0, p_date, false);
  return v_tx;
end $fn$;

-- RESGATE (imediato): captura o valor de mercado informado, calcula custo-base
-- proporcional e ganho realizado, cria a transfer (in) paga + o movimento; o trigger aplica.
create or replace function public.invest_redeem(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_market_value numeric, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_tx uuid; v_name text; v_i numeric; v_v numeric; v_delta numeric; v_gain numeric;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_market_value is null or p_market_value < 0 then raise exception 'valor de mercado invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name, amount_invested into v_name, v_i from public.investments where id = p_investment_id;
  -- captura o valor de mercado: unrealized_pnl = mercado - custo-base -> current_value = mercado
  update public.investments set unrealized_pnl = p_market_value - v_i where id = p_investment_id;
  v_v := p_market_value;
  if p_amount > v_v + 0.005 then raise exception 'resgate maior que o valor atual da posicao'; end if;
  if v_v <= 0 then
    v_delta := v_i; v_gain := -v_i;                        -- realizar perda total
  elsif p_amount >= v_v - 0.005 then
    v_delta := v_i; v_gain := p_amount - v_i;              -- resgate total: zera exato
  else
    v_delta := round(p_amount * (v_i / v_v), 2);
    v_gain := p_amount - v_delta;
  end if;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'in',
          coalesce(p_description, 'Resgate ← ' || coalesce(v_name, 'investimento')),
          p_amount, current_date, p_account_id, null, 'paid', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, market_value_at, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'resgate', p_amount, v_delta, v_gain, v_v, current_date, false);
  return v_tx;
end $fn$;

-- SETTLE: quita um aporte PENDENTE (agendado/recorrente) — realinha a data pra hoje
-- e marca paga; o trigger sobe o investimento na data (uma vez).
create or replace function public.invest_settle(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (
    select 1 from public.transactions where id = p_transaction_id and user_id = auth.uid() and investment_id is not null
  ) then raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx', 'on', true);
  update public.transactions set status = 'paid', date = current_date
    where id = p_transaction_id and status <> 'paid';
end $fn$;

-- EXCLUIR movimento (excluir e refazer): apaga a transfer -> triggers estornam
-- conta + investimento + movimento, atomicamente.
create or replace function public.invest_delete_movement(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (
    select 1 from public.transactions where id = p_transaction_id and user_id = auth.uid() and investment_id is not null
  ) then raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx', 'on', true);
  delete from public.transactions where id = p_transaction_id;
end $fn$;

-- EXCLUIR investimento: bloqueado enquanto houver movimento (resgate tudo antes).
create or replace function public.invest_delete(p_investment_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.investments where id = p_investment_id and user_id = auth.uid()) then
    raise exception 'investimento invalido';
  end if;
  if exists (select 1 from public.investment_movements where investment_id = p_investment_id) then
    raise exception 'Resgate todo o valor antes de excluir este investimento';
  end if;
  delete from public.investments where id = p_investment_id;
end $fn$;
