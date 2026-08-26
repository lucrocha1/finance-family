-- FASE 4 / Task 13: aporte recorrente (execução).
-- invest_run_recurrences: dispara a ocorrência DO MÊS de cada regra ativa cujo dia
--   já venceu e que ainda não rodou neste mês (idempotente via last_run). Chama
--   invest_contribute (que cria a transfer paga + movimento; o trigger aplica).
-- invest_create_recurrence: cria a regra (SECURITY DEFINER valida posse e deriva
--   family_id) e já roda a ocorrência deste mês se o dia passou.
-- Roda no client ao abrir o app (fallback do cron), como as recorrências de transação.

create or replace function public.invest_run_recurrences()
returns int language plpgsql security definer set search_path = public as $fn$
declare rec record; occ date; lastday int; fired int := 0;
begin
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

create or replace function public.invest_create_recurrence(
  p_investment_id uuid, p_account_id uuid, p_amount numeric, p_day int)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_fam uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'valor invalido'; end if;
  if p_day is null or p_day < 1 or p_day > 31 then raise exception 'dia invalido'; end if;
  v_fam := public._invest_assert_owner(p_investment_id, p_account_id);
  insert into public.investment_recurrences (investment_id, account_id, user_id, family_id, amount, day)
  values (p_investment_id, p_account_id, auth.uid(), v_fam, p_amount, p_day);
  perform public.invest_run_recurrences();
end $fn$;
