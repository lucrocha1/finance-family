-- Metas: registrar (ou excluir) um aporte dava erro quando goals.status é do tipo goal_status, porque a função que
-- recalcula a meta gravava a situação como texto ("column status is of type goal_status but expression is of type
-- text"). Agora a situação passa por uma variável do mesmo tipo da coluna: serve para goal_status e para texto.
-- A regra não muda: guardado = soma dos aportes; pausada continua pausada; chegou no alvo, concluída; senão, ativa.
--
-- Rodar inteira no SQL Editor. No fim ela testa um aporte numa meta de mentira, que é apagada em seguida: se o teste
-- falhar, dá erro e nada muda. Pode rodar mais de uma vez.
begin;

create or replace function public.goals_recompute_current()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  gid uuid := coalesce(new.goal_id, old.goal_id);
  total numeric;
  alvo numeric;
  situacao public.goals.status%type;
begin
  -- A meta fica presa até o fim: dois aportes ao mesmo tempo (celular e computador) somam os dois.
  select g.target_amount, g.status into alvo, situacao
  from public.goals g
  where g.id = gid
  for update;
  -- Sem a meta (ela está sendo excluída, e os aportes saem junto), não há o que recalcular.
  if not found then
    return coalesce(new, old);
  end if;

  select coalesce(sum(c.amount), 0) into total
  from public.goal_contributions c
  where c.goal_id = gid;

  if situacao::text <> 'paused' then
    situacao := case when total >= alvo then 'completed' else 'active' end;
  end if;

  update public.goals g
  set current_amount = total,
      status = situacao
  where g.id = gid;

  return coalesce(new, old);
end;
$function$;

-- O teste, no banco de verdade: aporte que completa a meta, e o aporte excluído.
do $$
declare
  v_uid uuid;
  v_meta uuid;
  v_guardado numeric;
  v_situacao text;
begin
  select id into v_uid from auth.users order by id limit 1;
  if v_uid is null then return; end if;

  insert into public.goals (user_id, name, emoji, target_amount, current_amount, status)
  values (v_uid, 'Teste do aporte', '🎯', 100, 0, 'active')
  returning id into v_meta;

  insert into public.goal_contributions (goal_id, user_id, amount, date)
  values (v_meta, v_uid, 100, current_date);
  select current_amount, status::text into v_guardado, v_situacao from public.goals where id = v_meta;
  if v_guardado <> 100 or v_situacao <> 'completed' then
    raise exception 'Nada mudou: o aporte de teste deixou a meta com % e situação %', v_guardado, v_situacao;
  end if;

  delete from public.goal_contributions where goal_id = v_meta;
  select current_amount, status::text into v_guardado, v_situacao from public.goals where id = v_meta;
  if v_guardado <> 0 or v_situacao <> 'active' then
    raise exception 'Nada mudou: excluir o aporte de teste deixou a meta com % e situação %', v_guardado, v_situacao;
  end if;

  delete from public.goals where id = v_meta;
end $$;

commit;

select 'Aporte nas metas funcionando' as resultado, format_type(atttypid, atttypmod) as tipo_da_situacao
from pg_attribute
where attrelid = 'public.goals'::regclass and attname = 'status';
