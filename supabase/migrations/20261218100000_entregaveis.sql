-- Entregáveis: camada opcional entre o projeto e as tarefas (nome, prazo opcional e ordem; sem situação).
-- A tarefa de projeto pode estar num entregável do MESMO projeto: a chave composta
-- (deliverable_id, project_id) garante isso; apagar o entregável deixa a tarefa sem entregável.
-- Desenho: docs/superpowers/specs/2026-12-18-flow-entregaveis-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.deliverables'); tem que dar nulo (a tabela ainda não existe).
-- E: select current_setting('server_version_num')::int >= 150000; tem que dar verdadeiro
-- (o "on delete set null (coluna)" exige Postgres 15 ou mais).
-- E: select to_regclass('public.projects'), to_regclass('public.tasks'); NÃO podem dar nulo
-- (vêm da migration 20261217150000_tarefas_projetos.sql).
begin;

create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  due_date date,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, project_id)
);

alter table public.tasks add column deliverable_id uuid;

alter table public.tasks
  add constraint tasks_deliverable_fkey
  foreign key (deliverable_id, project_id) references public.deliverables (id, project_id)
  on delete set null (deliverable_id);

alter table public.tasks
  add constraint tasks_deliverable_project_check
  check (deliverable_id is null or project_id is not null);

create index idx_deliverables_project on public.deliverables (project_id);
create index idx_tasks_deliverable on public.tasks (deliverable_id) where deliverable_id is not null;

create trigger trg_deliverables_updated_at before update on public.deliverables
  for each row execute function public.set_updated_at_timestamp();

alter table public.deliverables enable row level security;
create policy deliverables_select_own
  on public.deliverables for select to authenticated
  using (user_id = auth.uid());
create policy deliverables_insert_own
  on public.deliverables for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );
create policy deliverables_update_own
  on public.deliverables for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );
create policy deliverables_delete_own
  on public.deliverables for delete to authenticated
  using (user_id = auth.uid());

notify pgrst, 'reload schema';
commit;
