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
1. Supabase → SQL Editor : lancer `supabase/migrations/0028_relais_telephones.sql`.
2. Edge Functions : déployer `recevoir-relais` (`supabase/functions/recevoir-relais/index.ts`), **Verify JWT activé**.
   Redéployer aussi `recevoir-sms` s'il est utilisé.
3. Ouvrir l'espace mairie une fois avec Internet, sur chaque ordinateur de la cellule : la clé de la commune y est créée ou copiée.
4. Chaque téléphone doit avoir ouvert vigiPop une fois avec Internet **après** l'étape 3 : il reçoit la clé publique.

Sans ces étapes, l'app et l'espace mairie fonctionnent comme avant.

## Usage pendant une coupure
**Habitant** : sa demande est enregistrée, l'app propose le SMS puis « Activer le relais Bluetooth ». Les voisins qui ont activé
le relais la transportent. Quand la mairie l'a reçue et que la réponse revient par le même chemin : « Demande transmise ».

**Agent** : Mon profil → « Relais sans réseau » → « Relier à l'ordinateur de la mairie ». Sur l'ordinateur : page « Sans réseau » →
« Relier un téléphone ». Garder les deux à quelques mètres. Si l'agent se déplace, il collecte les demandes des téléphones croisés
et les apporte en revenant : la liaison reprend seule.

**SMS** : l'agent partage le SMS reçu vers vigiPop, ou le colle sur l'ordinateur (`docs/SMS.md`). L'app ne lit jamais les SMS
toute seule : Google réserve cet accès aux applications de messagerie.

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
