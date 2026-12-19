-- Pontos de valor dos investimentos (o histórico do gráfico de evolução) e o valor de hoje recalculado a partir
-- do ponto mais recente. Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Banco").
--
-- Aplicar ANTES de publicar o app novo, inteira, no SQL Editor.
-- Diagnóstico antes (e depois, para comparar):
--   select to_regclass('public.investment_values');                      -- antes: nulo
--   select count(*) from public.investment_movements m join public.transactions t on t.id = m.transaction_id
--     where m.consolidated = false and t.status = 'paid';                 -- movimentos presos (o reparo de agosto aplica)
--   select i.id, i.name, i.amount_invested, coalesce(sum(case m.kind when 'resgate' then -m.invested_delta
--          else m.invested_delta end) filter (where m.consolidated), 0) as soma
--     from public.investments i left join public.investment_movements m on m.investment_id = i.id
--     group by i.id having abs(i.amount_invested - coalesce(sum(case m.kind when 'resgate' then -m.invested_delta
--          else m.invested_delta end) filter (where m.consolidated), 0)) > 0.005;   -- quem não bate (depois: nenhum)
begin;

-- 1) Pontos de valor. Gravados só pelas funções abaixo: o ponto mais recente decide o valor de hoje.
create table public.investment_values (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  investment_id uuid not null references public.investments (id) on delete cascade,
  valor_em date not null,
  valor numeric(14,2) not null check (valor >= 0),
  origem text not null default 'manual' check (origem in ('manual','abertura','resgate','legado')),
  transaction_id uuid references public.transactions (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Um ponto digitado por investimento por dia (salvar de novo troca); o do resgate é linha à parte.
create unique index investment_values_dia_uniq
  on public.investment_values (investment_id, valor_em)
  where origem <> 'resgate';
create index investment_values_ordem
  on public.investment_values (investment_id, valor_em desc, updated_at desc);

create trigger trg_investment_values_updated_at before update on public.investment_values
  for each row execute function public.set_updated_at_timestamp();

alter table public.investment_values enable row level security;
create policy investment_values_select_own
  on public.investment_values for select to authenticated
  using (user_id = auth.uid());

-- 2) Quando cada movimento foi consolidado (a ordem entre ponto e movimento no mesmo dia).
alter table public.investment_movements add column if not exists consolidado_em timestamptz;
update public.investment_movements set consolidado_em = created_at where consolidado_em is null;
alter table public.investment_movements alter column consolidado_em set default now();

-- 3) O gatilho dos movimentos, igual ao de 20260825100100, gravando consolidado_em.
create or replace function public.apply_investment_movement()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  mv public.investment_movements;
begin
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
      update public.investment_movements set consolidated = true, consolidado_em = now() where id = mv.id;
    end if;
  end if;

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
        update public.investment_movements set consolidated = false, consolidado_em = null where id = mv.id;
      end if;
    elsif tg_op = 'DELETE' then
      delete from public.investment_movements where transaction_id = old.id;
    end if;
  end if;

  return coalesce(new, old);
end $fn$;

-- 4) Reparo de agosto, de novo (o mesmo bloco da 20260826110000): aplica os movimentos que ficaram sem
--    consolidar com a transferência já paga. Só age onde há caso.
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

-- 5) Reparo da abertura: investimentos criados pela tela antiga sem o movimento de abertura. Grava a diferença
--    entre o custo-base e a soma dos movimentos, na data de criação. Não muda amount_invested.
insert into public.investment_movements
  (investment_id, account_id, user_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated, consolidado_em)
select i.id, null, i.user_id, null, 'abertura', x.d, x.d, 0, coalesce(i.created_at::date, current_date), true, coalesce(i.created_at, now())
from public.investments i
cross join lateral (
  select round(coalesce(i.amount_invested, 0) - coalesce(sum(case m.kind when 'resgate' then -m.invested_delta else m.invested_delta end), 0), 2) as d
  from public.investment_movements m
  where m.investment_id = i.id and m.consolidated
) x
where x.d > 0.005;

-- 6) Valor de hoje = ponto mais recente + aportes − resgates registrados depois dele (interna).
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

