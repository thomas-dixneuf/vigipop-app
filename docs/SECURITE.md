# Sécurité de Vigipop

Audit du 18/12/2026. Principe : la sécurité ne repose jamais sur l'écran. C'est le serveur (Supabase,
règles RLS) qui décide qui lit et qui écrit. Une page cachée ou un bouton masqué ne protège rien.

## Ce qui est en place
- **Aucune clé secrète dans le dépôt ni dans l'app.** La seule clé de l'app est la clé « publishable »
  Supabase, publique par conception. Les secrets (clé de service, VAPID, Firebase, Apple, signature
  Android, FTP) vivent dans les coffres GitHub (Settings → Secrets) et Supabase (Edge Functions → Secrets).
- **RLS sur toutes les tables**, vérifiée à chaque PR (`verification.yml`). Droits de la mairie :
  `public.est_coordinateur()`. On devient coordinateur seulement par une ligne ajoutée à la main dans
  `coordinateurs` (Supabase → Table Editor), jamais depuis l'app.
- **Double authentification de l'espace mairie** (`src/mairie/DoubleAuthentification.tsx`,
  migration 0025) : après le mot de passe, un code à 6 chiffres d'une application d'authentification.
  Le serveur l'exige : `est_coordinateur()` est faux tant que la session n'est pas au niveau « aal2 ».
- **Limite anti-robot** (migration 0024) : 10 demandes d'aide par heure et par session au plus.
- **Fonctions internes fermées** (migration 0024) : les déclencheurs ne sont plus appelables de l'extérieur.
- **Fonction `envoyer-push`** : avec le secret `PUSH_CLE_WEBHOOK`, seule la base peut demander un envoi.
- **Mise en ligne OVH en SFTP** (chiffré) ; outils extérieurs des workflows figés sur une version précise.
- **GitHub** : détection des secrets et blocage à l'envoi activés.
- **Tests d'intrusion automatiques** (`supabase/tests/intrusion.sql`, 29/12/2026) : à chaque PR, sur une base vide,
  un pirate muni de la clé publique (sans session, puis avec une session anonyme) tente une trentaine d'attaques :
  se déclarer mairie, déclencher une fausse crise, lire ou modifier les demandes et les volontaires, lire la clé
  privée du relais, envoyer une alerte, écrire aux volontaires, appeler les fonctions internes. Puis le compte mairie
  avec un mot de passe volé sans le code, puis une mairie sur une autre commune. Une seule attaque qui passe fait
  échouer la PR. **Toute nouvelle table ou fonction sensible ajoute sa ligne dans ce fichier.**
- **Politique de sécurité du contenu** (CSP, `vite.config.ts`, 29/12/2026) : la page ne charge du code que depuis
  vigiPop et ne parle qu'à Supabase, au géocodeur IGN/BAN et aux tuiles OpenStreetMap. Un texte piégé ne peut
  ni exécuter de script, ni envoyer les données ailleurs. Nouveau service extérieur : l'ajouter à `connect-src`.
- **Dépendances** : `npm audit --omit=dev --audit-level=high` à chaque PR (ce qui est livré aux habitants).

