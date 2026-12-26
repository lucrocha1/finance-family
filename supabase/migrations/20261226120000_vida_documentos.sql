-- Vida · Documentos: identidade, CNH, passaporte e o resto, no mesmo cofre dos logins. À vista do banco ficam
-- o nome, o tipo, o vencimento, o lugar e quais arquivos há; o número, as notas, os nomes e o conteúdo dos
-- arquivos chegam cifrados. O que sai de um documento fica anotado em document_trash, e só isso o app apaga
-- do armazenamento.
-- Desenho: docs/superpowers/specs/2026-12-25-flow-vida-documentos-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo, e depois de 20261224120000_vida_logins.sql. Sozinha, não muda nada no
-- app de hoje.
-- Diagnóstico: select to_regclass('public.vaults'), to_regclass('public.documents'); o primeiro existe e o segundo dá nulo.
begin;

create table public.documents (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  vault_id uuid not null,
  kind text not null check (kind in ('identidade', 'cnh', 'passaporte', 'seguro', 'contrato', 'certidao', 'outro')),
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  expires_on date,
  -- Quanto tempo antes avisar. Repetição e nulo dentro das listas: documents_guard.
  remind_before text[] not null default '{}' check (remind_before <@ array['30d', '60d', '90d', '8m']),
  place text check (place is null or (char_length(place) between 1 and 120 and place = btrim(place))),
  files uuid[] not null default '{}' check (cardinality(files) <= 10),
  content text not null
    check (char_length(content) between 108 and 10944 and char_length(content) % 4 = 0 and content ~ '^[A-Za-z0-9+/]+={0,2}$'),
  content_iv text not null check (content_iv ~ '^[A-Za-z0-9+/]{16}$'),
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_reminder_needs_date check (expires_on is not null or cardinality(remind_before) = 0),
  constraint documents_vault_fkey foreign key (vault_id, user_id) references public.vaults (id, user_id) on delete cascade
);
create index idx_documents_vault on public.documents (vault_id, user_id);
create index idx_documents_user on public.documents (user_id);

-- Todo arquivo que saiu de um documento, para sempre. Sem chave para outras tabelas: ao excluir a conta, a
-- cascata apaga o documento e o gatilho escreve aqui um usuário que já saiu.
create table public.document_trash (
  file_id uuid primary key,
  user_id uuid not null,
  vault_id uuid not null,
  removed_at timestamptz not null default now(),
  -- Nulo até o arquivo sair do armazenamento.
  erased_at timestamptz
);
create index idx_document_trash_user on public.document_trash (user_id);

-- Toda mudança traz texto cifrado novo e a versão seguinte (que entra na cifra): dois aparelhos não gravam um
-- por cima do outro. E um arquivo que saiu não volta: ele pode já não existir.
create function public.documents_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.id, new.user_id, new.vault_id, new.created_at) is distinct from (old.id, old.user_id, old.vault_id, old.created_at) then
      raise exception 'O documento não muda de dono, de cofre nem de id.' using errcode = 'check_violation';
    end if;
    if new.version <> old.version + 1 then
      raise exception 'O documento mudou em outro aparelho.' using errcode = 'check_violation';
    end if;
    if new.content = old.content or new.content_iv = old.content_iv then
      raise exception 'Mudar um documento pede um texto cifrado novo.' using errcode = 'check_violation';
    end if;
    new.updated_at := clock_timestamp();
  end if;
  -- count(distinct) não conta nulo: a conta só fecha sem nulo e sem repetição.
  if (select count(distinct f) from unnest(new.files) f) <> cardinality(new.files) then
    raise exception 'Arquivo repetido no documento.' using errcode = 'check_violation';
  end if;
  if (select count(distinct r) from unnest(new.remind_before) r) <> cardinality(new.remind_before) then
    raise exception 'Aviso repetido no documento.' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.document_trash t where t.file_id = any (new.files)) then
    raise exception 'Este arquivo já foi apagado.' using errcode = 'DOC01';
  end if;
  return new;
end $$;
create trigger documents_guard before insert or update on public.documents
  for each row execute function public.documents_guard();

-- Só este gatilho escreve no lixo, com a permissão de quem criou a função: o app não tem a de inserir.
create function public.documents_trash() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.document_trash (file_id, user_id, vault_id)
  select f, old.user_id, old.vault_id
  from unnest(old.files) f
  where tg_op = 'DELETE' or f <> all (new.files)
  on conflict (file_id) do nothing;
  return null;
end $$;
revoke all on function public.documents_trash() from public, anon, authenticated;
create trigger documents_trash after update or delete on public.documents
  for each row execute function public.documents_trash();

-- Permissão dita aqui, sem contar com a automática do Supabase. A rotina dos avisos (service_role) só lê.
revoke all on public.documents, public.document_trash from anon, authenticated, service_role;
grant select, insert, update, delete on public.documents to authenticated;
grant select, update (erased_at) on public.document_trash to authenticated;
grant select on public.documents to service_role;

alter table public.documents enable row level security;
create policy documents_select_own
  on public.documents for select to authenticated
  using (user_id = auth.uid());
create policy documents_insert_own
  on public.documents for insert to authenticated
  with check (user_id = auth.uid());
create policy documents_update_own
  on public.documents for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy documents_delete_own
  on public.documents for delete to authenticated
  using (user_id = auth.uid());

alter table public.document_trash enable row level security;
create policy document_trash_select_own
  on public.document_trash for select to authenticated
  using (user_id = auth.uid());
-- Dizer que apagou, uma vez só.
create policy document_trash_erase_own
  on public.document_trash for update to authenticated
  using (user_id = auth.uid() and erased_at is null)
  with check (user_id = auth.uid() and erased_at is not null);

-- Os arquivos, já cifrados: <usuário>/<cofre>/<arquivo>. Sem política de update: ninguém substitui um objeto.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 11534336, array['application/octet-stream'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy documentos_select_own
  on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy documentos_insert_own
  on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy documentos_delete_own
  on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);

alter table public.notification_preferences add column if not exists cat_documentos boolean not null default true;

notify pgrst, 'reload schema';
commit;