-- 7) Atualizar valores: um ponto por investimento na data (troca o do dia) e recalcula. Se for o primeiro ponto do
--    investimento e a data for passada, guarda antes o valor que o app tinha como ponto "legado" de hoje: sem isso, o
--    valor de hoje passaria a sair do ponto antigo e o valor que a tela antiga tinha se perderia.
create or replace function public.invest_set_values(p_data date, p_itens jsonb, p_hoje date default null)
returns int language plpgsql security definer set search_path = public as $fn$
declare it jsonb; v_id uuid; v_valor numeric; v_inicio date; n int := 0; v_hoje_em date := coalesce(p_hoje, current_date);
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_data is null or p_data > current_date then raise exception 'data invalida'; end if;
  if v_hoje_em > current_date + 1 or v_hoje_em < current_date - 1 then raise exception 'data invalida'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then raise exception 'itens invalidos'; end if;
  for it in select value from jsonb_array_elements(p_itens) loop
    v_id := (it->>'investment_id')::uuid;
    v_valor := round((it->>'valor')::numeric, 2);
    if v_valor is null or v_valor < 0 or v_valor > 999999999999.99 then raise exception 'valor invalido'; end if;
    perform public._invest_assert_owner(v_id, null);
    select min(date) into v_inicio from public.investment_movements where investment_id = v_id and consolidated;
    if v_inicio is null then raise exception 'investimento ainda sem aporte'; end if;
    if p_data < v_inicio then raise exception 'data antes do inicio do investimento'; end if;
    if p_data < v_hoje_em and not exists (select 1 from public.investment_values where investment_id = v_id) then
      insert into public.investment_values (user_id, investment_id, valor_em, valor, origem)
      select auth.uid(), v_id, v_hoje_em, greatest(round(current_value, 2), 0), 'legado' from public.investments where id = v_id;
    end if;
    insert into public.investment_values (user_id, investment_id, valor_em, valor, origem)
    values (auth.uid(), v_id, p_data, v_valor, 'manual')
    on conflict (investment_id, valor_em) where origem <> 'resgate' do update
      set valor = excluded.valor, origem = 'manual', transaction_id = null
      where investment_values.valor is distinct from excluded.valor;
    perform public._invest_recompute(v_id);
    n := n + 1;
  end loop;
  return n;
end $fn$;