## « /admin » et adresses devinées
Il n'existe aucune page d'administration à deviner. `…/vigipop-app/admin` répond 404 (GitHub) et `#/admin` renvoie à
l'accueil. L'espace mairie (`#/mairie`) est public, comme la porte d'une mairie : ouvrir la page ne donne rien, il faut
un compte inscrit dans `coordinateurs`, son mot de passe et le code de double authentification, et le serveur refuse
tout le reste même si quelqu'un modifie l'app ou appelle la base directement avec la clé publique. L'ajout d'une
commune ne se fait que depuis le tableau de bord Supabase (`ajouter_commune`, fermée à l'app).

## Leçons des applis « vibecodées » (veille du 29/12/2026)
| Cas réel | Cause | Chez vigiPop |
|---|---|---|
| Moltbook (janv. 2026), Lovable (CVE-2025-48757) | Base Supabase sans RLS, clé publique suffisante | RLS partout, vérifiée et attaquée à chaque PR |
| Tea (juil. 2025, plaintes en nom collectif) | Stockage de fichiers ouvert (pièces d'identité) | Aucun stockage de fichiers ; aucune pièce demandée |
| Base44 (juil. 2025) | Identifiant public suffisant pour s'inscrire en privé | Rôle mairie seulement par le serveur, avec 2FA |
| Enrichlead (mars 2025) | Clés secrètes dans le navigateur, pas de limite | Aucun secret côté app ; limites de débit |
| Replit / SaaStr (juil. 2025) | Agent IA qui efface la base de production | Claude n'écrit jamais en production sans accord ; migrations collées par Thomas ; sauvegardes Supabase |
| Ver npm Shai-Hulud (sept./nov. 2025) | Paquet piégé qui vole les secrets | `npm ci` sur fichier figé, audit à chaque PR, Dependabot (à activer) |
| McHire (2025) | Mot de passe par défaut, accès par numéro | Aucun compte par défaut ; identifiants aléatoires ; 2FA mairie |

## Mise en place (dans cet ordre)
1. Fusionner la PR, attendre la mise en ligne.
2. Coller `supabase/migrations/0024_securite.sql` dans Supabase → SQL Editor → Run.
3. Chaque coordinateur se connecte à l'espace mairie et scanne le QR code (une seule fois).
4. Seulement ensuite : coller `0025_mairie_double_authentification.sql`.
5. Notifications : ajouter d'abord l'en-tête `x-vigipop-cle` au webhook `envoi_push` (docs/NOTIFICATIONS.md,
   étape 5), puis créer le secret `PUSH_CLE_WEBHOOK` avec la même valeur, puis recoller le code de
   `supabase/functions/envoyer-push/index.ts` → Deploy. Dans cet ordre, aucune alerte n'est perdue.
6. OVH : activer le SFTP (espace client → Hébergements → FTP-SSH) avant la prochaine mise en ligne OVH.

## Donner accès à une commune (migration 0026)
Pas d'espace admin sur Internet : le tableau de bord Supabase, protégé par la double authentification de
Thomas, sert d'espace admin. Les fonctions ci-dessous ne s'appellent que depuis SQL Editor.
1. Authentication → Users → **Invite user** : e-mail de l'agent de la mairie.
2. SQL Editor : `select public.ajouter_commune('Cholet', 'agent@cholet.fr', 'Prénom Nom');`
   (crée la commune si elle n'existe pas, rattache le compte, écrit au journal).
3. À sa première connexion, l'agent scanne son QR code.
Retirer un accès : `select public.retirer_acces('agent@cholet.fr');`

## Téléphone du coordinateur perdu
D'abord, sans nous : à la première connexion, l'agent imprime la **clé de secours** (QR code + clé) et la range au
coffre de la mairie ; il peut aussi scanner le même QR code avec le téléphone d'un second agent. Avec cette feuille,
il réinstalle le code sur un autre téléphone, même la nuit. Conseil : au moins deux comptes par commune
(`ajouter_commune` accepte plusieurs agents pour la même commune).
Sans clé de secours : Supabase → Authentication → Users → le compte → supprimer son facteur MFA. À la connexion
suivante, il scanne un nouveau QR code (et imprime sa clé de secours).

## Mot de passe oublié
Lien « Mot de passe oublié ? » sur la connexion mairie : code à 6 chiffres par e-mail (même modèle d'e-mail que les
habitants, `docs/CONNEXION.md`), puis le code de l'application d'authentification, puis un nouveau mot de passe
(10 caractères ou plus). Le code e-mail seul ne suffit jamais : la double authentification reste exigée. Coordinateur bloqué après la migration 0025 : recoller la fonction
`est_coordinateur` de `0001_init.sql` (retour à l'ancien comportement).

## Copie sur l'ordinateur de la mairie
Pour rester utilisable pendant une coupure, l'espace mairie garde sur l'ordinateur les demandes, les volontaires et les
partenaires de la commune (noms, numéros, adresses), non chiffrés. Pendant une coupure, une session déjà ouverte suffit
pour les lire, sans nouveau code. Protections : effacement à la déconnexion et après 30 jours, rien n'est envoyé sans
session valide (double authentification). À demander à la commune : session de l'ordinateur verrouillée par mot de passe,
disque chiffré (BitLocker), pas d'ordinateur partagé. À citer dans le contrat RGPD avec la commune.
Détails : `docs/MAIRIE-SANS-RESEAU.md`.

## Ordinateur de la mairie perdu ou volé
« Se déconnecter » ne ferme que l'ordinateur utilisé, pour ne pas couper les autres postes en pleine crise. Pour fermer les autres :
1. Espace mairie → **Paramètres** → **Déconnecter les autres ordinateurs** (ceux du même compte).
2. Changer le mot de passe (« Mot de passe oublié ? »).
3. Renouveler la clé du relais (`docs/RELAIS-BLUETOOTH.md`).

Limites : un poste encore ouvert peut garder l'accès jusqu'à une heure (durée du jeton Supabase par défaut), et la copie locale déjà
enregistrée n'est pas effacée à distance. D'où l'importance du disque chiffré et de la session verrouillée.

## Relais entre téléphones
Une demande relayée est chiffrée pour la commune : les téléphones qui la transportent ne peuvent pas la lire. La clé privée de
la commune est dans la table `cles_relais` (cellule de crise seulement, double authentification) et sur les ordinateurs de la
cellule, avec la copie locale : même protection à demander. Ordinateur volé : renouveler la clé (`docs/RELAIS-BLUETOOTH.md`).
La version « passerelle » peut lire les SMS : à installer seulement sur un téléphone de la mairie réservé à cet usage, jamais sur un
téléphone personnel. Elle ne garde et ne transmet que les SMS commençant par « VIGIPOP ». Un SMS n'est pas chiffré, et son numéro
d'expéditeur peut être imité : la mairie rappelle avant d'envoyer quelqu'un.

## À faire hors du code (Thomas)
- Double authentification sur Google (Gmail), GitHub, Supabase, Firebase, Apple, OVH, WordPress.
- Gestionnaire de mots de passe, un mot de passe long et différent par service.
- GitHub : protéger `main` (Settings → Branches), activer Dependabot (Settings → Code security).
- Supabase : supprimer la fonction d'exemple `smooth-worker` (Edge Functions).
- Supabase : sauvegardes actives et une restauration essayée une fois (ce qui a manqué à SaaStr).
- Ne pas héberger l'app sur le même hébergement que le WordPress (un WordPress piraté réécrirait l'app).

## Plus tard
- Contrôle anti-robot invisible (Cloudflare Turnstile) sur les sessions anonymes : clé à créer chez Cloudflare,
  à activer en même temps dans Supabase (Authentication → Attack Protection) et dans l'app.
- Test d'intrusion par un professionnel avant de vraies données d'habitants.
