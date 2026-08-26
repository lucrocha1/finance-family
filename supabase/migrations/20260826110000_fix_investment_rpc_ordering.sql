-- BUGFIX: aporte/resgate debitavam/creditavam a conta mas NÃO subiam o investimento.
-- Causa: a RPC inseria a transfer JÁ paga e só depois o investment_movements. O trigger
-- AFTER INSERT (apply_investment_movement) rodava ao inserir a transfer, quando o movimento
-- ainda não existia → não encontrava nada → não aplicava o efeito no investimento.
-- Fix: cria a transfer PENDENTE, insere o movimento, e SÓ ENTÃO marca paga (UPDATE) — aí o
-- trigger roda com o movimento já presente e consolida/aplica. Idem no resgate.
-- Inclui reparo dos movimentos que ficaram "presos" (não consolidados) por causa do bug.

create or replace function public.invest_contribute(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_date date, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_tx uuid; v_name text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name into v_name from public.investments where id = p_investment_id;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'out', coalesce(p_description, 'Aporte → ' || coalesce(v_name, 'investimento')),
          p_amount, p_date, p_account_id, null, 'pending', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'aporte', p_amount, p_amount, 0, p_date, false);
  if p_date <= current_date then
    update public.transactions set status = 'paid' where id = v_tx;  -- trigger sobe o investido + saldo debita
  end if;
  return v_tx;
end $fn$;

create or replace function public.invest_redeem(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_market_value numeric, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid; v_tx uuid; v_name text; v_i numeric; v_v numeric; v_delta numeric; v_gain numeric;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_market_value is null or p_market_value < 0 then raise exception 'valor de mercado invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  select name, amount_invested into v_name, v_i from public.investments where id = p_investment_id;
  update public.investments set unrealized_pnl = p_market_value - v_i where id = p_investment_id;
  v_v := p_market_value;
  if p_amount > v_v + 0.005 then raise exception 'resgate maior que o valor atual da posicao'; end if;
  if v_v <= 0 then v_delta := v_i; v_gain := -v_i;
  elsif p_amount >= v_v - 0.005 then v_delta := v_i; v_gain := p_amount - v_i;
  else v_delta := round(p_amount * (v_i / v_v), 2); v_gain := p_amount - v_delta; end if;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, family_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), v_fam, 'transfer', 'in', coalesce(p_description, 'Resgate ← ' || coalesce(v_name, 'investimento')),
          p_amount, current_date, p_account_id, null, 'pending', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, market_value_at, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, v_tx, 'resgate', p_amount, v_delta, v_gain, v_v, current_date, false);
  update public.transactions set status = 'paid' where id = v_tx;  -- trigger sobe/aplica + saldo credita
  return v_tx;
end $fn$;

-- Reparo: aplica os movimentos que ficaram não-consolidados (bug de ordem) cujas
-- transações estão pagas. Idempotente (só pega consolidated=false + status='paid').
do $$
declare mv record;
begin
  for mv in
    select m.* from public.investment_movements m
    join public.transactions t on t.id = m.transaction_id
    where m.consolidated = false and t.status = 'paid' and m.kind in ('aporte','resgate')
  loop
    if mv.kind = 'aporte' then
      update public.investments set amount_invested = amount_invested + mv.invested_delta
        where id = mv.investment_id;
    else
      update public.investments set
        amount_invested = greatest(0, amount_invested - mv.invested_delta),
        unrealized_pnl = unrealized_pnl - mv.realized_gain,
        realized_gain_total = realized_gain_total + mv.realized_gain
        where id = mv.investment_id;
    end if;
    update public.investment_movements set consolidated = true where id = mv.id;
  end loop;
end $$;
