-- vigiPop — 0028 : demandes relayées de téléphone en téléphone, sans Internet (docs/RELAIS-BLUETOOTH.md)
-- À coller dans Supabase → SQL Editor → Run, après 0027_reseau_entraide.sql.
--
-- 1. Chaque commune a une paire de clés, créée par l'espace mairie à sa première ouverture. La partie publique
--    est lisible par tous (elle sert à chiffrer et à vérifier) ; la partie privée seulement par la cellule de crise.
-- 2. Un téléphone qui retrouve Internet dépose les demandes chiffrées qu'il transporte : la fonction serveur
--    « recevoir-relais » les déchiffre et appelle recevoir_relais(), avec la clé de service.
-- 3. Pas de doublon : même identifiant que la demande envoyée directement ; la version la plus récente gagne.
--    Un SMS partagé ou collé par un agent suit le même chemin, repéré par sa référence.
--    Le « jeton » n'est connu que du téléphone de l'habitant, du serveur et de la mairie : il prouve que la demande est à lui.

create table public.cles_relais (
  commune_id uuid primary key references public.communes (id) on delete cascade,
  publique jsonb not null,
  privee jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.cles_relais enable row level security;
-- Ni modification ni suppression depuis l'app : changer de clé se fait dans Supabase (docs/RELAIS-BLUETOOTH.md)
revoke all on public.cles_relais from anon;
create policy "la cellule lit sa cle" on public.cles_relais for select to authenticated
  using (public.est_coordinateur(commune_id));
create policy "la cellule cree sa cle" on public.cles_relais for insert to authenticated
  with check (public.est_coordinateur(commune_id));

alter table public.communes
  add column if not exists cle_relais jsonb,
  -- Dernière annonce signée par la mairie (crise, consigne, accusés de réception), relayée aux téléphones sans réseau
  add column if not exists annonce_relais text check (length(annonce_relais) <= 30000);
-- Colonne par colonne (migration 0009) : la clé publique, elle, ne change que par le déclencheur
grant update (annonce_relais) on public.communes to authenticated;

create function public.publier_cle_relais()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.communes set cle_relais = new.publique where id = new.commune_id;
  return new;
end;
$$;
revoke execute on function public.publier_cle_relais() from public, anon, authenticated;
create trigger cles_relais_publier after insert on public.cles_relais
  for each row execute function public.publier_cle_relais();

alter table public.demandes drop constraint if exists demandes_source_check;
alter table public.demandes
  add constraint demandes_source_check check (source in ('app', 'sms', 'relais')),
  add column if not exists jeton_relais uuid,
  -- Heure de la dernière version, donnée par le téléphone de l'habitant
  add column if not exists maj_relais timestamptz;

-- Limite anti-robot : dépôts par téléphone. Aucune règle d'accès : seule la fonction ci-dessous s'en sert.
create table public.depots_relais (
  deposant uuid not null,
  a timestamptz not null default now()
);
create index depots_relais_deposant on public.depots_relais (deposant, a);
alter table public.depots_relais enable row level security;
revoke all on public.depots_relais from anon, authenticated;

-- Appelée seulement par la fonction serveur (clé de service), jamais par l'app
create function public.recevoir_relais(p_commune uuid, p_deposant uuid, p_demande jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (p_demande ->> 'id')::uuid;
  v_jeton uuid := (p_demande ->> 'jeton')::uuid;
  -- Horloge du téléphone en avance : jamais plus tard que maintenant
  v_maj timestamptz := least(to_timestamp((p_demande ->> 'maj')::double precision / 1000), now());
  -- Heure où l'habitant a demandé de l'aide, et non celle du dépôt : c'est son attente qui compte
  v_cree timestamptz := greatest(least(to_timestamp((p_demande ->> 'cree')::double precision / 1000), now()), now() - interval '48 hours');
  v_besoins text[] := coalesce((select array_agg(b) from (
    select b from jsonb_array_elements_text(p_demande -> 'besoins') b limit 10) x where length(b) <= 20), '{}');
  v_personnes integer := least(greatest(coalesce((p_demande ->> 'personnes')::integer, 1), 1), 50);
  v_vulnerable boolean := coalesce((p_demande ->> 'vulnerable')::boolean, false);
  v_position text := left(coalesce(nullif(trim(p_demande ->> 'position'), ''), 'Lieu non précisé : rappeler la personne'), 200);
  v_situation text := case when p_demande ->> 'situation' in ('sinistre', 'bloque', 'evac', 'blesse') then p_demande ->> 'situation' else 'sinistre' end;
  v_prenom text := left(coalesce(p_demande ->> 'prenom', ''), 60);
  v_nom text := left(coalesce(p_demande ->> 'nom', ''), 60);
  v_telephone text := left(coalesce(p_demande ->> 'telephone', ''), 20);
  v_reference text := left(coalesce(nullif(trim(p_demande ->> 'reference'), ''), 'Relais'), 20);
  v_sms text := left(nullif(trim(p_demande ->> 'sms'), ''), 1600);
  d public.demandes%rowtype;
begin
  if v_id is null or v_jeton is null or v_maj is null then
    return 'refusee';
  end if;
  delete from public.depots_relais where a < now() - interval '1 day';
  if (select count(*) from public.depots_relais where deposant = p_deposant and a > now() - interval '1 hour') >= 200 then
    return 'plus-tard';
  end if;
  insert into public.depots_relais (deposant) values (p_deposant);

  -- Deux téléphones déposent la même demande au même moment : l'un après l'autre
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select * into d from public.demandes where id = v_id;
  if not found then
    -- SMS d'une demande déjà arrivée autrement : doublon
    if v_sms is not null and exists (
      select 1 from public.demandes
      where commune_id = p_commune and reference = v_reference and created_at > now() - interval '48 hours'
    ) then
      return 'deja';
    end if;
    insert into public.demandes (
      id, commune_id, reference, situation, besoins, personnes, personne_vulnerable, position,
      prenom, nom, telephone, source, jeton_relais, maj_relais, created_at, message_sms
    ) values (
      v_id, p_commune, v_reference, v_situation, v_besoins, v_personnes, v_vulnerable, v_position,
      v_prenom, v_nom, v_telephone, case when v_sms is null then 'relais' else 'sms' end, v_jeton, v_maj, coalesce(v_cree, now()), v_sms
    );
    insert into public.journal (commune_id, action, details)
    values (p_commune, case when v_sms is null then 'relais_recu' else 'sms_recu' end, jsonb_build_object('demande', v_reference));
    return 'recue';
  end if;
  if d.commune_id <> p_commune or d.jeton_relais is distinct from v_jeton then
    return 'refusee';
  end if;
  if d.maj_relais is null or d.maj_relais >= v_maj then
    return 'deja';
  end if;
  update public.demandes set
    situation = v_situation, besoins = v_besoins, personnes = v_personnes, personne_vulnerable = v_vulnerable,
    position = v_position, prenom = v_prenom, nom = v_nom, telephone = v_telephone, maj_relais = v_maj
  where id = v_id;
  return 'mise-a-jour';
end;
$$;
revoke execute on function public.recevoir_relais(uuid, uuid, jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.recevoir_relais(uuid, uuid, jsonb) to service_role;
  end if;
end $$;

-- La demande de l'app remplace celle arrivée plus tôt par SMS, qu'elle vienne directement ou par un voisin
create or replace function public.fusionner_demande_sms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sms public.demandes%rowtype;
begin
  if new.source = 'sms' then
    return new;
  end if;
  select * into sms from public.demandes
  where commune_id = new.commune_id and reference = new.reference and source = 'sms'
    and created_at > now() - interval '48 hours'
  order by created_at desc limit 1;
  if found then
    new.statut := sms.statut;
    if coalesce(new.reponse_mairie, '') = '' then
      new.reponse_mairie := sms.reponse_mairie;
    end if;
    new.message_sms := sms.message_sms;
    delete from public.demandes where id = sms.id;
    insert into public.journal (commune_id, action, details)
    values (new.commune_id, 'sms_fusionne', jsonb_build_object('demande', new.reference));
  end if;
  return new;
end;
$$;

revoke execute on function public.fusionner_demande_sms() from public, anon, authenticated;

-- L'habitant retrouve Internet : sa demande, arrivée par un voisin, redevient la sienne (il voit la réponse de la mairie)
create or replace function public.proteger_maj_demande()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.est_coordinateur(old.commune_id) then
    if coalesce(current_setting('vigipop.suivi_auto', true), '') <> 'on' then
      new.statut := old.statut;
    end if;
    if coalesce(current_setting('vigipop.reprise_relais', true), '') <> 'on' then
      new.auteur := old.auteur;
    end if;
    new.commune_id := old.commune_id;
    new.reference := old.reference;
    new.reponse_mairie := old.reponse_mairie;
  end if;
  return new;
end;
$$;

create function public.reprendre_demande_relais(p_id uuid, p_jeton uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  reprise boolean;
begin
  if auth.uid() is null or p_jeton is null then
    return false;
  end if;
  perform set_config('vigipop.reprise_relais', 'on', true);
  update public.demandes set auteur = auth.uid()
  where id = p_id and auteur is null and source = 'relais' and jeton_relais = p_jeton;
  reprise := found;
  perform set_config('vigipop.reprise_relais', '', true);
  return reprise;
end;
$$;
revoke execute on function public.reprendre_demande_relais(uuid, uuid) from public, anon;
grant execute on function public.reprendre_demande_relais(uuid, uuid) to authenticated;
