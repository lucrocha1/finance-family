-- FASE 1 / Task 5: abertura do legado. Cada investimento existente ganha 1 movimento
-- kind='abertura' (sem transaction, sem debitar conta) registrando o custo-base atual,
-- tornando a invariante Σ(invested_delta consolidado) == amount_invested auditável.
-- NÃO altera amount_invested (só registra); o dinheiro do legado já saiu na vida real.
insert into public.investment_movements
  (investment_id, account_id, user_id, family_id, transaction_id, kind, amount, invested_delta, realized_gain, date, consolidated)
select i.id, null, i.user_id, i.family_id, null, 'abertura',
       coalesce(i.amount_invested, 0), coalesce(i.amount_invested, 0), 0,
       coalesce(i.created_at::date, current_date), true
from public.investments i
where not exists (select 1 from public.investment_movements m where m.investment_id = i.id);
