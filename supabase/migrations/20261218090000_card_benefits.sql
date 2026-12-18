-- Benefícios do cartão: um bloco por tipo (sala VIP, anuidade, pontos, seguros, outros) por cartão, e os
-- usos da sala VIP (o "Usei um acesso"). Os campos de cada tipo ficam em `dados` (jsonb), validados no
-- app; as linhas livres "nome → detalhe" em `linhas`.
-- Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md (seção "Banco").
--
-- Aplicar ANTES de publicar o app novo (sem as tabelas, só a aba Benefícios mostra erro).
-- Diagnóstico: select to_regclass('public.card_benefits'), to_regclass('public.card_benefit_uses'); os dois têm que dar nulo.
-- E: select to_regprocedure('public.set_updated_at_timestamp()'); NÃO pode dar nulo (o gatilho de updated_at usa essa função).
begin;

create table public.card_benefits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references public.cards (id) on delete cascade,
  tipo text not null check (tipo in ('sala_vip','anuidade','pontos','seguros','outros')),
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),
  linhas jsonb not null default '[]'::jsonb check (jsonb_typeof(linhas) = 'array'),
  observacao text check (char_length(observacao) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (card_id, tipo)
);

create table public.card_benefit_uses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  benefit_id uuid not null references public.card_benefits (id) on delete cascade,
  usado_em date not null,
  lugar text check (char_length(lugar) <= 60),
  convidados int not null default 0 check (convidados between 0 and 20),
  created_at timestamptz not null default now()
);

create index idx_card_benefits_card
  on public.card_benefits (card_id);
create index idx_card_benefit_uses_benefit_date
  on public.card_benefit_uses (benefit_id, usado_em);

create trigger trg_card_benefits_updated_at before update on public.card_benefits
  for each row execute function public.set_updated_at_timestamp();

alter table public.card_benefits enable row level security;
create policy card_benefits_select_own
  on public.card_benefits for select to authenticated
  using (user_id = auth.uid());
create policy card_benefits_insert_own
  on public.card_benefits for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.cards c where c.id = card_id and c.user_id = auth.uid())
  );
create policy card_benefits_update_own
  on public.card_benefits for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.cards c where c.id = card_id and c.user_id = auth.uid())
  );
create policy card_benefits_delete_own
  on public.card_benefits for delete to authenticated
  using (user_id = auth.uid());

alter table public.card_benefit_uses enable row level security;
create policy card_benefit_uses_select_own
  on public.card_benefit_uses for select to authenticated
  using (user_id = auth.uid());
create policy card_benefit_uses_insert_own
  on public.card_benefit_uses for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.card_benefits b where b.id = benefit_id and b.user_id = auth.uid())
  );
create policy card_benefit_uses_update_own
  on public.card_benefit_uses for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.card_benefits b where b.id = benefit_id and b.user_id = auth.uid())
  );
create policy card_benefit_uses_delete_own
  on public.card_benefit_uses for delete to authenticated
  using (user_id = auth.uid());

notify pgrst, 'reload schema';
commit;
