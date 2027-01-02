-- VigiPop — un volontaire peut retirer sa fiche (01/01/2027)
-- À coller dans Supabase → SQL Editor → Run, après 0032_materiel_demande.sql.
--
-- L'app n'envoie plus la fiche d'un habitant dont la commune n'utilise pas VigiPop. Ce droit lui permet aussi de
-- retirer une fiche envoyée avant cette correction, ou après un déménagement. Chacun n'efface que la sienne.
-- Ses mises en relation (hébergement, entraide) partent avec elle, comme à la suppression du compte (0014).

drop policy if exists "volontaire retire sa fiche" on public.volontaires;
create policy "volontaire retire sa fiche" on public.volontaires for delete to authenticated
  using (auteur = auth.uid());
