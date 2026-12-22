-- Livros e Frases (Conhecimento, entrega 2): livro e frase são tipos novos de página, na mesma tabela
-- notes, com as colunas deles, a origem da frase e as datas de leitura. A busca passa a achar pela frase e
-- pelo autor. Links, rename_note e RLS são os da entrega 1; nada usa direitos além dos de quem chama.
-- O app publicado hoje continua funcionando depois dela.
-- Desenho: docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo.
-- Diagnóstico: select to_regclass('public.notes'); NÃO pode dar nulo (é a tabela da entrega 1).
-- E: select conname from pg_constraint where conrelid = 'public.notes'::regclass and conname in ('notes_kind_check', 'notes_kind_fields'); tem que dar as duas linhas.
-- E: select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notes' and column_name = 'author'; tem que dar nenhuma linha (a coluna ainda não existe).
begin;

-- Todas opcionais aqui; quem pode usar cada uma está em notes_kind_fields. author vale nos quatro tipos: o
-- autor do livro, quem disse a frase, de quem é a ideia da nota ou do conteúdo. O banco não exige finished_on
-- depois de started_on: uma data escondida pela volta do status poderia travar a gravação.
alter table public.notes
  add column author text
    check (char_length(author) between 1 and 200 and author = btrim(author, E' \t\r\n')),
  add column pages int check (pages between 1 and 20000),
  add column rating int check (rating between 1 and 5),
  add column started_on date,
  add column finished_on date,
  add column quote text
    check (char_length(quote) between 1 and 2000 and quote = btrim(quote, E' \t\r\n')),
  add column place text
    check (char_length(place) between 1 and 40 and place = btrim(place, E' \t\r\n')),
  add column source_note_id uuid references public.notes (id) on delete set null;

create index idx_notes_source on public.notes (source_note_id) where source_note_id is not null;

alter table public.notes
  drop constraint notes_kind_check,
  drop constraint notes_kind_fields,
  add constraint notes_kind_check check (kind in ('nota','conteudo','livro','frase')),
  add constraint notes_kind_fields check (
    (kind = 'nota' and status is null and source is null
      and num_nonnulls(pages, rating, started_on, finished_on, quote, place, source_note_id) = 0)
    or (kind = 'conteudo' and status is not null
      and num_nonnulls(pages, rating, started_on, finished_on, quote, place, source_note_id) = 0)
    or (kind = 'livro' and status is not null and source is null
      and num_nonnulls(quote, place, source_note_id) = 0)
    or (kind = 'frase' and quote is not null
      and num_nonnulls(status, source, cover, pages, rating, started_on, finished_on) = 0)
  );

-- A origem é conferida só quando é gravada: um conteúdo que depois vira nota continua valendo. A chave
-- estrangeira não basta, porque ela enxerga as páginas dos outros usuários.
create function public.notes_check_source() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if new.source_note_id is not null and (
    new.source_note_id = new.id
    or not exists (
      select 1 from public.notes n
       where n.id = new.source_note_id and n.user_id = new.user_id and n.kind <> 'frase'
    )
  ) then
    raise exception 'A origem tem que ser um livro ou um conteúdo seu.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger notes_check_source before insert or update of source_note_id on public.notes
  for each row execute function public.notes_check_source();

-- Datas do livro, no dia de São Paulo, quando o status muda. Data enviada junto na gravação (diferente da
-- que estava; na criação, preenchida) prevalece. Voltar o status não apaga data. Livro criado já como lido
-- fica sem datas, para um livro antigo não contar como lido neste ano.
create function public.notes_set_book_dates() returns trigger
language plpgsql set search_path = public, extensions as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_enviou_inicio boolean;
  v_enviou_fim boolean;
begin
  if new.kind <> 'livro' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_enviou_inicio := new.started_on is not null;
    v_enviou_fim := new.finished_on is not null;
  else
    if new.status is not distinct from old.status then
      return new;
    end if;
    v_enviou_inicio := new.started_on is distinct from old.started_on;
    v_enviou_fim := new.finished_on is distinct from old.finished_on;
  end if;

  if new.status = 'em_andamento' then
    if not v_enviou_inicio and new.started_on is null and new.finished_on is null then
      new.started_on := v_hoje;
    end if;
  elsif new.status = 'concluido' and tg_op = 'UPDATE' then
    if not v_enviou_fim and (new.finished_on is null or new.finished_on < new.started_on) then
      new.finished_on := v_hoje;
    end if;
  end if;
  return new;
end $$;
create trigger notes_set_book_dates before insert or update of status on public.notes
  for each row execute function public.notes_set_book_dates();

-- A busca passa a incluir a frase e o autor. search é uma coluna gerada: para mudar a conta, sai e volta,
-- com o índice.
alter table public.notes drop column search;
alter table public.notes
  add column search tsvector generated always as (
    setweight(to_tsvector('public.portuguese_unaccent'::regconfig, title), 'A')
    || setweight(to_tsvector('public.portuguese_unaccent'::regconfig,
         left(coalesce(quote, '') || ' ' || coalesce(author, '') || ' ' || content, 200000)), 'B')
  ) stored;
create index idx_notes_search on public.notes using gin (search);

-- A mesma da entrega 1; o trecho agora sai da frase seguida do texto.
create or replace function public.search_notes(p_q text)
returns table (id uuid, trecho text)
language sql stable set search_path = public, extensions as $$
  with busca as (
    select to_tsquery('public.portuguese_unaccent'::regconfig, string_agg(palavra || ':*', ' & ')) as q
      from regexp_split_to_table(lower(public.f_unaccent(p_q)), '[^[:alnum:]]+') as palavra
     where palavra <> ''
  )
  select n.id,
         ts_headline('public.portuguese_unaccent'::regconfig,
                     left(coalesce(n.quote || E'\n', '') || n.content, 200000), busca.q,
                     'MaxWords=24, MinWords=8, StartSel="", StopSel=""')
    from busca
    join public.notes n on n.search @@ busca.q
   order by ts_rank(n.search, busca.q) desc, n.updated_at desc
   limit 50
$$;

notify pgrst, 'reload schema';
commit;
