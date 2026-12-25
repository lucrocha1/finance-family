-- Vida · Logins: o cofre (a chave, embrulhada pela senha do cofre e pelo código de recuperação) e os
-- logins. A cifra é toda no aparelho: aqui só chegam nome, site, favorito, datas e textos que o banco
-- não consegue ler. Os gatilhos seguram a versão (dois aparelhos não gravam um por cima do outro).
-- Desenho: docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md (seção "O banco").
--
-- Aplicar ANTES de publicar o app novo. Sozinha, não muda nada no app de hoje.
-- Diagnóstico: select to_regclass('public.vaults'), to_regclass('public.logins'); os dois têm que dar nulo (as tabelas ainda não existem).
begin;

create table public.vaults (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kdf_iterations int not null check (kdf_iterations between 600000 and 5000000),
  password_salt text not null check (password_salt ~ '^[A-Za-z0-9+/]{22}==$'),
  password_wrapped_key text not null check (password_wrapped_key ~ '^[A-Za-z0-9+/]{64}$'),
  password_iv text not null check (password_iv ~ '^[A-Za-z0-9+/]{16}$'),
  recovery_salt text not null check (recovery_salt ~ '^[A-Za-z0-9+/]{22}==$'),
  recovery_wrapped_key text not null check (recovery_wrapped_key ~ '^[A-Za-z0-9+/]{64}$'),
  recovery_iv text not null check (recovery_iv ~ '^[A-Za-z0-9+/]{16}$'),
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vaults_user_key unique (user_id),
  constraint vaults_id_user_key unique (id, user_id)
);

create table public.logins (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  vault_id uuid not null,
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  site text check (site is null or (char_length(site) <= 300 and site ~ '^https?://[^[:space:]]+$')),
  favorite boolean not null default false,
  content text not null
    check (char_length(content) between 108 and 10944 and char_length(content) % 4 = 0 and content ~ '^[A-Za-z0-9+/]+={0,2}$'),
  content_iv text not null check (content_iv ~ '^[A-Za-z0-9+/]{16}$'),
  version int not null default 1 check (version >= 1),
  last_copied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- O login é do cofre: um cofre recriado não recebe um login cifrado com a chave velha.
  constraint logins_vault_fkey foreign key (vault_id, user_id) references public.vaults (id, user_id) on delete cascade
);
create index idx_logins_vault on public.logins (vault_id, user_id);
create index idx_logins_user on public.logins (user_id);

-- O cofre muda sempre para a versão seguinte: quem gravar com a versão velha não acha a linha.
create function public.vaults_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.id, new.user_id, new.created_at) is distinct from (old.id, old.user_id, old.created_at) then
    raise exception 'O cofre não muda de dono nem de id.' using errcode = 'check_violation';
  end if;
  if new.version <> old.version + 1 then
    raise exception 'O cofre mudou em outro aparelho.' using errcode = 'check_violation';
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger vaults_guard before update on public.vaults
  for each row execute function public.vaults_guard();

-- Nome e site vão também dentro do texto cifrado, então só mudam junto com ele, com IV novo e a versão
-- seguinte (que entra na cifra). Favoritar e copiar não são mudança do login: a versão e a data ficam.
create function public.logins_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.id, new.user_id, new.vault_id, new.created_at) is distinct from (old.id, old.user_id, old.vault_id, old.created_at) then
    raise exception 'O login não muda de dono, de cofre nem de id.' using errcode = 'check_violation';
  end if;
  if (new.content, new.content_iv, new.name, new.site) is distinct from (old.content, old.content_iv, old.name, old.site) then
    if new.content = old.content or new.content_iv = old.content_iv then
      raise exception 'Mudar um login pede um texto cifrado novo.' using errcode = 'check_violation';
    end if;
    if new.version <> old.version + 1 then
      raise exception 'O login mudou em outro aparelho.' using errcode = 'check_violation';
    end if;
    new.updated_at := clock_timestamp();
  else
    if new.version <> old.version then
      raise exception 'A versão só muda junto com o login.' using errcode = 'check_violation';
    end if;
    new.updated_at := old.updated_at;
  end if;
  return new;
end $$;
create trigger logins_guard before update on public.logins
  for each row execute function public.logins_guard();

-- Permissão dita aqui, sem contar com a automática do Supabase (que ele está tirando das tabelas novas).
revoke all on public.vaults, public.logins from anon, authenticated;
grant select, insert, update, delete on public.vaults, public.logins to authenticated;

alter table public.vaults enable row level security;
create policy vaults_select_own
  on public.vaults for select to authenticated
  using (user_id = auth.uid());
create policy vaults_insert_own
  on public.vaults for insert to authenticated
  with check (user_id = auth.uid());
create policy vaults_update_own
  on public.vaults for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy vaults_delete_own
  on public.vaults for delete to authenticated
  using (user_id = auth.uid());

alter table public.logins enable row level security;
create policy logins_select_own
  on public.logins for select to authenticated
  using (user_id = auth.uid());
create policy logins_insert_own
  on public.logins for insert to authenticated
  with check (user_id = auth.uid());
create policy logins_update_own
  on public.logins for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy logins_delete_own
  on public.logins for delete to authenticated
  using (user_id = auth.uid());

notify pgrst, 'reload schema';
commit;
