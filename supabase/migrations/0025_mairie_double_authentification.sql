-- Vigipop — double authentification obligatoire pour l'espace mairie (docs/SECURITE.md)
--
-- ⚠ À coller SEULEMENT après :
--   1. la mise en ligne de l'app qui contient l'écran « Double authentification » ;
--   2. la connexion de chaque coordinateur à l'espace mairie, où il scanne le QR code une fois.
-- Sinon, un coordinateur sans code ne peut plus rien faire (retour en arrière : bas de ce fichier).
--
-- Un coordinateur n'est reconnu comme tel que si sa session a passé le code à 6 chiffres (niveau « aal2 »).
-- Avec un mot de passe volé seul, impossible de déclencher une crise, d'alerter les habitants ou de lire les demandes.

create or replace function public.est_coordinateur(p_commune uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1 from public.coordinateurs c
      where c.user_id = auth.uid() and c.commune_id = p_commune
    );
$$;

-- Retour en arrière (coordinateur bloqué) : recoller la version de 0001_init.sql, sans la ligne « aal2 ».
-- Téléphone perdu : Supabase → Authentication → Users → le coordinateur → supprimer son facteur MFA ;
-- il scannera un nouveau QR code à sa prochaine connexion.