-- 8) Apagar um ponto digitado (o do resgate só sai desfazendo o resgate) e recalcular.
create or replace function public.invest_delete_value(p_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v public.investment_values;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  select * into v from public.investment_values where id = p_id and user_id = auth.uid();
  if not found then raise exception 'valor invalido'; end if;
  if v.origem = 'resgate' then raise exception 'desfaca o resgate para tirar este valor'; end if;
  delete from public.investment_values where id = p_id;
  perform public._invest_recompute(v.investment_id);
end $fn$;

-- 9) Criar investimento: com o que já está aplicado vira abertura (sem mexer em conta) na data "desde" e o
--    primeiro ponto, o "vale hoje", na data de hoje do app (p_hoje; o banco está em UTC).
create or replace function public.invest_create(
  p_name text, p_type text, p_institution text, p_target_value numeric, p_target_date date, p_notes text,
  p_aplicado numeric, p_vale_hoje numeric, p_data date, p_hoje date default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_id uuid; v_aplicado numeric := round(coalesce(p_aplicado, 0), 2); v_hoje numeric;
  v_hoje_em date := coalesce(p_hoje, current_date);
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_name is null or char_length(btrim(p_name)) < 2 or char_length(btrim(p_name)) > 120 then raise exception 'nome invalido'; end if;
  if p_type is null or p_type not in ('stocks','crypto','fixed_income','fund','savings','real_estate','other') then raise exception 'tipo invalido'; end if;
  if v_aplicado < 0 or (p_vale_hoje is not null and p_vale_hoje < 0) then raise exception 'valor invalido'; end if;
  if p_data is null or p_data > current_date then raise exception 'data invalida'; end if;
  if v_hoje_em < p_data or v_hoje_em > current_date + 1 then raise exception 'data invalida'; end if;
  if p_target_value is not null and p_target_value <= 0 then raise exception 'meta invalida'; end if;
  v_hoje := round(coalesce(p_vale_hoje, v_aplicado), 2);
  insert into public.investments (user_id, name, type, institution, target_value, target_date, notes, amount_invested, unrealized_pnl)
  values (auth.uid(), btrim(p_name), p_type, nullif(btrim(coalesce(p_institution, '')), ''), p_target_value,
          case when p_target_value is null then null else p_target_date end, nullif(btrim(coalesce(p_notes, '')), ''),
          v_aplicado, case when v_aplicado > 0 then v_hoje - v_aplicado else 0 end)
  returning id into v_id;
  if v_aplicado > 0 then
    insert into public.investment_movements
      (investment_id, account_id, user_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated, consolidado_em)
    values (v_id, null, auth.uid(), null, 'abertura', v_aplicado, v_aplicado, 0, p_data, true, now());
    insert into public.investment_values (user_id, investment_id, valor_em, valor, origem)
    values (auth.uid(), v_id, v_hoje_em, v_hoje, 'abertura');
  end if;
  return v_id;
end $fn$;

-- 10) Aporte: o de 20260826110000 (nasce pendente, só depois vira pago), sem a coluna da família, e recalcula.
create or replace function public.invest_contribute(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_date date, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_tx uuid; v_name text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  perform public._invest_assert_owner(p_investment_id, p_account_id);
  select name into v_name from public.investments where id = p_investment_id;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), 'transfer', 'out', coalesce(p_description, 'Aporte → ' || coalesce(v_name, 'investimento')),
          p_amount, p_date, p_account_id, null, 'pending', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_tx, 'aporte', p_amount, p_amount, 0, p_date, false);
  if p_date <= current_date then
    update public.transactions set status = 'paid' where id = v_tx;
  end if;
  perform public._invest_recompute(p_investment_id);
  return v_tx;
end $fn$;

-- 11) Resgate: o de 20260826110000, sem a família; o valor de mercado confirmado vira um ponto (depois do resgate).
--     As datas saem de p_hoje (o dia do app): o banco está em UTC e, depois das 21h, current_date já é amanhã.
--     A versão de cinco parâmetros sai: com as duas, a chamada do app ficaria ambígua.
drop function if exists public.invest_redeem(uuid, uuid, numeric, numeric, text);
create or replace function public.invest_redeem(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_market_value numeric, p_description text default null, p_hoje date default null)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_tx uuid; v_name text; v_i numeric; v_v numeric; v_delta numeric; v_gain numeric; v_hoje_em date := coalesce(p_hoje, current_date);
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_market_value is null or p_market_value < 0 then raise exception 'valor de mercado invalido'; end if;
  if v_hoje_em > current_date + 1 or v_hoje_em < current_date - 1 then raise exception 'data invalida'; end if;
  perform public._invest_assert_owner(p_investment_id, p_account_id);
  select name, amount_invested into v_name, v_i from public.investments where id = p_investment_id;
  update public.investments set unrealized_pnl = p_market_value - v_i where id = p_investment_id;
  v_v := p_market_value;
  if p_amount > v_v + 0.005 then raise exception 'resgate maior que o valor atual da posicao'; end if;
  if v_v <= 0 then v_delta := v_i; v_gain := -v_i;
  elsif p_amount >= v_v - 0.005 then v_delta := v_i; v_gain := p_amount - v_i;
  else v_delta := round(p_amount * (v_i / v_v), 2); v_gain := p_amount - v_delta; end if;
  perform set_config('app.investment_ctx', 'on', true);
  insert into public.transactions (user_id, type, transfer_direction, description, amount, date, account_id, card_id, status, investment_id)
  values (auth.uid(), 'transfer', 'in', coalesce(p_description, 'Resgate ← ' || coalesce(v_name, 'investimento')),
          p_amount, v_hoje_em, p_account_id, null, 'pending', p_investment_id)
  returning id into v_tx;
  insert into public.investment_movements (investment_id, account_id, user_id, transaction_id, kind, amount, invested_delta, realized_gain, market_value_at, date, consolidated)
  values (p_investment_id, p_account_id, auth.uid(), v_tx, 'resgate', p_amount, v_delta, v_gain, v_v, v_hoje_em, false);
  update public.transactions set status = 'paid' where id = v_tx;
  insert into public.investment_values (user_id, investment_id, valor_em, valor, origem, transaction_id)
  values (auth.uid(), p_investment_id, v_hoje_em, greatest(round(v_v - p_amount, 2), 0), 'resgate', v_tx);
  perform public._invest_recompute(p_investment_id);
  return v_tx;
