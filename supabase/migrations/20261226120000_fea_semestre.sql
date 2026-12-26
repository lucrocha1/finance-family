-- FEA USP (entrega 1): o semestre, as matérias, as faltas (uma linha por aula perdida) e o que vale nota.
-- Em Tarefas, o semestre é um projeto, a matéria é um entregável e a prova ou o trabalho é uma tarefa; aqui
-- fica só o que Tarefas não sabe (peso, nota, horário, faltas). As páginas do Conhecimento ganham a matéria e
-- o dia da aula, e apagar matéria ou semestre nunca apaga uma página.
-- Tudo roda com os direitos de quem chama (RLS vale). O app publicado hoje continua funcionando depois dela.
-- Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md (seção "O banco (entrega 1)").
--
-- Aplicar ANTES de publicar o app novo. Uma vez só: rodar de novo dá erro ("already exists") e não muda nada.
-- Diagnóstico: select to_regclass('public.college_terms'), to_regclass('public.college_courses'), to_regclass('public.college_absences'), to_regclass('public.college_assessments'); os quatro têm que dar nulo (as tabelas ainda não existem).
-- E: select to_regclass('public.projects'), to_regclass('public.deliverables'), to_regclass('public.notes'); NÃO podem dar nulo (vêm de Tarefas, de Entregáveis e do Conhecimento).
-- E: select to_regprocedure('public.set_updated_at_timestamp()'); NÃO pode dar nulo (os gatilhos de updated_at usam essa função).
begin;

-- ---------- Validadores das listas em jsonb ----------
-- Conferem o formato antes de converter: valor torto dá falso (e o erro da checagem), nunca erro de conversão.

