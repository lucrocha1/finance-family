-- Diagnóstico de família (Flow, Fase 0, parte 2, etapa 0).
-- SÓ LEITURA: não muda nada no banco.
-- Como usar: colar no SQL Editor do Supabase, rodar e exportar o resultado em CSV.
-- Roda antes da migration da etapa 1 e de novo depois, para comparar.
-- Spec: docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md

select secao, nome, detalhe
from (
  -- Tabelas com family_id e se a coluna é obrigatória.
  select 'coluna_family_id' as secao,
         c.table_name::text as nome,
         case c.is_nullable when 'NO' then 'obrigatoria' else 'opcional' end as detalhe
  from information_schema.columns c
  join information_schema.tables t
    on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public'
    and c.column_name = 'family_id'
    and t.table_type = 'BASE TABLE'

  union all
  -- Chaves estrangeiras para families e family_members (a definição mostra o "on delete").
  select 'fk',
         con.conrelid::regclass::text || '.' || con.conname,
         pg_get_constraintdef(con.oid)
  from pg_constraint con
  where con.contype = 'f'
    and con.confrelid in ('public.families'::regclass, 'public.family_members'::regclass)

  union all
  -- Unicidades (constraints e índices únicos) que incluem family_id.
  select 'unicidade',
         ix.indexrelid::regclass::text,
         pg_get_indexdef(ix.indexrelid)
  from pg_index ix
  join pg_class tbl on tbl.oid = ix.indrelid
  join pg_namespace ns on ns.oid = tbl.relnamespace
  where ix.indisunique
    and ns.nspname = 'public'
    and exists (
      select 1 from pg_attribute a
      where a.attrelid = ix.indrelid and a.attnum = any(ix.indkey) and a.attname = 'family_id'
    )

  union all
  -- Funções que citam família no código ou nos parâmetros, as de fatura (código fora do repositório)
  -- e as de investimento (para ver quais existem no banco).
  select 'funcao',
         p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         pg_get_functiondef(p.oid)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and (
      p.prosrc ilike '%family%'
      or pg_get_function_arguments(p.oid) ilike '%family%'
      or p.proname in ('pay_card_invoice', 'undo_card_invoice_payment')
      or p.proname like 'invest_%'
    )

  union all
  -- Gatilhos que chamam funções que citam família.
  select 'gatilho',
         tg.tgrelid::regclass::text || '.' || tg.tgname,
         pg_get_triggerdef(tg.oid)
  from pg_trigger tg
  join pg_proc p on p.oid = tg.tgfoid
  join pg_namespace n on n.oid = p.pronamespace
  where not tg.tgisinternal
    and n.nspname = 'public'
    and p.prosrc ilike '%family%'

  union all
  -- Restrições CHECK que citam família.
  select 'restricao',
         con.conrelid::regclass::text || '.' || con.conname,
         pg_get_constraintdef(con.oid)
  from pg_constraint con
  join pg_namespace n on n.oid = con.connamespace
  where con.contype = 'c'
    and n.nspname = 'public'
    and pg_get_constraintdef(con.oid) ilike '%family%'

  union all
  -- Valor padrão de family_id, se houver.
  select 'restricao',
         c.table_name::text || '.family_id (padrao)',
         c.column_default::text
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.column_name = 'family_id'
    and c.column_default is not null

  union all
  -- Políticas de RLS que citam família.
  select 'politica',
         pol.schemaname || '.' || pol.tablename || '.' || pol.policyname,
         pol.cmd || ' | using: ' || coalesce(pol.qual, '-') || ' | check: ' || coalesce(pol.with_check, '-')
  from pg_policies pol
  where pol.qual ilike '%family%' or pol.with_check ilike '%family%'

  union all
  -- Orçamentos duplicados por usuário (mesma categoria, mês e ano), com as linhas.
  select 'orcamento_duplicado',
         coalesce(b.user_id::text, 'sem-usuario') || ' / ' || coalesce(b.category_id::text, 'sem-categoria')
           || ' / ' || b.month || '/' || b.year,
         string_agg(
           'id=' || b.id || ' family=' || coalesce(b.family_id::text, '-') || ' valor=' || b.amount,
           ' | ' order by b.id
         )
  from public.budgets b
  group by b.user_id, b.category_id, b.month, b.year
  having count(*) > 1

  union all
  -- Linhas de cada tabela de public (para comparar antes e depois da migration).
  select 'contagem',
         t.table_name::text,
         (xpath('/row/c/text()',
                query_to_xml(format('select count(*) as c from public.%I', t.table_name), false, true, '')))[1]::text
  from information_schema.tables t
  where t.table_schema = 'public' and t.table_type = 'BASE TABLE'

  union all
  select 'contagem', 'especial:usuarios', (select count(*) from auth.users)::text
  union all
  select 'contagem', 'especial:familias', (select count(*) from public.families)::text
  union all
  select 'contagem', 'especial:membros', (select count(*) from public.family_members)::text
  union all
  select 'contagem', 'especial:transacoes_vinculadas',
         (select count(*) from public.transactions where linked_user_id is not null)::text
  union all
  select 'contagem', 'especial:dividas_de_membro',
         (select count(*) from public.debts where counterpart_type = 'family_member')::text
) d
order by secao, nome;
