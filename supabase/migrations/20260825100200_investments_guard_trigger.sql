-- FASE 1 / Task 3: guard de imutabilidade. Rejeita UPDATE/DELETE direto de uma
-- transação com investment_id fora do contexto das RPCs (que setam app.investment_ctx).
-- Sem isso, editar/excluir/marcar-pago o aporte pela lista de Transações
-- dessincronizaria conta x investimento (a RLS sozinha deixaria o dono mutar).
create or replace function public.guard_investment_tx()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if (case when tg_op = 'DELETE' then old.investment_id else new.investment_id end) is not null
     and coalesce(current_setting('app.investment_ctx', true), '') <> 'on' then
    raise exception 'Transacao de investimento so pode ser alterada/excluida pelo fluxo de Investimentos';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $fn$;

drop trigger if exists trg_guard_investment_tx on public.transactions;
create trigger trg_guard_investment_tx
  before update or delete on public.transactions
  for each row execute function public.guard_investment_tx();
