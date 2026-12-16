-- Metas: a tabela goals do banco é anterior à migration 20260429022000 (o "create table if not exists"
-- não a recriou) e ficou com outros nomes de coluna: icon (o app grava emoji), deadline (o app grava
-- target_date) e sem updated_at (que o gatilho trg_goals_updated_at preenche). Por isso criar meta
-- falhava com PGRST204 ("Could not find the 'emoji' column"), e nenhuma meta foi criada até hoje:
-- goals e goal_contributions estavam vazias em 15/12/2026.
--
-- Esta migration alinha a tabela ao que o app grava e à migration 20260429022000. Cada passo confere
-- o estado antes, então rodar de novo não muda nada. Se sobrar coluna obrigatória que o app não
-- manda, ela para e desfaz tudo.
begin;

do $$
declare
  r record;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'icon')
     and not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'emoji') then
    alter table public.goals rename column icon to emoji;
  end if;
  if not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'emoji') then
    alter table public.goals add column emoji text;
  end if;

  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'deadline')
     and not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'target_date') then
    alter table public.goals rename column deadline to target_date;
  end if;
  if not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'target_date') then
    alter table public.goals add column target_date date;
  end if;

  if not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'goals' and column_name = 'updated_at') then
    alter table public.goals add column updated_at timestamptz not null default now();
  end if;

  -- Qualquer regra antiga sobre status sai; a nova aceita os valores do app.
  for r in
    select conname from pg_constraint
    where conrelid = 'public.goals'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.goals drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.goals alter column emoji type text using emoji::text;
update public.goals set emoji = '🎯' where emoji is null;
alter table public.goals alter column emoji set default '🎯';
alter table public.goals alter column emoji set not null;

alter table public.goals alter column target_date type date using target_date::date;

update public.goals set status = 'active' where status is null;
alter table public.goals alter column status set default 'active';
alter table public.goals alter column status set not null;
alter table public.goals add constraint goals_status_check check (status::text in ('active', 'paused', 'completed'));

-- updated_at: o mesmo gatilho da migration 20260429022000.
create or replace function public.set_updated_at_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_goals_updated_at on public.goals;
create trigger trg_goals_updated_at
before update on public.goals
for each row execute function public.set_updated_at_timestamp();

-- Saldo da meta = soma dos aportes (o mesmo da migration 20260721123000).
create or replace function public.goals_recompute_current()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  gid uuid := coalesce(new.goal_id, old.goal_id);
  total numeric;
begin
  select coalesce(sum(c.amount), 0) into total
  from public.goal_contributions c
  where c.goal_id = gid;

  update public.goals g
  set current_amount = total,
      status = case
        when g.status = 'paused' then 'paused'
        when total >= g.target_amount then 'completed'
        else 'active'
      end
  where g.id = gid;

  return coalesce(new, old);
end;
$function$;

drop trigger if exists goal_contributions_recompute on public.goal_contributions;
create trigger goal_contributions_recompute
after insert or update or delete on public.goal_contributions
for each row execute function public.goals_recompute_current();

-- Trava: nenhuma coluna obrigatória sem padrão pode ficar de fora do que o app grava.
do $$
declare
  faltando text;
begin
  select string_agg(column_name, ', ') into faltando
  from information_schema.columns
  where table_schema = 'public' and table_name = 'goals' and is_nullable = 'NO' and column_default is null
    and is_identity = 'NO'
    and column_name not in ('name', 'emoji', 'target_amount', 'target_date', 'description', 'user_id', 'color',
                            'status', 'current_amount');
  if faltando is not null then
    raise exception 'goals tem coluna obrigatoria que o app nao manda: %', faltando;
  end if;

  select string_agg(column_name, ', ') into faltando
  from information_schema.columns
  where table_schema = 'public' and table_name = 'goal_contributions' and is_nullable = 'NO' and column_default is null
    and is_identity = 'NO'
    and column_name not in ('goal_id', 'user_id', 'amount', 'date', 'notes');
  if faltando is not null then
    raise exception 'goal_contributions tem coluna obrigatoria que o app nao manda: %', faltando;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
