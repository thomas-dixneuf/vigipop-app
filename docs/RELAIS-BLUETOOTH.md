# Relais entre téléphones et avec l'ordinateur de la mairie, sans Internet

Quand Internet est coupé, une demande d'aide passe de téléphone en téléphone (Bluetooth et Wi-Fi proches) jusqu'à :
- un téléphone qui a encore Internet : il la dépose sur le serveur ;
- ou l'ordinateur de la mairie, relié en Bluetooth au téléphone d'un agent, même sans Internet.

C'est une chance de plus, **sans garantie d'arrivée**. Le 112 et le SMS restent proposés avant.

## Qui peut s'en servir
| | Relais entre téléphones | Relier l'ordinateur de la mairie |
| --- | --- | --- |
| Android (application) | Oui | Oui |
| iPhone, iPad, app ouverte dans un navigateur | Non : rien n'est affiché | Non |
| Ordinateur de la mairie | | Chrome ou Edge, avec Bluetooth |

iPhone : Apple arrête le Bluetooth des apps en arrière-plan et ne relie pas facilement iPhone et Android. À étudier plus tard.

## Mise en service
1. Supabase → SQL Editor : lancer `0028_relais_telephones.sql` puis `0029_message_preparation.sql` (`supabase/migrations/`).
2. Edge Functions : déployer `recevoir-relais` (`supabase/functions/recevoir-relais/index.ts`), **Verify JWT activé**.
   Redéployer aussi `recevoir-sms` s'il est utilisé.
3. Ouvrir l'espace mairie une fois avec Internet, sur chaque ordinateur de la cellule : la clé de la commune y est créée ou copiée.
4. Chaque téléphone doit avoir ouvert vigiPop une fois avec Internet **après** l'étape 3 : il reçoit la clé publique.

Sans ces étapes, l'app et l'espace mairie fonctionnent comme avant.

## Avant une crise
Un relais découvert pendant la coupure arrive trop tard. L'app le propose donc au calme, sur Android :
- quatrième geste de « Se préparer » sur l'accueil, et un rappel par trimestre tant qu'il est éteint ;
- **message de la mairie** : Accueil de l'espace mairie, « Prévenir avant une crise ». Il part vers tous les habitants (notification et
  accueil de l'app, 3 jours), sans déclencher le mode crise. À envoyer dès la vigilance météo : sans courant, une antenne ne tient
  que de quelques dizaines de minutes à deux heures environ, selon les sources publiques.

## Téléphone de la mairie : SMS lus automatiquement
En option, pour une mairie qui veut recevoir les SMS même sans Internet : un téléphone Android avec sa carte SIM, posé et branché
près de l'ordinateur. Sans lui, les SMS passent par le numéro commun de vigiPop (`docs/SMS.md`).
1. Installer la version « passerelle » de vigiPop (hors Play Store, `vigipop-passerelle-mairie.apk` ; essai : `vigipop-passerelle-essai.apk`).
   Android 15 et plus : Réglages → Applications → vigiPop → ⋮ → « Autoriser les paramètres restreints » si la permission SMS est grisée.
2. Mon profil → « Relais sans réseau » → « Relier à l'ordinateur de la mairie », accepter Bluetooth et SMS.
3. Espace mairie, page « Sans réseau » : relier le téléphone et enregistrer son numéro. L'app des habitants y adresse ses SMS.

Le SMS écrit par vigiPop devient une fiche sur l'ordinateur, sans aucun geste d'un agent. S'il a Internet, le téléphone dépose aussi la
demande sur le serveur, sans doublon. Les SMS qui ne commencent pas par « VIGIPOP » sont ignorés : ni gardés, ni transmis.
L'app doit rester ouverte : un SMS reçu téléphone éteint ou app fermée n'est pas repris, il faut alors le partager ou le coller.
Google interdit cette lecture sur le Play Store (réservée aux messageries) : la permission n'est que dans `android/app/src/passerelle`.

## Usage pendant une coupure
**Habitant** : sa demande est enregistrée, l'app propose le SMS puis « Activer le relais Bluetooth ». Les voisins qui ont activé
le relais la transportent. Quand la mairie l'a reçue et que la réponse revient par le même chemin : « Demande transmise ».

**Agent** : Mon profil → « Relais sans réseau » → « Relier à l'ordinateur de la mairie ». Sur l'ordinateur : page « Sans réseau » →
« Relier un téléphone ». Garder les deux à quelques mètres. Si l'agent se déplace, il collecte les demandes des téléphones croisés
et les apporte en revenant : la liaison reprend seule.

