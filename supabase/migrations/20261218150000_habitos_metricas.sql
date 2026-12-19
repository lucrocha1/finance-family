-- Hábitos e Métricas: os hábitos, a marcação de cada hábito em cada dia e os registros de Métricas
-- (cronômetros de trabalho, estudo e meditação, e valores lançados à mão).
-- A meditação marca o hábito ligado a ela por gatilho, e ligar um cronômetro é uma função só
-- (start_metric_timer), no fuso de São Paulo. Tudo roda com os direitos de quem chama (RLS vale).
-- Desenho: docs/superpowers/specs/2026-12-18-flow-habitos-metricas-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.habits'), to_regclass('public.habit_days'), to_regclass('public.metric_entries'); os três têm que dar nulo (as tabelas ainda não existem).
-- E: select to_regprocedure('public.set_updated_at_timestamp()'); NÃO pode dar nulo (os gatilhos de updated_at usam essa função).
begin;

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  weekdays smallint[] not null default '{1,2,3,4,5,6,7}'
    check (cardinality(weekdays) >= 1 and weekdays <@ '{1,2,3,4,5,6,7}'),
  part_of_day text not null default 'manha'
    check (part_of_day in ('manha','tarde','noite')),
  position int not null default 0,
  metric text check (metric is null or metric = 'meditacao'),
  link_path text check (link_path is null or (left(link_path, 1) = '/' and char_length(link_path) <= 200)),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.habit_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  day date not null,
  status text not null check (status in ('fazendo','feito')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_days_habit_day_key unique (habit_id, day)
);

create table public.metric_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  metric text not null check (metric in ('trabalho','estudo','meditacao')),
  day date not null,
  started_at timestamptz,
  ended_at timestamptz,
  planned_minutes int,
  value numeric check (value is null or value > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint metric_entries_planned_minutes_check check (planned_minutes is null or (planned_minutes between 1 and 180 and metric = 'meditacao')),
  constraint metric_entries_start_or_value check (started_at is not null or value is not null),
  constraint metric_entries_end_after_start check (ended_at is null or (started_at is not null and ended_at > started_at))
);

create index idx_habits_user on public.habits (user_id);
create unique index idx_habits_user_metric on public.habits (user_id, metric)
  where metric is not null and archived_at is null;
create index idx_habit_days_user_day on public.habit_days (user_id, day);
create index idx_metric_entries_user_day on public.metric_entries (user_id, day);
create unique index idx_metric_entries_running on public.metric_entries (user_id)
  where started_at is not null and ended_at is null;

create trigger trg_habits_updated_at before update on public.habits
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_habit_days_updated_at before update on public.habit_days
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_metric_entries_updated_at before update on public.metric_entries
  for each row execute function public.set_updated_at_timestamp();

alter table public.habits enable row level security;
create policy habits_select_own
  on public.habits for select to authenticated
  using (user_id = auth.uid());
create policy habits_insert_own
  on public.habits for insert to authenticated
  with check (user_id = auth.uid());
create policy habits_update_own
  on public.habits for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy habits_delete_own
  on public.habits for delete to authenticated
  using (user_id = auth.uid());

alter table public.habit_days enable row level security;
create policy habit_days_select_own
  on public.habit_days for select to authenticated
  using (user_id = auth.uid());
create policy habit_days_insert_own
  on public.habit_days for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = auth.uid())
  );
create policy habit_days_update_own
  on public.habit_days for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = auth.uid())
  );
create policy habit_days_delete_own
  on public.habit_days for delete to authenticated
  using (user_id = auth.uid());

alter table public.metric_entries enable row level security;
create policy metric_entries_select_own
  on public.metric_entries for select to authenticated
  using (user_id = auth.uid());
create policy metric_entries_insert_own
  on public.metric_entries for insert to authenticated
  with check (user_id = auth.uid());
create policy metric_entries_update_own
  on public.metric_entries for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy metric_entries_delete_own
  on public.metric_entries for delete to authenticated
  using (user_id = auth.uid());

-- O dia de uma sessão é o dia em que começou, no fuso de São Paulo. Roda antes da checagem de nulo,
-- então quem insere uma sessão não precisa mandar o day. Lançamentos só com value mandam o day.
create function public.metric_entries_set_day() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.started_at is not null then
    new.day := (new.started_at at time zone 'America/Sao_Paulo')::date;
  end if;
  return new;
end $$;
create trigger metric_entries_set_day before insert or update of started_at on public.metric_entries
  for each row execute function public.metric_entries_set_day();

-- A meditação marca o hábito ligado a ela (o não arquivado do dono do registro, se houver):
-- rodando = fazendo (sem desfazer um feito); terminou ou lançado à mão = feito; apagar a sessão que
-- estava rodando tira o fazendo do dia. Usa o user_id do registro (vale também fora do app).
create function public.metric_entries_mark_meditation() returns trigger
language plpgsql set search_path = public as $$
declare
  r public.metric_entries;
  h uuid;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  if r.metric <> 'meditacao' then
    return null;
  end if;

  select id into h from public.habits
   where user_id = r.user_id and metric = 'meditacao' and archived_at is null;
  if h is null then
    return null;
  end if;

  -- Início de uma sessão rodando movido para outro dia: tira o fazendo que ficou no dia antigo.
  if tg_op = 'UPDATE' and old.started_at is not null and old.ended_at is null and old.day <> new.day then
    delete from public.habit_days where habit_id = h and day = old.day and status = 'fazendo';
  end if;

  if tg_op = 'DELETE' then
    if r.started_at is not null and r.ended_at is null then
      delete from public.habit_days where habit_id = h and day = r.day and status = 'fazendo';
    end if;
  elsif r.ended_at is not null or r.value is not null then
    insert into public.habit_days (user_id, habit_id, day, status)
    values (r.user_id, h, r.day, 'feito')
    on conflict (habit_id, day) do update set status = 'feito' where habit_days.status <> 'feito';
  elsif r.started_at is not null then
    insert into public.habit_days (user_id, habit_id, day, status)
    values (r.user_id, h, r.day, 'fazendo')
    on conflict (habit_id, day) do nothing;
  end if;
  return null;
end $$;
create trigger metric_entries_mark_meditation after insert or update or delete on public.metric_entries
  for each row execute function public.metric_entries_mark_meditation();

-- Liga um cronômetro: fecha o que está rodando e abre o novo, numa transação só. Uma meditação com
-- tempo que já passou da hora fecha em início + tempo; as outras, agora. Devolve o registro novo.
create function public.start_metric_timer(p_metric text, p_planned_minutes integer default null)
returns public.metric_entries
language plpgsql set search_path = public as $$
declare
  new_row public.metric_entries;
begin
  update public.metric_entries
     set ended_at = case
       when metric = 'meditacao' and planned_minutes is not null
            and started_at + make_interval(mins => planned_minutes) <= now()
         then started_at + make_interval(mins => planned_minutes)
       else greatest(now(), started_at + interval '1 second')
     end
   where user_id = auth.uid() and started_at is not null and ended_at is null;

  insert into public.metric_entries (metric, started_at, planned_minutes)
  values (p_metric, now(), p_planned_minutes)
  returning * into new_row;
  return new_row;
end $$;
grant execute on function public.start_metric_timer(text, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
