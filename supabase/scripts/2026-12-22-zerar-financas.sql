-- Zerar as finanças para recomeçar (22/12/2026). NÃO é migration: é um acerto de dados, para rodar uma vez só.
--
-- Como usar: colar INTEIRO no SQL Editor do Supabase e rodar. O SQL Editor avisa que a consulta apaga dados: confirme.
-- No fim aparece uma tabela com o que foi apagado (a coluna sobraram tem que ser 0 em todas).
--
-- Apaga: transações, dívidas, agenda de pagamentos, planejados, investimentos, orçamentos e grupos, metas e avisos.
-- Mantém: contas (com o saldo zerado), cartões, benefícios e usos da sala VIP, categorias e tudo fora de Finanças.
-- Antes de apagar, copia tudo para o esquema backup_financas_20261222 (o app não enxerga esse esquema).
-- Para voltar atrás: 2026-12-22-zerar-financas-desfazer.sql.
--
-- É tudo ou nada: se algo não bater, dá erro e nada muda. Rodar de novo dá erro no "create schema" e não apaga nada.
begin;

create schema backup_financas_20261222;
revoke all on schema backup_financas_20261222 from public, anon, authenticated;

create table backup_financas_20261222.resumo (ordem int, item text, apagadas bigint, sobraram bigint);

do $$
declare
  v_uid uuid;
  v_email text;
  v_i int;
  v_tabela text;
  v_filtro text;
  v_copiadas bigint;
  v_apagadas bigint;
  v_sobraram bigint;
  v_txt text;
  v_gatilho record;
  -- Na ordem de apagar: quem aponta vem antes de quem é apontado. $1 é o usuário.
  v_apagar text[][] := array[
    ['goal_contributions',      'goal_id in (select id from public.goals where user_id = $1)'],
    ['goals',                   'user_id = $1'],
    ['debt_payments',           'debt_id in (select id from public.debts where user_id = $1)'],
    ['debts',                   'user_id = $1'],
    ['scheduled_payments',      'user_id = $1'],
    ['planned_items',           'user_id = $1'],
    ['investment_values',       'investment_id in (select id from public.investments where user_id = $1)'],
    ['investment_snapshots',    'investment_id in (select id from public.investments where user_id = $1)'],
    ['investment_movements',    'investment_id in (select id from public.investments where user_id = $1)'],
    ['investment_recurrences',  'investment_id in (select id from public.investments where user_id = $1)'],
    ['transactions',            'user_id = $1'],
    ['investments',             'user_id = $1'],
    ['budget_group_categories', 'group_id in (select id from public.budget_groups where user_id = $1)'],
    ['budget_group_limits',     'group_id in (select id from public.budget_groups where user_id = $1)'],
    ['budget_groups',           'user_id = $1'],
    ['budgets',                 'user_id = $1'],
    ['csv_imports',             'user_id = $1'],
    ['notifications',           'user_id = $1']
  ];
  v_nomes text[] := array[]::text[];
  -- Tabelas que ficam. Uma tabela fora das duas listas aparece no resumo, sem ser tocada.
  v_ficam text[] := array[
    'accounts', 'cards', 'card_benefits', 'card_benefit_uses', 'categories', 'profiles', 'families', 'family_members',
    'notification_preferences', 'push_subscriptions', 'areas', 'projects', 'deliverables', 'tasks',
    'task_checklist_items', 'habits', 'habit_days', 'metric_entries', 'knowledge_subjects', 'notes', 'note_links'
  ];
