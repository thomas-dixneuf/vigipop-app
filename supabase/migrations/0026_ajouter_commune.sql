-- Vigipop — ouvrir l'accès d'une commune depuis Supabase (docs/SECURITE.md, « Donner accès à une commune »)
-- À coller dans Supabase → SQL Editor → Run, après 0025.
--
-- Pas d'espace admin sur Internet : c'est le tableau de bord Supabase (double authentification
-- de Thomas) qui sert d'espace admin. Ces fonctions ne s'utilisent QUE depuis SQL Editor :
-- ni l'app, ni Internet, ni un compte mairie ne peuvent les appeler.
--
-- Utilisation :
--   1. Authentication → Users → Invite user : e-mail de l'agent de la mairie (il choisit son mot de passe).
--   2. SQL Editor : select public.ajouter_commune('Cholet', 'agent@cholet.fr', 'Prénom Nom');
--      Ajouter un 2e agent à une commune existante : même ligne, même nom de commune.
--   3. Retirer un accès : select public.retirer_acces('agent@cholet.fr');

create function public.ajouter_commune(p_commune text, p_email text, p_nom text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_commune uuid;
begin
  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'Aucun compte pour %. Invitez-le d''abord : Authentication → Users → Invite user.', p_email;
  end if;
  if exists (select 1 from public.coordinateurs c where c.user_id = v_user) then
    raise exception '% a déjà accès à une commune. Retirez d''abord cet accès (retirer_acces).', p_email;
  end if;

  select c.id into v_commune from public.communes c where lower(btrim(c.nom)) = lower(btrim(p_commune));
  if v_commune is null then
    insert into public.communes (nom) values (btrim(p_commune)) returning id into v_commune;
  end if;

  insert into public.coordinateurs (user_id, commune_id, nom)
  values (v_user, v_commune, coalesce(nullif(btrim(p_nom), ''), split_part(p_email, '@', 1)));

  insert into public.journal (commune_id, auteur, action, details)
  values (v_commune, null, 'acces_ouvert', jsonb_build_object('email', lower(btrim(p_email)), 'par', 'equipe_vigipop'));
  return v_commune;
end;
$$;

create function public.retirer_acces(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligne public.coordinateurs;
begin
  delete from public.coordinateurs c
  using auth.users u
  where u.id = c.user_id and lower(u.email) = lower(btrim(p_email))
  returning c.* into v_ligne;
  if v_ligne.user_id is null then
    raise exception 'Aucun accès mairie pour %.', p_email;
  end if;
  insert into public.journal (commune_id, auteur, action, details)
  values (v_ligne.commune_id, null, 'acces_retire', jsonb_build_object('email', lower(btrim(p_email)), 'par', 'equipe_vigipop'));
end;
$$;

-- Personne d'autre que le tableau de bord Supabase (rôle postgres) ne peut les appeler
revoke execute on function public.ajouter_commune(text, text, text) from public, anon, authenticated;
revoke execute on function public.retirer_acces(text) from public, anon, authenticated;
