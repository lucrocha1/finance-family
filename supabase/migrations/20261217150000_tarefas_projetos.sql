-- Tarefas & Projetos: áreas (agrupam projetos e tarefas), projetos, tarefas e o checklist das tarefas.
-- A tarefa que se repete gera a próxima no banco (gatilho), no fuso de São Paulo; concluir um projeto
-- cancela as tarefas abertas dele (função conclude_project).
-- Desenho: docs/superpowers/specs/2026-12-17-flow-tarefas-projetos-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.areas'), to_regclass('public.projects'), to_regclass('public.tasks'), to_regclass('public.task_checklist_items'); os quatro têm que dar nulo (as tabelas ainda não existem).
-- E: select to_regprocedure('public.set_updated_at_timestamp()'); NÃO pode dar nulo (os gatilhos de updated_at usam essa função).
begin;

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  area_id uuid references public.areas (id) on delete set null,
  status text not null default 'em_andamento'
    check (status in ('planejado','em_andamento','pausado','concluido')),
  due_date date,
  completed_at timestamptz,
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  status text not null default 'a_fazer'
    check (status in ('a_fazer','fazendo','feito','cancelado')),
  priority text not null default 'media'
    check (priority in ('baixa','media','alta')),
  do_date date,
  due_date date,
  area_id uuid references public.areas (id) on delete set null,
  project_id uuid references public.projects (id) on delete cascade,
  repeat_every int check (repeat_every between 1 and 365),
  repeat_unit text check (repeat_unit in ('dia','semana','mes','ano')),
  repeated_from_id uuid references public.tasks (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_repeat_check check ((repeat_every is null) = (repeat_unit is null))
);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 300),
  done boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_areas_user_name on public.areas (user_id, lower(name));
create index idx_projects_user on public.projects (user_id);
create index idx_tasks_user_status on public.tasks (user_id, status);
create index idx_tasks_project on public.tasks (project_id) where project_id is not null;
create unique index idx_tasks_repeated_from on public.tasks (repeated_from_id) where repeated_from_id is not null;
create index idx_task_checklist_items_task on public.task_checklist_items (task_id);
create index idx_tasks_area on public.tasks (area_id) where area_id is not null;
create index idx_projects_area on public.projects (area_id) where area_id is not null;
create index idx_task_checklist_items_user on public.task_checklist_items (user_id);

create trigger trg_areas_updated_at before update on public.areas
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_task_checklist_items_updated_at before update on public.task_checklist_items
  for each row execute function public.set_updated_at_timestamp();

alter table public.areas enable row level security;
create policy areas_select_own
  on public.areas for select to authenticated
  using (user_id = auth.uid());
create policy areas_insert_own
  on public.areas for insert to authenticated
  with check (user_id = auth.uid());
create policy areas_update_own
  on public.areas for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy areas_delete_own
  on public.areas for delete to authenticated
  using (user_id = auth.uid());

alter table public.projects enable row level security;
create policy projects_select_own
  on public.projects for select to authenticated
  using (user_id = auth.uid());
create policy projects_insert_own
  on public.projects for insert to authenticated
  with check (user_id = auth.uid());
create policy projects_update_own
  on public.projects for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy projects_delete_own
  on public.projects for delete to authenticated
  using (user_id = auth.uid());

alter table public.tasks enable row level security;
create policy tasks_select_own
  on public.tasks for select to authenticated
  using (user_id = auth.uid());
create policy tasks_insert_own
  on public.tasks for insert to authenticated
  with check (user_id = auth.uid());
create policy tasks_update_own
  on public.tasks for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy tasks_delete_own
  on public.tasks for delete to authenticated
  using (user_id = auth.uid());

alter table public.task_checklist_items enable row level security;
create policy task_checklist_items_select_own
  on public.task_checklist_items for select to authenticated
  using (user_id = auth.uid());
create policy task_checklist_items_insert_own
  on public.task_checklist_items for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid())
  );
create policy task_checklist_items_update_own
  on public.task_checklist_items for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid())
  );
create policy task_checklist_items_delete_own
  on public.task_checklist_items for delete to authenticated
  using (user_id = auth.uid());

create function public.tasks_set_completed_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status in ('feito', 'cancelado') then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_set_completed_at before insert or update on public.tasks
  for each row execute function public.tasks_set_completed_at();

create function public.projects_set_completed_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'concluido' then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger projects_set_completed_at before insert or update on public.projects
  for each row execute function public.projects_set_completed_at();

-- A tarefa que se repete: ao ir para feito nasce a próxima (contando do dia em que foi feita);
-- ao sair de feito, a próxima ainda não começada some. Roda com os direitos de quem chama (RLS vale).
create function public.tasks_repeat_on_status() returns trigger
language plpgsql set search_path = public as $$
declare
  base date;
  step interval;
  next_do date;
  next_due date;
  next_id uuid;
begin
  if new.status = 'feito' and old.status <> 'feito' then
    if new.repeat_every is null then
      return null;
    end if;
    if exists (select 1 from public.tasks where repeated_from_id = new.id) then
      return null;
    end if;
    base := (coalesce(new.completed_at, now()) at time zone 'America/Sao_Paulo')::date;
    step := case new.repeat_unit
      when 'dia' then make_interval(days => new.repeat_every)
      when 'semana' then make_interval(weeks => new.repeat_every)
      when 'mes' then make_interval(months => new.repeat_every)
      else make_interval(years => new.repeat_every)
    end;
    if new.do_date is not null then
      next_do := (base + step)::date;
      if new.due_date is not null then
        next_due := next_do + (new.due_date - new.do_date);
      end if;
    elsif new.due_date is not null then
      next_due := (base + step)::date;
    else
      next_do := (base + step)::date;
    end if;

    insert into public.tasks (user_id, title, description, priority, do_date, due_date, area_id,
                              project_id, repeat_every, repeat_unit, repeated_from_id)
    values (new.user_id, new.title, new.description, new.priority, next_do, next_due, new.area_id,
            new.project_id, new.repeat_every, new.repeat_unit, new.id)
    returning id into next_id;

    insert into public.task_checklist_items (user_id, task_id, content, done, position)
    select user_id, next_id, content, false, position
      from public.task_checklist_items where task_id = new.id;
  elsif old.status = 'feito' and new.status <> 'feito' then
    delete from public.tasks where repeated_from_id = new.id and status = 'a_fazer';
  end if;
  return null;
end $$;
create trigger tasks_repeat_on_status after update of status on public.tasks
  for each row execute function public.tasks_repeat_on_status();

-- Concluir um projeto cancela as tarefas abertas dele (cancelar não gera a próxima).
create function public.conclude_project(p_project_id uuid) returns integer
language plpgsql set search_path = public as $$
declare
  cancelled integer;
begin
  update public.tasks set status = 'cancelado'
   where project_id = p_project_id and status in ('a_fazer', 'fazendo');
  get diagnostics cancelled = row_count;
  update public.projects set status = 'concluido' where id = p_project_id;
  if not found then
    raise exception 'projeto não encontrado';
  end if;
  return cancelled;
end $$;
grant execute on function public.conclude_project(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
