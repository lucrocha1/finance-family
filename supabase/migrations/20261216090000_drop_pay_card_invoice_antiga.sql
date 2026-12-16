-- Apaga a pay_card_invoice antiga: a de 6 parâmetros, que recebia a família primeiro
-- (p_family_id uuid, p_description text, p_amount numeric, p_date date, p_account_id uuid, p_pending_ids uuid[]).
-- Ela foi criada direto no banco (não está em nenhuma migration), roda como dono e não confere se a
-- conta debitada é do usuário. O app publicado (main 80d7cb8) chama só a nova, de 5 parâmetros,
-- criada pela migration 20261215120000.
--
-- Aplicar depois que a versão nova do app estiver no ar e o app tiver sido aberto uma vez (o PWA troca
-- o código velho, que ainda chamava a antiga).
--
-- Se a nova não existir, ou se sobrar mais de uma pay_card_invoice, a migration para e desfaz tudo.
begin;

do $$
begin
  if to_regprocedure('public.pay_card_invoice(text, numeric, date, uuid, uuid[])') is null then
    raise exception 'a pay_card_invoice nova (5 parametros) nao existe; nada foi apagado';
  end if;
end $$;

drop function if exists public.pay_card_invoice(uuid, text, numeric, date, uuid, uuid[]);

do $$
declare
  n int;
begin
  select count(*) into n
  from pg_proc p
  join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.proname = 'pay_card_invoice';
  if n <> 1 then raise exception 'esperava so a pay_card_invoice nova, achei % versoes', n;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