-- O horário: até 10 blocos { "weekday": 1 a 7, "start": "HH:MM", "end": "HH:MM" }. Nenhum passa de 2 horas,
-- porque a conta do limite de faltas supõe aulas de até 2 horas.
create function public.college_slots_valid(p_slots jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  b jsonb;
  v_minutos numeric;
begin
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' then
    return false;
  end if;
  if jsonb_array_length(p_slots) > 10 then
    return false;
  end if;
  for b in select x from jsonb_array_elements(p_slots) as x loop
    if (jsonb_typeof(b -> 'weekday') = 'number' and b ->> 'weekday' ~ '^[1-7]$'
        and b ->> 'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and b ->> 'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') is not true then
      return false;
    end if;
    v_minutos := extract(epoch from (b ->> 'end')::time - (b ->> 'start')::time) / 60;
    if v_minutos not between 1 and 120 then
      return false;
    end if;
  end loop;
  return true;
end $$;

-- Os dias sem aula: { "from": "AAAA-MM-DD", "to": "AAAA-MM-DD", "reason": "Semana Santa" }, com dias que existem.
create function public.college_days_off_valid(p_days_off jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  d jsonb;
  v_dia text;
begin
  if p_days_off is null or jsonb_typeof(p_days_off) <> 'array' then
    return false;
  end if;
  for d in select x from jsonb_array_elements(p_days_off) as x loop
    if jsonb_typeof(d -> 'reason') is distinct from 'string' then
      return false;
    end if;
    foreach v_dia in array array[d ->> 'from', d ->> 'to'] loop
      if (v_dia ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$') is not true then
        return false;
      end if;
      -- O dia não passa do último do mês (30/02 não existe).
      if right(v_dia, 2)::int
         > extract(day from make_date(left(v_dia, 4)::int, substr(v_dia, 6, 2)::int, 1) + interval '1 month - 1 day') then
        return false;
      end if;
    end loop;
    if (d ->> 'to')::date < (d ->> 'from')::date then
      return false;
    end if;
  end loop;
  return true;
end $$;

-- Os links: { "label", "url" }, como em projects, mas só http e https (a tela abre o endereço).
create function public.college_links_valid(p_links jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  l jsonb;
begin
  if p_links is null or jsonb_typeof(p_links) <> 'array' then
    return false;
  end if;
  for l in select x from jsonb_array_elements(p_links) as x loop
    if (jsonb_typeof(l -> 'label') = 'string' and l ->> 'url' ~* '^https?://') is not true then
      return false;
    end if;
  end loop;
  return true;
end $$;

-- ---------- Tabelas ----------

create table public.college_terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number int not null check (number between 1 and 20),
  name text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  starts_on date not null,
  ends_on date not null,
  days_off jsonb not null default '[]'::jsonb check (public.college_days_off_valid(days_off)),
  project_id uuid references public.projects (id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint college_terms_user_number_key unique (user_id, number),
  constraint college_terms_id_user_key unique (id, user_id),
  constraint college_terms_period_check check (ends_on > starts_on)
);

-- A chave composta com user_id segura a posse: a matéria só entra num semestre do mesmo usuário (a chave
-- simples enxerga as linhas dos outros). O mesmo vale para faltas e avaliações com a matéria.
create table public.college_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  term_id uuid not null,
  code text check (char_length(code) between 1 and 12),
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  short_name text not null check (char_length(short_name) between 1 and 40 and short_name = btrim(short_name)),
  kind text not null check (kind in ('obrigatoria','eletiva','livre','extra')),
  class_credits int not null default 0 check (class_credits between 0 and 20),
  work_credits int not null default 0 check (work_credits between 0 and 20),
  class_code text check (char_length(class_code) between 1 and 10),
  slots jsonb not null default '[]'::jsonb check (public.college_slots_valid(slots)),
  professor text check (char_length(professor) between 1 and 80),
  room text check (char_length(room) between 1 and 80),
  links jsonb not null default '[]'::jsonb check (public.college_links_valid(links)),
  absence_limit int check (absence_limit >= 0),
  deliverable_id uuid references public.deliverables (id) on delete set null,
  result text not null default 'cursando' check (result in ('cursando','aprovada','reprovada','trancada')),
  final_grade numeric(3,1) check (final_grade between 0 and 10),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint college_courses_id_user_key unique (id, user_id),
  constraint college_courses_term_fkey foreign key (term_id, user_id)
    references public.college_terms (id, user_id) on delete cascade
);

-- Uma linha por aula perdida. A chave única faz tocar duas vezes contar uma falta só.
create table public.college_absences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  day date not null,
  starts_at time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint college_absences_course_day_start_key unique (course_id, day, starts_at),
  constraint college_absences_course_fkey foreign key (course_id, user_id)
    references public.college_courses (id, user_id) on delete cascade
);

-- O que vale nota. Quem manda na data é a tarefa: due_date é uma cópia, para a data não se perder se a
-- tarefa for apagada em Tarefas.
create table public.college_assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name)),
  kind text not null check (kind in ('prova','trabalho')),
  weight numeric(5,2) not null check (weight > 0 and weight <= 100),
  grade numeric(3,1) check (grade between 0 and 10),
  task_id uuid references public.tasks (id) on delete set null,
  due_date date,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint college_assessments_course_fkey foreign key (course_id, user_id)
    references public.college_courses (id, user_id) on delete cascade
);

-- A matéria e o dia da aula, nas páginas. Apagar a matéria só solta a página. Frase não tem matéria.
alter table public.notes
  add column college_course_id uuid references public.college_courses (id) on delete set null,
  add column class_day date,
  add constraint notes_college_fields check (kind <> 'frase' or num_nonnulls(college_course_id, class_day) = 0);

-- As chaves únicas acima já servem de índice para user_id em college_terms e para course_id em college_absences.
create index idx_college_terms_project on public.college_terms (project_id) where project_id is not null;
create index idx_college_courses_user on public.college_courses (user_id);
create index idx_college_courses_term on public.college_courses (term_id);
create index idx_college_courses_deliverable on public.college_courses (deliverable_id) where deliverable_id is not null;
create index idx_college_absences_user on public.college_absences (user_id);
create index idx_college_assessments_user on public.college_assessments (user_id);
create index idx_college_assessments_course on public.college_assessments (course_id);
create unique index idx_college_assessments_task on public.college_assessments (task_id) where task_id is not null;
create index idx_notes_college_course on public.notes (college_course_id) where college_course_id is not null;

create trigger trg_college_terms_updated_at before update on public.college_terms
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_college_courses_updated_at before update on public.college_courses
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_college_absences_updated_at before update on public.college_absences
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_college_assessments_updated_at before update on public.college_assessments
  for each row execute function public.set_updated_at_timestamp();

-- ---------- Permissões e RLS ----------
-- Permissão dita aqui, sem contar com a automática do Supabase (que ele está tirando das tabelas novas).
revoke all on public.college_terms, public.college_courses, public.college_absences, public.college_assessments
  from anon, authenticated;
