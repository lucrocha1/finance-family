-- Aporte recorrente em investimento, sem família.
-- A migration 20260826100000 nunca foi aplicada no banco: o app chama invest_create_recurrence
-- (ao marcar "repetir todo mês" num aporte) e invest_run_recurrences (ao abrir Investimentos),
-- e as duas não existiam. Esta recria as duas por usuário, sem family_id, para continuarem
-- valendo depois da etapa 2 (que apaga a coluna). Depende da 20261215120000 (family_id opcional).
-- Pode rodar mais de uma vez (create or replace). Rodar inteira no SQL Editor.
begin;

-- Dispara a ocorrência DESTE MÊS de cada regra ativa do usuário cujo dia já chegou e que ainda
-- não rodou neste mês (last_run). Cada ocorrência é um aporte comum (invest_contribute).
-- Sem login não faz nada (o app chama ao abrir a tela e ignora o resultado).
create or replace function public.invest_run_recurrences()
returns int language plpgsql security definer set search_path = public as $fn$
declare rec record; occ date; lastday int; fired int := 0;
begin
  if auth.uid() is null then return 0; end if;
  for rec in
    select * from public.investment_recurrences
    where user_id = auth.uid() and active
      and (end_date is null or end_date >= current_date)
  loop
    lastday := extract(day from (date_trunc('month', current_date) + interval '1 month - 1 day'))::int;
    occ := make_date(
      extract(year from current_date)::int,
      extract(month from current_date)::int,
      least(rec.day, lastday)
    );
    if occ <= current_date
       and (rec.last_run is null or rec.last_run < date_trunc('month', current_date)::date) then
      perform public.invest_contribute(rec.investment_id, rec.account_id, rec.amount, occ, 'Aporte recorrente');
      update public.investment_recurrences set last_run = current_date where id = rec.id;
      fired := fired + 1;
    end if;
  end loop;
  return fired;
end $fn$;

-- Cria a regra (investimento e conta do próprio usuário) e já roda a ocorrência deste mês
-- se o dia já chegou.
create or replace function public.invest_create_recurrence(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_day int)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_day is null or p_day < 1 or p_day > 31 then raise exception 'dia invalido'; end if;
  if p_account_id is null then raise exception 'conta obrigatoria'; end if;
  perform public._invest_assert_owner(p_investment_id, p_account_id);
  insert into public.investment_recurrences (investment_id, account_id, user_id, amount, day)
  values (p_investment_id, p_account_id, auth.uid(), p_amount, p_day);
  perform public.invest_run_recurrences();
end $fn$;

revoke execute on function public.invest_run_recurrences() from public, anon;
grant execute on function public.invest_run_recurrences() to authenticated;
revoke execute on function public.invest_create_recurrence(uuid, uuid, numeric, int) from public, anon;
grant execute on function public.invest_create_recurrence(uuid, uuid, numeric, int) to authenticated;

notify pgrst, 'reload schema';
commit;
