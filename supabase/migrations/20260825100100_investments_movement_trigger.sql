-- FASE 1 / Task 2: trigger que aplica/estorna o efeito do investimento quando a
-- transação (com investment_id) vira paga / sai de paga / é excluída. Espelha o
-- trigger de saldo (recompute_account_balance). Idempotente via flag consolidated.
create or replace function public.apply_investment_movement()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  mv public.investment_movements;
begin
  -- CONSOLIDAR + APLICAR quando a transação (com investment_id) está/fica paga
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

  -- ESTORNAR quando sai de paga (UPDATE paid->outro) ou DELETE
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
      -- movimento pendente (nunca consolidado) some junto, sem estorno a fazer
      delete from public.investment_movements where transaction_id = old.id;
    end if;
  end if;

  return coalesce(new, old);
end $fn$;

drop trigger if exists trg_investments_apply_movement on public.transactions;
create trigger trg_investments_apply_movement
  after insert or update or delete on public.transactions
  for each row execute function public.apply_investment_movement();
