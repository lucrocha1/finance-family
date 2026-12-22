-- Conhecimento (entrega 1): as páginas (notas e conteúdos de estudo), os links entre elas ([[Título]]),
-- os assuntos, a busca em português sem acento e o armazenamento privado das capas e imagens.
-- Os links saem do Markdown por gatilho, e renomear uma página reescreve os links que apontam para ela
-- (rename_note). Tudo roda com os direitos de quem chama (RLS vale).
-- Desenho: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.knowledge_subjects'), to_regclass('public.notes'), to_regclass('public.note_links'); os três têm que dar nulo (as tabelas ainda não existem).
-- E: select to_regprocedure('public.set_updated_at_timestamp()'); NÃO pode dar nulo (os gatilhos de updated_at usam essa função).
-- E: select extnamespace::regnamespace from pg_extension where extname = 'unaccent'; tem que dar nenhuma linha (a migration instala) ou extensions.
begin;

create extension if not exists unaccent with schema extensions;

-- Português sem acento, para a busca e o trecho dela: as palavras com letra fora do ASCII passam pelo
-- unaccent antes do radical, então "comunicacao" acha "Comunicação" e o trecho sai em volta dela. As
-- palavras com letra e número ficam sem radical, como no português, mas também sem acento: "acao2026"
-- acha "Ação2026".
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_ts_config
     where cfgname = 'portuguese_unaccent' and cfgnamespace = 'public'::regnamespace
  ) then
    create text search configuration public.portuguese_unaccent (copy = pg_catalog.portuguese);
  end if;
end $$;
alter text search configuration public.portuguese_unaccent
  alter mapping for hword, hword_part, word with extensions.unaccent, pg_catalog.portuguese_stem;
alter text search configuration public.portuguese_unaccent
  alter mapping for numword, numhword, hword_numpart with extensions.unaccent, pg_catalog.simple;

-- A unaccent com o dicionário fixo, imutável: as menções sem link e as palavras buscadas.
create function public.f_unaccent(text) returns text
language sql immutable parallel safe strict set search_path = public, extensions as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, $1)
$$;

-- Tags: cada uma minúscula, sem espaço nem #, de 1 a 60 caracteres (/ aninha: financas/valuation);
-- no máximo 30.
create function public.note_tags_valid(p_tags text[]) returns boolean
language sql immutable parallel safe set search_path = public, extensions as $$
  select cardinality(p_tags) <= 30
     and not exists (
       select 1 from unnest(p_tags) as t (tag)
        where tag is null or char_length(tag) not between 1 and 60 or tag <> lower(tag) or tag ~ '[[:space:]#]'
     )
$$;

create table public.knowledge_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- O título é o endereço do link ([[Título]]): único por usuário sem diferença de maiúscula e sem
-- [ ] | # ^ nem quebra de linha. Conteúdo tem status (e pode ter fonte); nota não tem nenhum dos dois.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('nota','conteudo')),
  title text not null
    check (char_length(title) between 1 and 200 and title = btrim(title) and title ~ '^[^\[\]|#^\r\n]+$'),
  content text not null default '' check (char_length(content) <= 1000000),
  subject_id uuid references public.knowledge_subjects (id) on delete set null,
  tags text[] not null default '{}' check (public.note_tags_valid(tags)),
  cover text check (cover is null or cover ~ '^(flow-arquivo:|https://)'),
  source text check (source is null or source in ('curso','video','artigo','podcast','pesquisa','outro')),
  status text check (status is null or status in ('quero','em_andamento','concluido')),
  url text check (url is null or (url ~ '^https?://' and char_length(url) <= 2000)),
  completed_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('public.portuguese_unaccent'::regconfig, title), 'A')
    || setweight(to_tsvector('public.portuguese_unaccent'::regconfig, left(content, 200000)), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_kind_fields check (
    (kind = 'conteudo' and status is not null)
    or (kind = 'nota' and status is null and source is null)
  )
);

-- Quem cita quem: um [[...]] no texto de from_note_id cita to_title (o título em minúsculas). A página
-- citada é a do mesmo usuário com lower(title) = to_title; sem ela, é um link sem destino. Quem grava é
-- o gatilho notes_extract_links, com o user_id da página.
create table public.note_links (
  from_note_id uuid not null references public.notes (id) on delete cascade,
  to_title text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (from_note_id, to_title)
);

create unique index idx_knowledge_subjects_user_name on public.knowledge_subjects (user_id, lower(name));
create unique index idx_notes_user_title on public.notes (user_id, lower(title));
create index idx_notes_user_updated on public.notes (user_id, updated_at desc);
create index idx_notes_search on public.notes using gin (search);
create index idx_notes_subject on public.notes (subject_id) where subject_id is not null;
create index idx_note_links_user_title on public.note_links (user_id, to_title);