**SMS** : lus seuls par le téléphone de la mairie (ci-dessus). En dépannage, un agent les partage vers vigiPop ou les colle sur l'ordinateur.

**Consigne** : pendant une coupure, la cellule peut la « faire passer » au téléphone relié. Elle n'atteint que les téléphones
croisés. Le mode crise ne peut pas être déclenché ni terminé sans Internet.

## Sécurité et RGPD
- Demande chiffrée pour la commune (ECDH P-256, HKDF, AES-GCM). Le téléphone qui transporte ne voit ni nom, ni adresse, ni numéro.
- Annonce de la mairie signée (ECDSA P-256) : une fausse consigne est ignorée. Les accusés de réception sont des empreintes.
- Un paquet vit 48 h, traverse 8 téléphones au plus ; un téléphone en garde 200. Le nom Bluetooth change à chaque démarrage.
- Éteint par défaut, actif seulement pendant une crise, une coupure ou avec l'écran du relais ouvert.
- Pas de doublon : même identifiant que l'envoi direct ; la version la plus récente gagne.
- À écrire dans la politique de confidentialité et le contrat avec la commune avant tout usage réel : transport chiffré par des tiers.
- **Renouveler la clé** (ordinateur volé, ancien agent) : `delete from public.cles_relais where commune_id = '…';`, puis se
  déconnecter et rouvrir l'espace mairie avec Internet sur chaque poste. Les demandes chiffrées avec l'ancienne clé sont perdues : jamais pendant une crise.

## Code
- `src/relais/` : paquets et chiffrement, moteur du relais, lecture des SMS, pont vers Android.
- `src/mairie/lienTelephone.ts`, `PanneauTelephone.tsx` : Web Bluetooth, déchiffrement, dépôt au retour d'Internet.
- `android/…/RelaisProchePlugin.java` (Google Nearby Connections), `LienMairie.java` (serveur Bluetooth LE), `RelaisService.java`
  (reste actif écran éteint, notification visible).
- `supabase/functions/recevoir-relais` : même format que `src/relais/paquets.ts`.

## À mesurer sur de vrais téléphones (pas encore fait)
Version d'essai : https://github.com/thomas-dixneuf/vigipop-app/releases/download/android-essai/vigipop-essai.apk
1. Deux Android, relais activé, mode avion puis Bluetooth et Wi-Fi rallumés. Temps avant « 1 téléphone vigiPop relié ».
2. S'éloigner : distance de perte en intérieur, puis dehors. Revenir : temps de reprise.
3. Écrans éteints 10 minutes : la demande passe-t-elle encore ?
4. Batterie après 1 heure de relais.
5. Un téléphone et l'ordinateur (Chrome), Internet coupé des deux côtés : une demande et un SMS partagé arrivent-ils ?

## Limites
- Il faut assez de téléphones vigiPop Android proches, relais activé. En zone peu dense, ou au début du projet, rien ne passera.
- Il faut de l'électricité ou de la batterie. Google Play Services est nécessaire (pas les Huawei récents).
- La réponse écrite de la mairie et son suivi ne reviennent pas par le relais : seulement « reçue ».
- Si l'app Android est fermée par l'utilisateur, le relais s'arrête.
- Un SMS a besoin d'une antenne qui fonctionne.

## Ce que dit la recherche
- **Essai réel, TU Darmstadt (2017, 125 participants, Wi-Fi « ad hoc » entre téléphones, https://arxiv.org/abs/1808.04684)** : la moitié des
  liaisons se font à moins de 25 m, 90 % à moins de 110 m ; pluie et murs réduisent la portée. Un message diffusé atteint en moyenne
  22 % des téléphones en une heure (69 % pour le meilleur). Trois voisins par téléphone en moyenne.
- **Simulation, université de Nottingham (île de Hachijojima, https://arxiv.org/abs/2601.00109)** : en 30 minutes, tout recopier livre
  environ 33 % des messages aux abris, contre 9 % en choisissant les porteurs d'après leur passé. Portée sous 20 m : rien n'arrive.

Conséquences : garder la recopie large et les 48 h de conservation ; ne jamais annoncer un délai ; placer un téléphone de la mairie
dans chaque lieu d'accueil et faire passer un agent dans les quartiers. Le relais complète le SMS et la radio, il ne les remplace pas.
