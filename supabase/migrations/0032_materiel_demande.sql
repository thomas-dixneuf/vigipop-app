-- vigiPop — la personne sinistrée dit quel matériel il lui faut (29/12/2026, demande de Thomas)
-- À coller dans Supabase → SQL Editor → Run, après 0031_precisions_volontaires.sql.
--
-- 1. La demande porte la liste du matériel cherché (facultative : une demande d'aide n'est jamais bloquée).
-- 2. La mise en relation (0011) ne sollicite plus que les volontaires qui ont déclaré au moins un de ces matériels
--    (0031) : celui qui en a le plus d'abord, puis le plus proche.
-- 3. Matériel non précisé, ou déclaré par personne : aucune sollicitation au hasard, la demande reste à la mairie,
--    qui peut toujours choisir elle-même un volontaire.
-- 4. Même information par SMS et par les téléphones voisins (0013, 0028). Fonctions serveur inchangées.

alter table public.demandes
  add column if not exists materiels text[] not null default '{}'
    constraint demandes_materiels_taille check (cardinality(materiels) <= 40 and length(array_to_string(materiels, '')) <= 2400);

-- Comparaison sans accents, majuscules ni forme d'apostrophe, comme dans l'app (src/data/precisions.ts, sansAccents)
create or replace function public.texte_simple(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(lower(translate(p, 'ÀÂÄÁÃÇÉÈÊËÎÏÍÌÔÖÓÒÕÛÜÚÙÑàâäáãçéèêëîïíìôöóòõûüúùñ’', 'AAAAACEEEEIIIIOOOOOUUUUNaaaaaceeeeiiiiooooouuuun''')));
$$;

-- Ce qui est demandé et que le volontaire a déclaré
create or replace function public.materiels_communs(p_demandes text[], p_declares text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(m order by rang), '{}')
  from unnest(p_demandes) with ordinality as t(m, rang)
  where public.texte_simple(m) in (select public.texte_simple(x) from unnest(p_declares) x);
$$;

create or replace function public.attribuer_entraide(p_demande uuid, p_besoin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandes;
  debut timestamptz;
  ressource text := public.ressource_pour_besoin(p_besoin);
  choisi uuid;
begin
  select * into d from public.demandes where id = p_demande;
  if d.id is null or ressource is null or not (p_besoin = any (d.besoins)) or d.statut = 'close' then
    return;
  end if;
  -- Matériel non précisé : personne n'est sollicité au hasard, la mairie rappelle l'habitant
  if p_besoin = 'materiel' and cardinality(d.materiels) = 0 then
    return;
  end if;
  if exists (select 1 from public.entraides e where e.demande_id = d.id and e.besoin = p_besoin and e.statut in ('proposee', 'acceptee')) then
    return;
  end if;
  select c.declenchee_a into debut from public.crises c where c.commune_id = d.commune_id and c.active;
  if debut is null then
    return;
  end if;

  select v.auteur into choisi
  from public.volontaires v
  left join lateral (
    select (regexp_match(d.position, '^\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$'))::float8[] as p
  ) pos on true
  where v.commune_id = d.commune_id
    and v.disponible
    and v.updated_at >= debut
    and ressource = any (v.ressources)
    and v.auteur is distinct from d.auteur
    -- Seulement celui qui a déclaré au moins un des matériels demandés
    and (p_besoin <> 'materiel' or cardinality(public.materiels_communs(d.materiels, v.materiels)) > 0)
    -- Une sollicitation à la fois par volontaire : personne n'est submergé
    and not exists (select 1 from public.entraides e where e.aidant = v.auteur and e.statut = 'proposee')
    -- Jamais deux fois le même volontaire pour le même besoin d'une demande
    and not exists (select 1 from public.entraides e where e.demande_id = d.id and e.besoin = p_besoin and e.aidant = v.auteur)
  order by
    -- D'abord celui qui a le plus de ce qui est demandé, puis le plus proche
    case when p_besoin = 'materiel' then cardinality(public.materiels_communs(d.materiels, v.materiels)) else 0 end desc,
    case when pos.p is not null and v.lat is not null and v.lng is not null
      then power(v.lat - pos.p[1], 2) + power((v.lng - pos.p[2]) * cos(radians(pos.p[1])), 2)
    end asc nulls last,
    v.updated_at
  limit 1;

  if choisi is null then
    return;
  end if;
  begin
    insert into public.entraides (commune_id, demande_id, besoin, aidant)
    values (d.commune_id, d.id, p_besoin, choisi);
  exception when unique_violation then
    null;
  end;
end;
$$;
revoke execute on function public.attribuer_entraide(uuid, text) from public, anon, authenticated;

create or replace function public.entraide_auto_demande()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    update public.entraides e set statut = 'annulee'
    where e.demande_id = new.id and e.statut = 'proposee'
      and (new.statut = 'close' or not (e.besoin = any (new.besoins)));
    -- L'habitant a changé de matériel : celui qui n'en a aucun est libéré
    if new.materiels is distinct from old.materiels then
      update public.entraides e set statut = 'annulee'
      from public.volontaires v
      where e.demande_id = new.id and e.statut = 'proposee' and e.besoin = 'materiel' and v.auteur = e.aidant
        and cardinality(new.materiels) > 0 and cardinality(public.materiels_communs(new.materiels, v.materiels)) = 0;
    end if;
  end if;
  perform public.attribuer_entraides(new.id);
  return null;
end;
$$;
revoke execute on function public.entraide_auto_demande() from public, anon, authenticated;

drop trigger demandes_entraide_auto on public.demandes;
create trigger demandes_entraide_auto after insert or update of besoins, statut, materiels on public.demandes
  for each row execute function public.entraide_auto_demande();

-- Un volontaire précise son matériel : les demandes en attente lui sont proposées
drop trigger volontaires_entraide_auto on public.volontaires;
create trigger volontaires_entraide_auto after insert or update of disponible, ressources, materiels, lat, lng on public.volontaires
  for each row execute function public.entraide_auto_volontaire();

-- Côté volontaire : ce qui est demandé, et ce qu'il a déclaré parmi cela
drop function public.mes_entraides();
create function public.mes_entraides()
returns table (id uuid, besoin text, statut text, personnes integer, personne_vulnerable boolean,
               distance_km numeric, prenom text, telephone text, lieu text, created_at timestamptz,
               materiels text[], materiels_a_moi text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.besoin, e.statut, d.personnes, d.personne_vulnerable,
         case when pos.p is not null and v.lat is not null and v.lng is not null then
           round((111.2 * sqrt(power(v.lat - pos.p[1], 2) + power((v.lng - pos.p[2]) * cos(radians(pos.p[1])), 2)))::numeric, 1)
         end,
         case when e.statut = 'acceptee' then d.prenom else '' end,
         case when e.statut = 'acceptee' then d.telephone else '' end,
         case when e.statut = 'acceptee' then d.position else '' end,
         e.created_at,
         case when e.besoin = 'materiel' then d.materiels else '{}' end,
         case when e.besoin = 'materiel' then public.materiels_communs(d.materiels, v.materiels) else '{}' end
  from public.entraides e
  join public.demandes d on d.id = e.demande_id
  join public.volontaires v on v.auteur = e.aidant
  left join lateral (
    select (regexp_match(d.position, '^\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$'))::float8[] as p
  ) pos on true
  where e.aidant = auth.uid() and e.statut in ('proposee', 'acceptee') and d.statut <> 'close'
  order by e.created_at desc;
$$;
revoke execute on function public.mes_entraides() from public, anon;
grant execute on function public.mes_entraides() to authenticated;

-- Côté personne aidée : ce que le volontaire apporte, seulement après l'accord
drop function public.mes_aidants(uuid);
create function public.mes_aidants(p_demande uuid)
returns table (besoin text, statut text, prenom text, telephone text, materiels text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.besoin, e.statut,
         case when e.statut = 'acceptee' then v.prenom else '' end,
         case when e.statut = 'acceptee' then v.telephone else '' end,
         case when e.statut = 'acceptee' and e.besoin = 'materiel' then public.materiels_communs(d.materiels, v.materiels) else '{}' end
  from public.entraides e
  join public.demandes d on d.id = e.demande_id
  join public.volontaires v on v.auteur = e.aidant
  where e.demande_id = p_demande and d.auteur = auth.uid() and e.statut in ('proposee', 'acceptee');
$$;
revoke execute on function public.mes_aidants(uuid) from public, anon;
grant execute on function public.mes_aidants(uuid) to authenticated;

-- SMS rédigé par l'app : ligne « Matériel : pompe vide-cave ; échelle » (src/screens/Confirmation.tsx)
create or replace function public.materiels_du_sms()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ligne text := (regexp_match(new.message_sms, '(?:^|\n)\s*mat[ée]riel\s*:\s*([^\r\n]+)', 'i'))[1];
begin
  if ligne is not null and cardinality(new.materiels) = 0 then
    new.materiels := coalesce((select array_agg(m) from (
      select left(trim(x), 60) as m from unnest(string_to_array(ligne, ';')) x where trim(x) <> '' limit 40) t), '{}');
  end if;
  return new;
end;
$$;
revoke execute on function public.materiels_du_sms() from public, anon, authenticated;
create trigger demandes_materiels_sms before insert on public.demandes
  for each row when (new.message_sms is not null) execute function public.materiels_du_sms();

-- Demande relayée par un voisin (0028) : même fonction, avec le matériel
create or replace function public.recevoir_relais(p_commune uuid, p_deposant uuid, p_demande jsonb)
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
  -- Quel matériel (0032) ; null : téléphone avec une version plus ancienne de l'app
  v_materiels text[] := case when jsonb_typeof(p_demande -> 'materiels') = 'array' then coalesce((select array_agg(m) from (
    select m from jsonb_array_elements_text(p_demande -> 'materiels') m where length(m) <= 60 limit 40) x), '{}') end;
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
      prenom, nom, telephone, source, jeton_relais, maj_relais, created_at, message_sms, materiels
    ) values (
      v_id, p_commune, v_reference, v_situation, v_besoins, v_personnes, v_vulnerable, v_position,
      v_prenom, v_nom, v_telephone, case when v_sms is null then 'relais' else 'sms' end, v_jeton, v_maj, coalesce(v_cree, now()), v_sms, coalesce(v_materiels, '{}')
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
    position = v_position, prenom = v_prenom, nom = v_nom, telephone = v_telephone, maj_relais = v_maj,
    materiels = coalesce(v_materiels, materiels)
  where id = v_id;
  return 'mise-a-jour';
end;
$$;
