-- vigiPop — 0029 : la mairie prévient tous les habitants avant une crise (docs/RELAIS-BLUETOOTH.md)
-- À coller dans Supabase → SQL Editor → Run, après 0028_relais_telephones.sql.
--
-- Avant une tempête ou une crue annoncée, tant qu'Internet marche : « chargez votre téléphone, activez le relais ».
-- Un seul message à la fois, sur la ligne de la commune, lisible sans compte. Ce n'est pas le mode crise.

alter table public.communes
  add column if not exists message_preparation text check (char_length(message_preparation) between 3 and 300),
  -- Heure du serveur, posée par le déclencheur ci-dessous
  add column if not exists message_preparation_a timestamptz;
grant update (message_preparation, message_preparation_a) on public.communes to authenticated;

create function public.dater_message_preparation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.message_preparation is null then
    new.message_preparation_a := null;
  elsif new.message_preparation_a is distinct from old.message_preparation_a or new.message_preparation is distinct from old.message_preparation then
    new.message_preparation_a := now();
  end if;
  return new;
end;
$$;
create trigger communes_dater_preparation before update of message_preparation, message_preparation_a on public.communes
  for each row execute function public.dater_message_preparation();

-- Alerte sur tous les téléphones abonnés de la commune (applis natives : message anonyme, migration 0022)
create function public.push_message_preparation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.message_preparation is not null and new.message_preparation_a is distinct from old.message_preparation_a then
    perform public.mettre_en_file(new.id, null,
      'preparation:' || floor(extract(epoch from new.message_preparation_a))::bigint,
      'Préparez-vous : message de votre mairie', new.message_preparation, '/accueil');
    insert into public.journal (commune_id, auteur, action, details)
    values (new.id, auth.uid(), 'habitants_prevenus', jsonb_build_object('titre', new.message_preparation));
  end if;
  return null;
end;
$$;
revoke execute on function public.push_message_preparation() from public, anon, authenticated;
create trigger communes_push_preparation after update of message_preparation, message_preparation_a on public.communes
  for each row execute function public.push_message_preparation();

-- Numéro du téléphone de la mairie qui reçoit les SMS d'aide : l'app des habitants y adresse le message déjà rédigé
alter table public.communes
  add column if not exists numero_sms text not null default '' check (numero_sms ~ '^(\+?[0-9 .]{4,20})?$');
grant update (numero_sms) on public.communes to authenticated;