grant select, insert, update, delete
  on public.college_terms, public.college_courses, public.college_absences, public.college_assessments
  to authenticated;

-- O projeto, o entregável e a tarefa são conferidos aqui; o semestre e a matéria, pela chave composta.
alter table public.college_terms enable row level security;
create policy college_terms_select_own
  on public.college_terms for select to authenticated
  using (user_id = auth.uid());
create policy college_terms_insert_own
  on public.college_terms for insert to authenticated
  with check (
    user_id = auth.uid()
    and (project_id is null
      or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
create policy college_terms_update_own
  on public.college_terms for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (project_id is null
      or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
create policy college_terms_delete_own
  on public.college_terms for delete to authenticated
  using (user_id = auth.uid());

alter table public.college_courses enable row level security;
create policy college_courses_select_own
  on public.college_courses for select to authenticated
  using (user_id = auth.uid());
create policy college_courses_insert_own
  on public.college_courses for insert to authenticated
  with check (
    user_id = auth.uid()
    and (deliverable_id is null
      or exists (select 1 from public.deliverables d where d.id = deliverable_id and d.user_id = auth.uid()))
  );
create policy college_courses_update_own
  on public.college_courses for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (deliverable_id is null
      or exists (select 1 from public.deliverables d where d.id = deliverable_id and d.user_id = auth.uid()))
  );
create policy college_courses_delete_own
  on public.college_courses for delete to authenticated
  using (user_id = auth.uid());

alter table public.college_absences enable row level security;
create policy college_absences_select_own
  on public.college_absences for select to authenticated
  using (user_id = auth.uid());
create policy college_absences_insert_own
  on public.college_absences for insert to authenticated
  with check (user_id = auth.uid());
create policy college_absences_update_own
  on public.college_absences for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy college_absences_delete_own
  on public.college_absences for delete to authenticated
  using (user_id = auth.uid());

alter table public.college_assessments enable row level security;
create policy college_assessments_select_own
  on public.college_assessments for select to authenticated
  using (user_id = auth.uid());
create policy college_assessments_insert_own
  on public.college_assessments for insert to authenticated
  with check (
    user_id = auth.uid()
    and (task_id is null
      or exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()))
  );
create policy college_assessments_update_own
  on public.college_assessments for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (task_id is null
      or exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()))
  );
create policy college_assessments_delete_own
  on public.college_assessments for delete to authenticated
  using (user_id = auth.uid());

-- A chave estrangeira enxerga as matérias dos outros usuários, então a posse é conferida aqui (como em
-- notes_check_source).
create function public.notes_check_college_course() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.college_course_id is not null and not exists (
    select 1 from public.college_courses c where c.id = new.college_course_id and c.user_id = new.user_id
  ) then
    raise exception 'A matéria tem que ser uma das suas.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger notes_check_college_course before insert or update of college_course_id on public.notes
  for each row execute function public.notes_check_college_course();

-- ---------- Ligação com Tarefas ----------
-- As duas peças abaixo só criam o que falta (chamar à toa não faz nada) e usam o user_id da linha.

-- O entregável de uma matéria não trancada, no fim do projeto do semestre dela.
create function public._college_add_deliverable(p_course_id uuid) returns void
language plpgsql set search_path = public as $$
declare
  v_id uuid;
begin
  insert into public.deliverables (user_id, project_id, name, position)
  select c.user_id, t.project_id, c.short_name,
         (select coalesce(max(d.position) + 1, 0) from public.deliverables d where d.project_id = t.project_id)
    from public.college_courses c
    join public.college_terms t on t.id = c.term_id
   where c.id = p_course_id and c.deliverable_id is null and c.result <> 'trancada' and t.project_id is not null
  returning id into v_id;
  if v_id is not null then
    update public.college_courses set deliverable_id = v_id where id = p_course_id;
  end if;
end $$;

-- A tarefa de uma avaliação com data, no entregável da matéria. Matéria trancada ou sem entregável não ganha
-- tarefa. Com nota, já nasce feita, para não aparecer como pendente.
create function public._college_add_task(p_assessment_id uuid) returns void
language plpgsql set search_path = public as $$
declare
  v_id uuid;
