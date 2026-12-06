-- Vigipop — l'entraide visible pour les habitants : voisins prêts à aider, bilan après la crise
-- À coller dans Supabase → SQL Editor → Run, après 0022_push_natif.sql.
-- Uniquement des nombres agrégés par commune : jamais de nom, d'adresse ni de liste.

-- Nombre d'habitants de la commune qui ont dit ce qu'ils pourraient offrir (en crise ou hors crise).
-- Renvoie null sous 10 : un petit nombre pourrait désigner quelqu'un, et l'app affiche alors
-- « vous faites partie des premiers » au lieu d'un chiffre.
create or replace function public.voisins_prets(p_commune uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when n >= 10 then n end
  from (
    select count(*)::integer as n
    from public.volontaires v
    where v.commune_id = p_commune
      and cardinality(v.ressources) > 0
  ) t;
$$;

grant execute on function public.voisins_prets(uuid) to anon, authenticated;

-- Bilan de l'entraide pendant la dernière crise terminée de la commune, pour remercier les aidants.
-- Une demande « aidée par un voisin » : transport ou matériel accepté, hébergement accepté,
-- ou mission liée à la demande acceptée par un volontaire.
-- Chiffres nuls sous 3 aidants (même raison que plus haut) : l'app dit seulement merci.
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
    select m.demande_id, r.auteur
    from public.missions m
    join public.reponses_mission r on r.mission_id = m.id and r.reponse = 'acceptee', c
    where m.commune_id = p_commune and m.demande_id is not null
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