create trigger trg_knowledge_subjects_updated_at before update on public.knowledge_subjects
  for each row execute function public.set_updated_at_timestamp();
create trigger trg_notes_updated_at before update on public.notes
  for each row execute function public.set_updated_at_timestamp();

alter table public.knowledge_subjects enable row level security;
create policy knowledge_subjects_select_own
  on public.knowledge_subjects for select to authenticated
  using (user_id = auth.uid());
create policy knowledge_subjects_insert_own
  on public.knowledge_subjects for insert to authenticated
  with check (user_id = auth.uid());
create policy knowledge_subjects_update_own
  on public.knowledge_subjects for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy knowledge_subjects_delete_own
  on public.knowledge_subjects for delete to authenticated
  using (user_id = auth.uid());

alter table public.notes enable row level security;
create policy notes_select_own
  on public.notes for select to authenticated
  using (user_id = auth.uid());
create policy notes_insert_own
  on public.notes for insert to authenticated
  with check (user_id = auth.uid());
create policy notes_update_own
  on public.notes for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy notes_delete_own
  on public.notes for delete to authenticated
  using (user_id = auth.uid());

alter table public.note_links enable row level security;
create policy note_links_select_own
  on public.note_links for select to authenticated
  using (user_id = auth.uid());
create policy note_links_insert_own
  on public.note_links for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = from_note_id and n.user_id = auth.uid())
  );
create policy note_links_update_own
  on public.note_links for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = from_note_id and n.user_id = auth.uid())
  );
create policy note_links_delete_own
  on public.note_links for delete to authenticated
  using (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = from_note_id and n.user_id = auth.uid())
  );

-- Os links da página saem do texto a cada gravação: [[Título]], [[Título|texto]], [[Título#Seção]] e
-- [[Título^bloco]] citam o que vem antes de | # ^, sem espaço nas pontas, em minúsculas. Link para a
-- própria página não conta (por isso roda também quando o título muda).
create function public.notes_extract_links() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  delete from public.note_links where from_note_id = new.id;
  insert into public.note_links (from_note_id, to_title, user_id)
  select new.id, l.to_title, new.user_id
    from (
      select lower(btrim(m[1])) as to_title
        from regexp_matches(new.content, '\[\[([^\[\]|#^]+)(?:[#^][^\[\]|]*)?(?:\|[^\[\]]*)?\]\]', 'g') as m
    ) l
   where l.to_title <> '' and l.to_title <> lower(new.title)
  on conflict do nothing;
  return null;
end $$;
create trigger notes_extract_links after insert or update of content, title on public.notes
  for each row execute function public.notes_extract_links();

-- completed_at: preenchido quando o status vira concluido, limpo quando sai.
create function public.notes_set_completed_at() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if new.status is distinct from 'concluido' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status is distinct from 'concluido' then
    new.completed_at := now();
  end if;
  return new;
end $$;
create trigger notes_set_completed_at before insert or update of status on public.notes
  for each row execute function public.notes_set_completed_at();

-- Renomeia a página e, nas páginas que a citavam, reescreve [[Antigo]], [[Antigo|texto]] e [[Antigo#...]]
-- para o título novo (sem diferença de maiúscula no antigo; o |texto e o #... ficam). Título repetido
-- dá o erro de único (23505) e nada muda. O gatilho refaz os links. Devolve a página renomeada.
-- Escapes: no antigo, os caracteres especiais de regex; no novo, a \ (na troca do regexp_replace, \1 e
-- \& são especiais e o & sozinho não é).
create function public.rename_note(p_note_id uuid, p_title text)
returns public.notes
language plpgsql set search_path = public, extensions as $$
declare
  v_row public.notes;
  v_old text;
begin
  select * into v_row from public.notes where id = p_note_id;
  if not found then
    raise exception 'Página não encontrada.' using errcode = 'P0002';
  end if;
  if v_row.title = p_title then
    return v_row;
  end if;
  v_old := v_row.title;

  update public.notes set title = p_title where id = p_note_id returning * into v_row;

  update public.notes n
     set content = regexp_replace(
           n.content,
           '\[\[\s*' || regexp_replace(v_old, '([.^$*+?(){}\[\]|\\])', '\\\1', 'g') || '\s*(?=[\]|#^])',
           '[[' || replace(v_row.title, '\', '\\'),
           'gi')
   where n.user_id = v_row.user_id
     and n.id <> p_note_id
     and exists (select 1 from public.note_links l where l.from_note_id = n.id and l.to_title = lower(v_old));

  return v_row;
end $$;
grant execute on function public.rename_note(uuid, text) to authenticated;

-- As páginas que mencionam o título desta como palavra inteira, sem acento e sem diferença de maiúscula,
-- e não a citam com [[ ]]. Não contam os trechos onde o botão Ligar não liga (o app pula os mesmos, em
-- lib/textos.ts): código, links [[ ]], links e imagens do Markdown inteiros, endereços entre < > e
-- endereços soltos. O trecho tem até 160 caracteres em volta da primeira menção, no texto original sem
-- esses trechos. No máximo 20, as mais recentes primeiro.
create function public.note_unlinked_mentions(p_note_id uuid)
returns table (id uuid, title text, kind text, trecho text)
language sql stable set search_path = public, extensions as $$
  with alvo as (
    select a.id, a.user_id, lower(a.title) as titulo,
           '\m' || regexp_replace(lower(public.f_unaccent(a.title)), '([.^$*+?(){}\[\]|\\])', '\\\1', 'g') || '\M'
             as padrao
      from public.notes a
     where a.id = p_note_id
  ),
  candidatas as (
    select n.id, n.title, n.kind, n.updated_at,
           regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
             n.content,
             '```.*?(```|$)', ' ', 'g'),
             '`[^`\n]*`', ' ', 'g'),
             '\[\[[^\]]*\]\]', ' ', 'g'),
             '!?\[[^\]]*\]\([^)]*\)', ' ', 'g'),
             '<[a-z][a-z0-9+.-]*:[^>[:space:]]*>', ' ', 'gi'),
             'https?://[^[:space:]]+', ' ', 'gi'),
             'www\.[^[:space:]]+', ' ', 'gi') as texto
      from alvo
      join public.notes n on n.user_id = alvo.user_id and n.id <> alvo.id
     where lower(public.f_unaccent(n.content)) ~ alvo.padrao
       and not exists (select 1 from public.note_links l where l.from_note_id = n.id and l.to_title = alvo.titulo)
  )
  select c.id, c.title, c.kind,
         substr(
           c.texto,
           greatest(1, char_length((regexp_split_to_array(lower(public.f_unaccent(c.texto)), alvo.padrao))[1]) - 59),
           160)
    from alvo
    join candidatas c on lower(public.f_unaccent(c.texto)) ~ alvo.padrao
   order by c.updated_at desc
   limit 20
