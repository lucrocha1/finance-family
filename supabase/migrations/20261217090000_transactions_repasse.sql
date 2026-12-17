-- Repasse: um gasto pago por alguém (mãe, pai, irmã, um amigo) que essa pessoa devolve depois.
-- O gasto e as devoluções são linhas comuns de transactions, ligadas pelo repasse_id (como o
-- transfer_group_id liga as pernas de uma transferência); repasse_pessoa guarda para quem.
-- Desenho: docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md.
--
-- Aplicar ANTES de publicar o app novo: ele lê repasse_id na Visão geral.
-- A RLS de transactions (por usuário) já cobre as colunas novas.
begin;

alter table public.transactions add column if not exists repasse_id uuid;
alter table public.transactions add column if not exists repasse_pessoa text;

alter table public.transactions drop constraint if exists transactions_repasse_check;
alter table public.transactions add constraint transactions_repasse_check check (
  (repasse_id is null and repasse_pessoa is null)
  or (repasse_id is not null and repasse_pessoa is not null and char_length(btrim(repasse_pessoa)) between 1 and 60)
);

create index if not exists idx_transactions_repasse
  on public.transactions (repasse_id)
  where repasse_id is not null;

notify pgrst, 'reload schema';
commit;