begin
  insert into public.tasks (user_id, title, status, due_date, project_id, deliverable_id)
  select a.user_id, a.name, case when a.grade is null then 'a_fazer' else 'feito' end, a.due_date, d.project_id, d.id
    from public.college_assessments a
    join public.college_courses c on c.id = a.course_id
    join public.deliverables d on d.id = c.deliverable_id
   where a.id = p_assessment_id and a.task_id is null and a.due_date is not null and c.result <> 'trancada'
  returning id into v_id;
  if v_id is not null then
    update public.college_assessments set task_id = v_id where id = p_assessment_id;
  end if;
end $$;

-- Cria o que faltar em Tarefas: o projeto (na área "Faculdade"), um entregável por matéria não trancada e as
-- tarefas das avaliações sem nota, com data. As tarefas de avaliação que ficaram no projeto sem entregável
-- voltam para o da matéria; as que ele moveu para outro lugar ficam lá. Devolve o id do projeto.
create function public.college_link_term(p_term_id uuid) returns uuid
language plpgsql set search_path = public as $$
declare
  v_term public.college_terms;
  v_area uuid;
  v_id uuid;
begin
  -- Trancado do começo ao fim: dois aparelhos ao mesmo tempo não criam dois projetos.
  select * into v_term from public.college_terms where id = p_term_id for update;
  if not found then
    raise exception 'Semestre não encontrado.' using errcode = 'P0002';
  end if;

  if v_term.project_id is null then
    select id into v_area from public.areas where user_id = v_term.user_id and lower(name) = 'faculdade';
    if v_area is null then
      insert into public.areas (user_id, name, position)
      select v_term.user_id, 'Faculdade', coalesce(max(position) + 1, 0)
        from public.areas where user_id = v_term.user_id
      returning id into v_area;
    end if;
    insert into public.projects (user_id, name, area_id, status, due_date)
    values (v_term.user_id, 'FEA · ' || v_term.name, v_area, 'em_andamento', v_term.ends_on)
    returning id into v_term.project_id;
    update public.college_terms set project_id = v_term.project_id where id = p_term_id;
  end if;

  for v_id in
    select id from public.college_courses
     where term_id = p_term_id and deliverable_id is null and result <> 'trancada'
     order by position, created_at, id
  loop
    perform public._college_add_deliverable(v_id);
  end loop;

  update public.tasks t set deliverable_id = d.id
    from public.college_assessments a
    join public.college_courses c on c.id = a.course_id
    join public.deliverables d on d.id = c.deliverable_id
   where a.task_id = t.id and c.term_id = p_term_id and c.result <> 'trancada'
     and t.deliverable_id is null and t.project_id = d.project_id;

  for v_id in
    select a.id from public.college_assessments a
      join public.college_courses c on c.id = a.course_id
     where c.term_id = p_term_id and c.result <> 'trancada'
       and a.grade is null and a.due_date is not null and a.task_id is null
     order by a.due_date, a.position, a.id
  loop
    perform public._college_add_task(v_id);
  end loop;

  return v_term.project_id;
end $$;