end $fn$;

-- 12) Confirmar aporte agendado: o movimento passa para hoje (o dia do app), como a transferência, e recalcula.
--     A versão de um parâmetro sai (a chamada ficaria ambígua).
drop function if exists public.invest_settle(uuid);
create or replace function public.invest_settle(p_transaction_id uuid, p_hoje date default null)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_inv uuid; v_hoje_em date := coalesce(p_hoje, current_date);
begin
  if v_hoje_em > current_date + 1 or v_hoje_em < current_date - 1 then raise exception 'data invalida'; end if;
  select investment_id into v_inv from public.transactions
    where id = p_transaction_id and user_id = auth.uid() and investment_id is not null;
  if not found then raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx', 'on', true);
  update public.investment_movements set date = v_hoje_em where transaction_id = p_transaction_id and consolidated = false;
  update public.transactions set status = 'paid', date = v_hoje_em where id = p_transaction_id and status <> 'paid';
  perform public._invest_recompute(v_inv);
end $fn$;

-- 13) Desfazer aporte/resgate (ou cancelar agendado). A transação sai de paga primeiro (o gatilho estorna conta e
--     investido) e o movimento sai antes dela: o movimento aponta para a transação com RESTRICT, e apagar a
--     transação com ele ainda ali era recusado antes de o gatilho rodar.
create or replace function public.invest_delete_movement(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_inv uuid;
begin
  select investment_id into v_inv from public.transactions
    where id = p_transaction_id and user_id = auth.uid() and investment_id is not null;
  if not found then raise exception 'transacao invalida'; end if;
  perform set_config('app.investment_ctx', 'on', true);
  delete from public.investment_values where transaction_id = p_transaction_id;
  update public.transactions set status = 'pending' where id = p_transaction_id and status = 'paid';
  delete from public.investment_movements where transaction_id = p_transaction_id;
  delete from public.transactions where id = p_transaction_id;
  perform public._invest_recompute(v_inv);
end $fn$;

-- 14) Excluir investimento: só trava com aporte ou resgate; a abertura e os pontos saem junto.
create or replace function public.invest_delete(p_investment_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if not exists (select 1 from public.investments where id = p_investment_id and user_id = auth.uid()) then
    raise exception 'investimento invalido';
  end if;
  if exists (select 1 from public.investment_movements where investment_id = p_investment_id and kind in ('aporte','resgate')) then
    raise exception 'Este investimento tem aportes ou resgates: desfaca-os antes de excluir';
  end if;
  delete from public.investment_movements where investment_id = p_investment_id and kind = 'abertura';
  delete from public.investments where id = p_investment_id;
end $fn$;

revoke execute on function public._invest_recompute(uuid) from public, anon, authenticated;
revoke execute on function public.invest_set_values(date, jsonb, date) from public, anon;
grant execute on function public.invest_set_values(date, jsonb, date) to authenticated;
revoke execute on function public.invest_redeem(uuid, uuid, numeric, numeric, text, date) from public, anon;
grant execute on function public.invest_redeem(uuid, uuid, numeric, numeric, text, date) to authenticated;
revoke execute on function public.invest_settle(uuid, date) from public, anon;
grant execute on function public.invest_settle(uuid, date) to authenticated;
revoke execute on function public.invest_delete_value(uuid) from public, anon;
grant execute on function public.invest_delete_value(uuid) to authenticated;
revoke execute on function public.invest_create(text, text, text, numeric, date, text, numeric, numeric, date, date) from public, anon;
grant execute on function public.invest_create(text, text, text, numeric, date, text, numeric, numeric, date, date) to authenticated;

notify pgrst, 'reload schema';
commit;
