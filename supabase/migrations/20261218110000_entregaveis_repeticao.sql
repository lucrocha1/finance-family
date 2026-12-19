-- A tarefa que se repete leva o entregável para a próxima (antes a próxima nascia em "Sem entregável"),
-- e deliverables.user_id ganha índice (como idx_projects_user).
-- A função é a de 20261217150000_tarefas_projetos.sql, igual, só com deliverable_id a mais no insert;
-- o gatilho tasks_repeat_on_status continua apontando para ela (create or replace não o recria).
-- A chave composta (deliverable_id, project_id) fica satisfeita porque project_id também é copiado.
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.deliverables'); NÃO pode dar nulo (vem da migration 20261218100000_entregaveis.sql).
-- E: select to_regclass('public.idx_deliverables_user'); tem que dar nulo (o índice ainda não existe).
begin;

create or replace function public.tasks_repeat_on_status() returns trigger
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
                              project_id, deliverable_id, repeat_every, repeat_unit, repeated_from_id)
    values (new.user_id, new.title, new.description, new.priority, next_do, next_due, new.area_id,
            new.project_id, new.deliverable_id, new.repeat_every, new.repeat_unit, new.id)
    returning id into next_id;

    insert into public.task_checklist_items (user_id, task_id, content, done, position)
    select user_id, next_id, content, false, position
      from public.task_checklist_items where task_id = new.id;
  elsif old.status = 'feito' and new.status <> 'feito' then
    delete from public.tasks where repeated_from_id = new.id and status = 'a_fazer';
  end if;
  return null;
end $$;

create index idx_deliverables_user on public.deliverables (user_id);

notify pgrst, 'reload schema';
commit;