-- Começa o semestre: ele, as matérias (a ordem da lista vira position) e a ligação com Tarefas, numa
-- transação só: ou nasce tudo, ou nada. Devolve o id do semestre.
create function public.college_start_term(p_term jsonb, p_courses jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  v_term_id uuid;
begin
  -- Nulo passaria calado, como um semestre sem matérias.
  if jsonb_typeof(p_courses) is distinct from 'array' then
    raise exception 'As matérias têm que vir numa lista.' using errcode = '23514';
  end if;

  insert into public.college_terms (number, name, starts_on, ends_on, days_off)
  values ((p_term ->> 'number')::int, btrim(p_term ->> 'name'), (p_term ->> 'starts_on')::date,
          (p_term ->> 'ends_on')::date, coalesce(p_term -> 'days_off', '[]'::jsonb))
  returning id into v_term_id;

  insert into public.college_courses (term_id, code, name, short_name, kind, class_credits, work_credits,
                                      class_code, slots, position)
  select v_term_id, nullif(btrim(c ->> 'code'), ''), btrim(c ->> 'name'), btrim(c ->> 'short_name'), c ->> 'kind',
         (c ->> 'class_credits')::int, (c ->> 'work_credits')::int, nullif(btrim(c ->> 'class_code'), ''),
         coalesce(c -> 'slots', '[]'::jsonb), n - 1
    from jsonb_array_elements(p_courses) with ordinality as x (c, n)
   order by n;

  perform public.college_link_term(v_term_id);
  return v_term_id;
end $$;

-- Cria (p_id nulo) ou edita o que vale nota, junto com a tarefa. Devolve a avaliação como ficou.
-- Na criação, p_task_id aproveita uma tarefa do entregável da matéria, que fica com o nome e a data daqui. Na
-- edição ele não vale, e a matéria não muda (a tarefa ficaria no entregável da antiga). A tarefa nasce quando a
-- avaliação ganha uma data, então editar só o peso não recria uma que ele apagou. O projeto e o entregável de
-- uma tarefa que já existe nunca mudam aqui.
create function public.college_save_assessment(
  p_id uuid, p_course_id uuid, p_name text, p_kind text, p_weight numeric, p_due_date date, p_task_id uuid)
returns public.college_assessments
language plpgsql set search_path = public as $$
declare
  v_course public.college_courses;
  v_antes public.college_assessments;
  v_row public.college_assessments;
begin
  -- Tranca o semestre primeiro, como college_link_term: dois aparelhos ao mesmo tempo não criam duas tarefas.
  perform 1 from public.college_terms
    where id = (select term_id from public.college_courses where id = p_course_id) for update;
  select * into v_course from public.college_courses where id = p_course_id;
  if not found then
    raise exception 'Matéria não encontrada.' using errcode = 'P0002';
  end if;

  if p_id is null then
    if p_task_id is not null and not exists (
      select 1 from public.tasks
       where id = p_task_id and user_id = v_course.user_id and deliverable_id = v_course.deliverable_id
    ) then
      raise exception 'A tarefa tem que ser do entregável desta matéria.' using errcode = '23514';
    end if;
    insert into public.college_assessments (user_id, course_id, name, kind, weight, due_date, task_id, position)
    values (v_course.user_id, p_course_id, btrim(p_name), p_kind, p_weight, p_due_date, p_task_id,
            (select coalesce(max(position) + 1, 0) from public.college_assessments where course_id = p_course_id))
    returning * into v_row;
    update public.tasks set title = v_row.name, due_date = v_row.due_date where id = p_task_id;
  else
    select * into v_antes from public.college_assessments where id = p_id;
    if not found then
      raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
    end if;
    if v_antes.course_id <> p_course_id then
      raise exception 'A matéria de uma avaliação não muda.' using errcode = '23514';
    end if;
    update public.college_assessments
       set name = btrim(p_name), kind = p_kind, weight = p_weight, due_date = p_due_date
     where id = p_id
    returning * into v_row;
    update public.tasks set due_date = v_row.due_date
     where id = v_row.task_id and due_date is distinct from v_row.due_date;
  end if;

  if v_row.task_id is null and v_row.due_date is not null and v_row.due_date is distinct from v_antes.due_date then
    -- Sem o projeto ou o entregável, liga antes; a ligação já pode criar a tarefa desta avaliação.
    if v_course.deliverable_id is null and v_course.result <> 'trancada' then
      perform public.college_link_term(v_course.term_id);
    end if;
    perform public._college_add_task(v_row.id);
  end if;

  select * into v_row from public.college_assessments where id = v_row.id;
  return v_row;
end $$;

-- Apaga a avaliação e, se pedido, a tarefa dela. Sem pedir, a tarefa fica como uma entrega comum: é assim que
-- uma prova deixa de valer nota.
create function public.college_delete_assessment(p_id uuid, p_delete_task boolean) returns void
language plpgsql set search_path = public as $$
declare
  v_task_id uuid;
begin
  delete from public.college_assessments where id = p_id returning task_id into v_task_id;
  if not found then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0002';
  end if;
  if p_delete_task then
    delete from public.tasks where id = v_task_id;
  end if;
end $$;

-- Apaga o semestre (com matérias, faltas e avaliações) e, se pedido, o projeto e as tarefas dele, juntos. As
-- páginas ficam, sem a matéria.
create function public.college_delete_term(p_term_id uuid, p_delete_project boolean) returns void
language plpgsql set search_path = public as $$
declare
  v_project_id uuid;
begin
  delete from public.college_terms where id = p_term_id returning project_id into v_project_id;
  if not found then
    raise exception 'Semestre não encontrado.' using errcode = 'P0002';
  end if;
  if p_delete_project then
    delete from public.projects where id = v_project_id;
  end if;
end $$;

-- ---------- Gatilhos ----------
-- Cada um só dispara quando a coluna dele muda, e nenhum grava uma coluna que dispare outro de volta: a FEA
-- manda nome e situação para Tarefas, e Tarefas manda o prazo para a FEA.

-- Matéria nova num semestre que já tem projeto ganha o entregável. É "after" porque a política confere o
-- entregável, e num "before" ela ainda não o enxergaria: quem insere lê a linha de novo para ver o deliverable_id.
create function public.college_courses_link_new() returns trigger
language plpgsql set search_path = public as $$
begin
  perform public._college_add_deliverable(new.id);
  return null;
end $$;
create trigger trg_college_courses_link_new after insert on public.college_courses
  for each row execute function public.college_courses_link_new();

-- O nome curto, o nome da avaliação e o último dia de aula mudam também em Tarefas, só enquanto lá estiver
-- igual ao valor antigo: o que ele trocou à mão fica.
create function public.college_courses_rename_deliverable() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.deliverables set name = new.short_name where id = new.deliverable_id and name = old.short_name;
  return null;
end $$;
create trigger trg_college_courses_rename after update of short_name on public.college_courses
  for each row when (old.short_name is distinct from new.short_name)
  execute function public.college_courses_rename_deliverable();

create function public.college_assessments_rename_task() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.tasks set title = new.name where id = new.task_id and title = old.name;
  return null;
end $$;
create trigger trg_college_assessments_rename after update of name on public.college_assessments
  for each row when (old.name is distinct from new.name)
  execute function public.college_assessments_rename_task();

create function public.college_terms_move_project_due() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.projects set due_date = new.ends_on where id = new.project_id and due_date = old.ends_on;
  return null;
end $$;
create trigger trg_college_terms_ends_on after update of ends_on on public.college_terms
  for each row when (old.ends_on is distinct from new.ends_on)
  execute function public.college_terms_move_project_due();

-- Lançar a nota conclui a tarefa, se estiver aberta. Corrigir ou apagar a nota não mexe mais nela.
create function public.college_assessments_finish_task() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.tasks set status = 'feito' where id = new.task_id and status in ('a_fazer', 'fazendo');
  return null;
end $$;
create trigger trg_college_assessments_grade after update of grade on public.college_assessments
  for each row when (old.grade is null and new.grade is not null)
  execute function public.college_assessments_finish_task();

-- O prazo mudado em Tarefas vai para a cópia da avaliação.
create function public.tasks_copy_due_to_college() returns trigger
language plpgsql set search_path = public as $$
begin
  update public.college_assessments set due_date = new.due_date
   where task_id = new.id and due_date is distinct from new.due_date;
  return null;
end $$;
create trigger trg_tasks_copy_due_to_college after update of due_date on public.tasks
  for each row when (old.due_date is distinct from new.due_date)
  execute function public.tasks_copy_due_to_college();

-- ---------- Quem pode chamar ----------
-- Os validadores rodam nas checagens das tabelas, com os direitos de quem grava.
grant execute on function public.college_slots_valid(jsonb) to authenticated;
grant execute on function public.college_days_off_valid(jsonb) to authenticated;
grant execute on function public.college_links_valid(jsonb) to authenticated;
revoke execute on function public._college_add_deliverable(uuid) from public, anon;
grant execute on function public._college_add_deliverable(uuid) to authenticated;
revoke execute on function public._college_add_task(uuid) from public, anon;
grant execute on function public._college_add_task(uuid) to authenticated;
revoke execute on function public.college_link_term(uuid) from public, anon;
grant execute on function public.college_link_term(uuid) to authenticated;
revoke execute on function public.college_start_term(jsonb, jsonb) from public, anon;
grant execute on function public.college_start_term(jsonb, jsonb) to authenticated;
revoke execute on function public.college_save_assessment(uuid, uuid, text, text, numeric, date, uuid) from public, anon;
grant execute on function public.college_save_assessment(uuid, uuid, text, text, numeric, date, uuid) to authenticated;
revoke execute on function public.college_delete_assessment(uuid, boolean) from public, anon;
grant execute on function public.college_delete_assessment(uuid, boolean) to authenticated;
revoke execute on function public.college_delete_term(uuid, boolean) from public, anon;
grant execute on function public.college_delete_term(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
