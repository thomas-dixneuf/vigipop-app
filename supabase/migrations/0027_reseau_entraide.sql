-- Réseau d'entraide de la commune (18/12/2026, demande de Thomas)
-- 1. Deux sortes de missions, rangées à part dans l'espace mairie :
--    « collective » : une action à un endroit, pour plusieurs volontaires (sacs de sable, distribution d'eau au gymnase) ;
--    « personne »   : aider un habitant précis (lui apporter de l'eau, ses médicaments), souvent liée à une demande.
-- 2. Un message de la mairie à ses volontaires (tous, ou ceux d'un type d'aide), lu dans l'onglet Entraide.

alter table public.missions
  add column if not exists nature text not null default 'personne' check (nature in ('personne', 'collective')),
  -- Nombre de volontaires recherchés (missions collectives)
  add column if not exists places integer check (places between 1 and 500);

-- Missions déjà créées sans demande liée : des actions collectives
update public.missions set nature = 'collective' where demande_id is null;

create table if not exists public.messages_volontaires (
  id uuid primary key default gen_random_uuid(),
  commune_id uuid not null references public.communes (id) on delete cascade,
  texte text not null check (char_length(texte) between 3 and 500),
  -- Type d'aide visé (id de ressource) ; vide : tous les volontaires
  categorie text not null default '',
  auteur uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists messages_volontaires_commune on public.messages_volontaires (commune_id, created_at desc);

alter table public.messages_volontaires enable row level security;

create policy "coordinateur ecrit a ses volontaires" on public.messages_volontaires for insert to authenticated
  with check (public.est_coordinateur(commune_id) and auteur = auth.uid());

-- La mairie relit ses messages ; un volontaire lit ceux de sa commune qui le concernent
create policy "coordinateur et volontaires lisent les messages" on public.messages_volontaires for select to authenticated
  using (
    public.est_coordinateur(commune_id)
    or exists (
      select 1 from public.volontaires v
      where v.auteur = auth.uid() and v.commune_id = messages_volontaires.commune_id
        and (messages_volontaires.categorie = '' or messages_volontaires.categorie = any (v.ressources))
    )
  );

-- Alerte sur le téléphone des volontaires concernés (les applis natives n'affichent qu'un message anonyme, migration 0022)
create or replace function public.push_message_volontaires()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.mettre_en_file(new.commune_id,
    array(select v.auteur from public.volontaires v
          where v.commune_id = new.commune_id and cardinality(v.ressources) > 0
            and (new.categorie = '' or new.categorie = any (v.ressources))),
    'message:' || new.id, 'Message de votre mairie', new.texte, '/entraide');
  return null;
end;
$$;

revoke execute on function public.push_message_volontaires() from public, anon, authenticated;

drop trigger if exists messages_volontaires_push on public.messages_volontaires;
create trigger messages_volontaires_push after insert on public.messages_volontaires
  for each row execute function public.push_message_volontaires();

-- Le merci après la crise compte aussi les volontaires des actions collectives
create or replace function public.bilan_derniere_crise(p_commune uuid)
returns table (titre text, demandes_aidees integer, aidants integer)
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select cr.titre, cr.declenchee_a, cr.terminee_a
    from public.crises cr
    where cr.commune_id = p_commune and not cr.active and cr.terminee_a is not null
    order by cr.terminee_a desc
    limit 1
  ),
  aides as (
    select e.demande_id, e.aidant
    from public.entraides e, c
    where e.commune_id = p_commune and e.statut = 'acceptee'
      and e.created_at between c.declenchee_a and c.terminee_a
    union
    select h.demande_id, h.hebergeur
    from public.hebergements h, c
    where h.commune_id = p_commune and h.statut = 'acceptee'
      and h.created_at between c.declenchee_a and c.terminee_a
    union
    -- demande_id vide pour une action collective : comptée dans les aidants, pas dans les demandes
    select m.demande_id, r.auteur
    from public.missions m
    join public.reponses_mission r on r.mission_id = m.id and r.reponse = 'acceptee', c
    where m.commune_id = p_commune
      and m.created_at between c.declenchee_a and c.terminee_a
  ),
  totaux as (
    select count(distinct demande_id)::integer as demandes_aidees, count(distinct aidant)::integer as aidants from aides
  )
  select c.titre,
    case when t.aidants >= 3 then t.demandes_aidees end,
    case when t.aidants >= 3 then t.aidants end
  from c, totaux t;
$$;

grant execute on function public.bilan_derniere_crise(uuid) to authenticated;
