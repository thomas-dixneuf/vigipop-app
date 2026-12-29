-- Vigipop — quel matériel, quelles compétences ? (29/12/2026, demande de Thomas)
-- À coller dans Supabase → SQL Editor → Run, après 0030_numero_sms_unique.sql.
--
-- Un volontaire qui propose « Matériel » ou « Compétences » précise maintenant lesquels, avec « Autre » pour en ajouter.
-- Seule la mairie de sa commune les lit (droits de la table volontaires, inchangés). Ce sont des déclarations : la
-- mairie les affiche comme telles, rien n'est vérifié. Effacées avec la fiche du volontaire (0014, 0016).
--
-- Les offres déjà enregistrées restent valables, sans précision. La mise en relation automatique (0011) ne change pas :
-- la demande d'aide dit seulement « Matériel », sans dire lequel.

alter table public.volontaires
  add column if not exists materiels text[] not null default '{}'
    constraint volontaires_materiels_taille check (cardinality(materiels) <= 40 and length(array_to_string(materiels, '')) <= 2400),
  add column if not exists competences text[] not null default '{}'
    constraint volontaires_competences_taille check (cardinality(competences) <= 40 and length(array_to_string(competences, '')) <= 2400);
