-- Vigipop — sécurité (audit du 18/12/2026, docs/SECURITE.md)
-- À coller dans Supabase → SQL Editor → Run, après 0023_entraide_commune.sql. Sans risque, à tout moment.
--
-- 1. Les automatismes internes (déclencheurs) ne sont plus appelables depuis l'extérieur.
--    Ils l'étaient en théorie (droits par défaut de Postgres) sans pouvoir rien faire : c'est du ménage,
--    pour que l'outil de sécurité de Supabase n'affiche plus d'alerte et qu'une erreur future ne devienne pas une faille.
-- 2. Les fonctions réservées aux personnes connectées (y compris en session anonyme) ne sont plus
--    ouvertes au rôle « anon ». Restent publiques : voisins_prets, hebergements_solidaires,
--    etat_compte et commune_a_proximite, utilisées avant toute session.
-- 3. Limite anti-robot : 10 demandes d'aide par heure et par session au plus. Un vrai habitant n'en
--    envoie jamais autant ; un robot ne peut plus noyer la cellule de crise. Le SMS de secours reste possible.

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as signature, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    if f.proname in ('voisins_prets', 'hebergements_solidaires', 'etat_compte', 'commune_a_proximite') then
      continue;
    elsif f.proname in ('est_coordinateur', 'bilan_derniere_crise', 'mes_aidants', 'mes_entraides',
                        'mes_propositions_hebergement', 'mon_hebergement', 'relancer_entraides',
                        'relancer_hebergement', 'decliner_hebergement', 'supprimer_mon_compte') then
      execute format('revoke execute on function %s from public, anon', f.signature);
      execute format('grant execute on function %s to authenticated', f.signature);
    else
      -- Déclencheurs et tâches de nuit : appelés seulement par la base elle-même
      execute format('revoke execute on function %s from public, anon, authenticated', f.signature);
    end if;
  end loop;
end $$;

create function public.limiter_demandes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Demande arrivée par SMS (fonction serveur, sans session) : jamais limitée
  if auth.uid() is null then
    return new;
  end if;
  if (select count(*) from public.demandes d
      where d.auteur = auth.uid() and d.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Trop de demandes envoyées en peu de temps. En cas de danger, appelez le 112.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.limiter_demandes() from public, anon, authenticated;

create trigger demandes_limite before insert on public.demandes
  for each row execute function public.limiter_demandes();
