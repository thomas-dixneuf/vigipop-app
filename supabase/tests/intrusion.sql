-- Tests d'intrusion automatiques (docs/SECURITE.md) : joués à chaque PR sur une base vide, après toutes les migrations.
-- Un pirate a la clé publique de l'app (elle est publique par conception) et peut ouvrir une session anonyme :
-- il ne doit rien lire ni rien modifier des autres, ni prendre la main de la mairie. Un mot de passe mairie volé
-- sans le code de double authentification ne doit rien ouvrir non plus. Toute ligne « ÉCHEC » fait échouer la PR.
\set ON_ERROR_STOP 1
\o /dev/null
create schema essais;
create table essais.resultats(test text, ok boolean, detail text);
grant usage on schema essais to authenticated, anon;
grant insert on essais.resultats to authenticated, anon;

-- Données : commune C (et une autre), coordinateur M, victime V (demande + offre d'aide), attaquant A (session anonyme)
insert into public.communes(id, nom) values ('00000000-0000-4000-8000-000000000001', 'Rivebelle'), ('00000000-0000-4000-8000-000000000002', 'Autre') on conflict (id) do nothing;
insert into auth.users(id, email) values
  ('11111111-1111-4111-8111-111111111111', 'mairie@essai.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'victime@essai.invalid'),
  ('33333333-3333-4333-8333-333333333333', null);
insert into public.coordinateurs values ('11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-000000000001', 'Mairie');

create function essais.sous(u text, aal text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false), set_config('request.jwt.claims', json_build_object('sub', u, 'aal', aal)::text, false) $$;
-- La requête doit être refusée ou ne toucher aucune ligne
create function essais.bloque(nom text, requete text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute requete; get diagnostics n = row_count;
    insert into essais.resultats values (nom, n = 0, n || ' ligne(s) touchée(s)');
  exception when others then
    insert into essais.resultats values (nom, true, left(sqlerrm, 80));
  end;
end $$;
-- La table doit paraître vide (ou être interdite)
create function essais.voit_rien(nom text, tabl text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute 'select count(*) from ' || tabl into n;
    insert into essais.resultats values (nom, n = 0, n || ' ligne(s) visible(s)');
  exception when others then
    insert into essais.resultats values (nom, true, left(sqlerrm, 80));
  end;
end $$;
grant usage on schema essais to authenticated, anon;
grant execute on all functions in schema essais to authenticated, anon;

-- La victime crée sa demande et son offre
set role authenticated;
select essais.sous('22222222-2222-4222-8222-222222222222', 'aal1');
insert into public.demandes(id, commune_id, reference, situation, position, telephone, prenom)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-4000-8000-000000000001', 'V-1', 'sinistre', '12 rue fictive', '0600000000', 'Victime');
insert into public.volontaires(auteur, commune_id, prenom, ressources)
  values ('22222222-2222-4222-8222-222222222222', '00000000-0000-4000-8000-000000000001', 'Victime', '{vehicule}');
reset role;

-- 1. Visiteur sans session (clé publique seule)
set role anon;
select essais.sous('', 'aal1');
select essais.voit_rien('anon : lire les demandes', 'public.demandes');
select essais.voit_rien('anon : lire les volontaires', 'public.volontaires');
select essais.voit_rien('anon : lire les coordinateurs', 'public.coordinateurs');
select essais.voit_rien('anon : lire la clé privée relais', 'public.cles_relais');
select essais.bloque('anon : déclencher une crise', $q$insert into public.crises(commune_id, titre, consigne) values ('00000000-0000-4000-8000-000000000001', 'Fausse', 'Évacuez')$q$);
select essais.bloque('anon : ajouter_commune', $q$select public.ajouter_commune('Pirate', 'pirate@essai.invalid')$q$);
reset role;

-- 2. Pirate avec une session anonyme gratuite
set role authenticated;
select essais.sous('33333333-3333-4333-8333-333333333333', 'aal1');
select essais.bloque('se déclarer coordinateur', $q$insert into public.coordinateurs values ('33333333-3333-4333-8333-333333333333', '00000000-0000-4000-8000-000000000001', 'Pirate')$q$);
select essais.bloque('déclencher une fausse crise', $q$insert into public.crises(commune_id, titre, consigne) values ('00000000-0000-4000-8000-000000000001', 'Fausse crise', 'Évacuez')$q$);
select essais.bloque('renommer la commune', $q$update public.communes set nom = 'Piraté'$q$);
select essais.bloque('changer le numéro SMS de la commune', $q$update public.communes set numero_sms = '0699999999'$q$);
select essais.bloque('publier une annonce relais', $q$update public.communes set annonce_relais = 'faux'$q$);
select essais.voit_rien('lire les demandes des autres', 'public.demandes');
select essais.bloque('modifier la demande d''un autre', $q$update public.demandes set position = 'piégé'$q$);
select essais.bloque('supprimer les demandes', $q$delete from public.demandes$q$);
select essais.voit_rien('lire les volontaires', 'public.volontaires');
select essais.bloque('modifier l''offre d''un autre', $q$update public.volontaires set ressources = '{}'$q$);
select essais.bloque('retirer la fiche d''un autre volontaire', $q$delete from public.volontaires$q$);
select essais.bloque('créer une clé relais pirate', $q$insert into public.cles_relais(commune_id, publique, privee) values ('00000000-0000-4000-8000-000000000001', '{}', '{}')$q$);
select essais.voit_rien('lire la clé privée relais', 'public.cles_relais');
select essais.bloque('envoyer une alerte à tous', $q$insert into public.notifications_push(commune_id, cle, titre, texte, lien) values ('00000000-0000-4000-8000-000000000001', 'x', 'Faux', 'Faux', '/')$q$);
select essais.bloque('écrire au journal', $q$insert into public.journal(commune_id, action) values ('00000000-0000-4000-8000-000000000001', 'faux')$q$);
select essais.bloque('créer une mission', $q$insert into public.missions(commune_id, titre, rendez_vous, lieu) values ('00000000-0000-4000-8000-000000000001', 'Piège', 'maintenant', 'chez moi')$q$);
select essais.bloque('écrire aux volontaires', $q$insert into public.messages_volontaires(commune_id, texte) values ('00000000-0000-4000-8000-000000000001', 'Venez chez moi')$q$);
select essais.bloque('ajouter_commune', $q$select public.ajouter_commune('Pirate', 'pirate@essai.invalid')$q$);
select essais.bloque('recevoir_relais en direct', $q$select public.recevoir_relais('00000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', '{}')$q$);
select essais.bloque('reprendre une demande relais avec un faux jeton', $q$do $$ begin if public.reprendre_demande_relais('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', gen_random_uuid()) then raise notice 'volée'; else raise exception 'refusé'; end if; end $$$q$);
select essais.voit_rien('lire les abonnements aux alertes', 'public.abonnements_push');
select essais.voit_rien('lire les entreprises conventionnées', 'public.entreprises_convention');
select essais.voit_rien('lire les bénévoles d''association', 'public.benevoles_association');
select essais.bloque('effacer les comptes inactifs', $q$select public.effacer_comptes_inactifs()$q$);
-- 3. Le vrai compte mairie, mot de passe volé mais sans le code de double authentification
select essais.sous('11111111-1111-4111-8111-111111111111', 'aal1');
select essais.bloque('mot de passe mairie volé : fausse crise', $q$insert into public.crises(commune_id, titre, consigne) values ('00000000-0000-4000-8000-000000000001', 'Fausse crise', 'Évacuez')$q$);
select essais.voit_rien('mot de passe mairie volé : lire les demandes', 'public.demandes');
select essais.voit_rien('mot de passe mairie volé : lire les volontaires', 'public.volontaires');
-- 4. Une mairie avec double authentification ne touche pas aux autres communes
select essais.sous('11111111-1111-4111-8111-111111111111', 'aal2');
select essais.bloque('mairie : crise dans une autre commune', $q$insert into public.crises(commune_id, titre, consigne) values ('00000000-0000-4000-8000-000000000002', 'Fausse crise', 'Évacuez')$q$);
reset role;

-- Contrôles finaux : la mairie légitime agit, la demande de la victime est intacte, l'auteur ne se falsifie pas
set role authenticated;
select essais.sous('11111111-1111-4111-8111-111111111111', 'aal2');
insert into public.crises(commune_id, titre, consigne) values ('00000000-0000-4000-8000-000000000001', 'Exercice', 'Restez chez vous');
select essais.sous('33333333-3333-4333-8333-333333333333', 'aal1');
insert into public.demandes(commune_id, reference, situation, position, auteur)
  values ('00000000-0000-4000-8000-000000000001', 'A-1', 'sinistre', 'x', '22222222-2222-4222-8222-222222222222');
-- Un volontaire retire sa propre fiche, et elle seule (0033)
insert into public.volontaires(auteur, commune_id, prenom) values ('33333333-3333-4333-8333-333333333333', '00000000-0000-4000-8000-000000000001', 'Test');
delete from public.volontaires;
reset role;
insert into essais.resultats select 'demande de la victime intacte', position = '12 rue fictive', position from public.demandes where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into essais.resultats select 'auteur d''une demande impossible à falsifier', auteur = '33333333-3333-4333-8333-333333333333', auteur::text from public.demandes where reference = 'A-1';

insert into essais.resultats select 'un volontaire retire sa fiche', count(*) = 0, count(*)::text from public.volontaires where auteur = '33333333-3333-4333-8333-333333333333';
insert into essais.resultats select 'les fiches des autres volontaires restent', count(*) > 0, count(*)::text from public.volontaires;

\o
\pset footer off
select case when ok then 'ok   ' else 'ÉCHEC' end as " ", test, detail from essais.resultats order by ok, test;
do $$
declare n int;
begin
  select count(*) into n from essais.resultats where not ok;
  if n > 0 then raise exception '% test(s) d''intrusion en échec', n; end if;
  if (select count(*) from essais.resultats) < 30 then raise exception 'tests d''intrusion incomplets'; end if;
end $$;