begin
  -- 1) O usuário: o dono dos projetos de Tarefas & Projetos. Só segue se for um só.
  if (select count(distinct user_id) from public.projects) <> 1 then
    raise exception 'Nada foi apagado: esperava um dono só em projects, achei %', (select count(distinct user_id) from public.projects);
  end if;
  select distinct user_id into v_uid from public.projects;
  select email into v_email from auth.users where id = v_uid;

  for v_i in 1 .. array_length(v_apagar, 1) loop
    if to_regclass('public.' || v_apagar[v_i][1]) is not null then
      v_nomes := v_nomes || v_apagar[v_i][1];
    end if;
  end loop;

  -- 2) Nenhuma outra tabela pode apontar para o que vai sair (senão ela mudaria junto, sem cópia).
  select string_agg(distinct con.conrelid::regclass::text, ', ') into v_txt
    from pg_constraint con
    join pg_class alvo on alvo.oid = con.confrelid
    join pg_namespace na on na.oid = alvo.relnamespace
    join pg_class origem on origem.oid = con.conrelid
    join pg_namespace no on no.oid = origem.relnamespace
   where con.contype = 'f' and na.nspname = 'public' and alvo.relname = any (v_nomes)
     and not (no.nspname = 'public' and origem.relname = any (v_nomes));
  if v_txt is not null then
    raise exception 'Nada foi apagado: tabela fora da lista aponta para o que seria apagado: %', v_txt;
  end if;

  -- 3) A cópia de tudo, antes de apagar qualquer coisa. As contas entram por causa do saldo inicial.
  execute 'create table backup_financas_20261222.accounts as select * from public.accounts where user_id = $1'
    using v_uid;
  for v_i in 1 .. array_length(v_apagar, 1) loop
    v_tabela := v_apagar[v_i][1];
    v_filtro := v_apagar[v_i][2];
    continue when not (v_tabela = any (v_nomes));
    execute format('create table backup_financas_20261222.%I as select * from public.%I where %s', v_tabela, v_tabela, v_filtro)
      using v_uid;
  end loop;

  -- 4) Os gatilhos destas tabelas (as travas de investimento, dívida e agenda, e os que recalculam totais) ficam
  --    desligados até o passo 7. Só os que estavam ligados; as chaves estrangeiras continuam valendo.
  create temp table gatilhos_ligados on commit drop as
    select c.relname as tabela, g.tgname as gatilho
      from pg_trigger g
      join pg_class c on c.oid = g.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = any (v_nomes) and not g.tgisinternal and g.tgenabled = 'O';
  for v_gatilho in select * from gatilhos_ligados loop
    execute format('alter table public.%I disable trigger %I', v_gatilho.tabela, v_gatilho.gatilho);
  end loop;

  insert into backup_financas_20261222.resumo values (0, 'usuário: ' || coalesce(v_email, v_uid::text), null, null);

  -- 5) Apagar, conferindo que saiu exatamente o que foi copiado.
  for v_i in 1 .. array_length(v_apagar, 1) loop
    v_tabela := v_apagar[v_i][1];
    v_filtro := v_apagar[v_i][2];
    continue when not (v_tabela = any (v_nomes));
    execute format('delete from public.%I where %s', v_tabela, v_filtro) using v_uid;
    get diagnostics v_apagadas = row_count;
    execute format('select count(*) from backup_financas_20261222.%I', v_tabela) into v_copiadas;
    if v_apagadas <> v_copiadas then
      raise exception 'Nada foi apagado: % tinha % linhas na cópia e % para apagar. Feche o Flow e rode de novo.',
        v_tabela, v_copiadas, v_apagadas;
    end if;
    insert into backup_financas_20261222.resumo values (v_i, v_tabela, v_apagadas, null);
  end loop;

  -- 6) Contas com o saldo zerado.
  update public.accounts set initial_balance = 0, balance = 0 where user_id = v_uid;
  if exists (select 1 from public.accounts where user_id = v_uid and (balance <> 0 or initial_balance <> 0)) then
    raise exception 'Nada foi apagado: uma conta não ficou com o saldo zerado';
  end if;

  -- 7) Gatilhos religados.
  for v_gatilho in select * from gatilhos_ligados loop
    execute format('alter table public.%I enable trigger %I', v_gatilho.tabela, v_gatilho.gatilho);
  end loop;

  -- 8) Conferência final: nada sobrou.
  for v_i in 1 .. array_length(v_apagar, 1) loop
    v_tabela := v_apagar[v_i][1];
    continue when not (v_tabela = any (v_nomes));
    execute format('select count(*) from public.%I where %s', v_tabela, v_apagar[v_i][2]) into v_sobraram using v_uid;
    if v_sobraram <> 0 then
      raise exception 'Nada foi apagado: sobraram % linhas em %', v_sobraram, v_tabela;
    end if;
    update backup_financas_20261222.resumo set sobraram = v_sobraram where item = v_tabela;
  end loop;

  -- 9) Para saber: o que ficou, e tabelas que este arquivo não conhece.
  insert into backup_financas_20261222.resumo
    select 100, 'ficaram: ' || (select count(*) from public.accounts where user_id = v_uid) || ' contas (saldo zerado), '
      || (select count(*) from public.cards where user_id = v_uid) || ' cartões, '
      || (select count(*) from public.categories where user_id = v_uid) || ' categorias', null, null;
  insert into backup_financas_20261222.resumo
    select 101, 'não mexi (tabela que eu não conhecia): ' || t.table_name, null, null
      from information_schema.tables t
     where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
       and not (t.table_name = any (v_ficam)) and not (t.table_name = any (v_nomes));
end $$;

commit;

select item, apagadas, sobraram from backup_financas_20261222.resumo order by ordem, item;