$$;
grant execute on function public.note_unlinked_mentions(uuid) to authenticated;

-- Busca em português sem acento: cada palavra buscada vale como prefixo (discur acha discurso) e todas
-- precisam aparecer; o título pesa mais. O trecho é o pedaço do texto original em volta do que foi achado
-- (com acento ou sem). Até 50, as mais relevantes primeiro. Texto vazio (ou só com sinais) não acha nada.
create function public.search_notes(p_q text)
returns table (id uuid, trecho text)
language sql stable set search_path = public, extensions as $$
  with busca as (
    select to_tsquery('public.portuguese_unaccent'::regconfig, string_agg(palavra || ':*', ' & ')) as q
      from regexp_split_to_table(lower(public.f_unaccent(p_q)), '[^[:alnum:]]+') as palavra
     where palavra <> ''
  )
  select n.id,
         ts_headline('public.portuguese_unaccent'::regconfig, left(n.content, 200000), busca.q,
                     'MaxWords=24, MinWords=8, StartSel="", StopSel=""')
    from busca
    join public.notes n on n.search @@ busca.q
   order by ts_rank(n.search, busca.q) desc, n.updated_at desc
   limit 50
$$;
grant execute on function public.search_notes(text) to authenticated;

-- Capas e imagens do texto: bucket privado (link assinado de curta duração), até 5 MB, só imagens.
-- Caminho: <user_id>/<uuid>.<extensão>; cada usuário lê e grava só na própria pasta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conhecimento', 'conhecimento', false, 5242880, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;

create policy conhecimento_select_own
  on storage.objects for select to authenticated
  using (bucket_id = 'conhecimento' and (storage.foldername(name))[1] = auth.uid()::text);
create policy conhecimento_insert_own
  on storage.objects for insert to authenticated
  with check (bucket_id = 'conhecimento' and (storage.foldername(name))[1] = auth.uid()::text);
create policy conhecimento_update_own
  on storage.objects for update to authenticated
  using (bucket_id = 'conhecimento' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'conhecimento' and (storage.foldername(name))[1] = auth.uid()::text);
create policy conhecimento_delete_own
  on storage.objects for delete to authenticated
  using (bucket_id = 'conhecimento' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
commit;
