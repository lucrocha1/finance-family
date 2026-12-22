-- Desfaz o 2026-12-22-zerar-financas.sql: devolve o que foi apagado, a partir da cópia em backup_financas_20261222.
-- Colar INTEIRO no SQL Editor e rodar. O que foi lançado depois do reset continua lá, e o saldo inicial das contas
-- volta a ser o de antes. É tudo ou nada, e a cópia não é apagada.
begin;

do $$
declare
  v_tabela text;
  v_colunas text;
  v_gatilho record;
  -- Na ordem de devolver: quem é apontado vem antes de quem aponta.
  v_devolver text[] := array[
    'notifications', 'csv_imports', 'budgets', 'budget_groups', 'budget_group_limits', 'budget_group_categories',
    'investments', 'transactions', 'investment_recurrences', 'investment_movements', 'investment_snapshots',
    'investment_values', 'planned_items', 'scheduled_payments', 'debts', 'debt_payments', 'goals', 'goal_contributions'
  ];
begin
  foreach v_tabela in array v_devolver loop
    continue when to_regclass('backup_financas_20261222.' || v_tabela) is null;

    -- Só as colunas que existem dos dois lados e que o banco não calcula sozinho.
    select string_agg(quote_ident(p.column_name), ', ' order by p.ordinal_position) into v_colunas
      from information_schema.columns p
      join information_schema.columns b
        on b.table_schema = 'backup_financas_20261222' and b.table_name = p.table_name and b.column_name = p.column_name
     where p.table_schema = 'public' and p.table_name = v_tabela and p.is_generated = 'NEVER';

    -- Sem os gatilhos: as linhas voltam como estavam, sem recalcular nem esbarrar nas travas.
    create temp table gatilhos_ligados on commit drop as
      select tgname from pg_trigger
       where tgrelid = ('public.' || v_tabela)::regclass and not tgisinternal and tgenabled = 'O';
    for v_gatilho in select tgname from gatilhos_ligados loop
      execute format('alter table public.%I disable trigger %I', v_tabela, v_gatilho.tgname);
    end loop;

    execute format('insert into public.%I (%s) select %s from backup_financas_20261222.%I on conflict do nothing',
      v_tabela, v_colunas, v_colunas, v_tabela);

    for v_gatilho in select tgname from gatilhos_ligados loop
      execute format('alter table public.%I enable trigger %I', v_tabela, v_gatilho.tgname);
    end loop;
    drop table gatilhos_ligados;
  end loop;

  update public.accounts a set initial_balance = b.initial_balance
    from backup_financas_20261222.accounts b where b.id = a.id;
  perform public.recompute_account_balance(a.id)
    from public.accounts a join backup_financas_20261222.accounts b on b.id = a.id;
end $$;

commit;

select a.name as conta, b.balance as saldo_antes_do_reset, a.balance as saldo_agora
  from public.accounts a join backup_financas_20261222.accounts b on b.id = a.id order by a.name;
