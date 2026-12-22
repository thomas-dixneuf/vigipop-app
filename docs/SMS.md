# SMS de secours et code de connexion par SMS

Deux usages, une même passerelle SMS :

1. **SMS de secours** : quand Internet ne passe pas, l'app propose d'envoyer la demande par SMS
   (message pré-rédigé). Ces SMS arrivent dans le tableau de bord mairie avec l'étiquette
   « Reçue par SMS ».
2. **Code de connexion** : l'habitant reçoit un code à 6 chiffres pour se connecter, sans mot de
   passe (section 2).

Sans passerelle, rien ne casse : le SMS de secours part vers le numéro choisi (ou vers le
téléphone de la cellule de crise), et la connexion reste en mode démo.

## 1. Recevoir les SMS de secours dans le tableau de bord

**Un numéro unique vigiPop pour toutes les communes** (choix de Thomas, 22/12/2026). Le SMS écrit par l'app contient le nom de la
commune et un code (fin de son identifiant) : vigiPop remet la demande à la bonne mairie, qui n'a rien à installer.
En option, une mairie qui veut tenir sans Internet ajoute son propre téléphone : son numéro passe alors avant le numéro commun.

### Choisir la passerelle
Il faut un **numéro capable de recevoir des SMS** et de les transmettre à une adresse web
(« webhook »). Twilio fonctionne directement (champs `From` et `Body`). Toute passerelle qui
envoie du JSON `{ "from": "...", "text": "..." }` fonctionne aussi (OVH, Brevo… à vérifier selon
l'offre). Coût : un numéro mobile virtuel coûte quelques euros par mois, plus quelques centimes
par SMS reçu (à vérifier sur le devis de la passerelle choisie).

### Mise en place
1. Lancer `supabase/migrations/0030_numero_sms_unique.sql` dans **SQL Editor** (0013 est déjà en service).
2. **Edge Functions → Secrets** : ajouter `SMS_CLE_WEBHOOK`, une longue chaîne aléatoire
   (par exemple 40 caractères). **Ne jamais la mettre dans le dépôt ni dans une conversation.**
3. **Edge Functions → Deploy a new function → Via Editor** : nom `recevoir-sms`, coller
   `supabase/functions/recevoir-sms/index.ts`, **Deploy function**. Puis dans la fonction,
   désactiver **Verify JWT** : la passerelle n'a pas de compte Supabase, c'est la clé dans
   l'adresse qui protège.
4. Dans la passerelle, régler l'adresse appelée à chaque SMS reçu :

   ```
   https://<projet>.supabase.co/functions/v1/recevoir-sms?cle=<SMS_CLE_WEBHOOK>
   ```

   Numéro réservé à une seule commune : ajouter `&commune=<id de la commune>` (**Table Editor → communes**).
5. Mettre le numéro de la passerelle dans `.env.production` : `VITE_SMS_CELLULE=06…`.
   C'est vers ce numéro que l'app propose d'envoyer le SMS de secours.

### Ce qui se passe
- SMS pré-rédigé par l'app : référence, situation, besoins, nombre de personnes, lieu et prénom
  sont relus automatiquement.
- Commune non reconnue (SMS écrit à la main, sans code) : le SMS n'est remis à aucune mairie. Il est gardé 30 jours dans la table
  `sms_non_attribues`, que l'équipe vigiPop doit surveiller pendant une crise. **Personne n'est prévenu automatiquement.**
- SMS libre reçu sur un numéro réservé à une commune : la demande est créée avec le texte complet, une référence
  `SMS-xxxx` et le numéro de l'expéditeur. La mairie lit le message et rappelle.
- Si le numéro commun tombe en panne, toutes les communes sont touchées : à prévoir avec l'opérateur choisi.
- Pas de doublon : si l'app réussit ensuite à envoyer la même demande (même référence, moins
  de 48 h), elle remplace la demande SMS en gardant ce que la mairie a déjà fait (statut,
  réponse). Un SMS reçu après la demande de l'app est seulement noté dans le journal.

### Si l'ordinateur de la mairie n'a pas Internet
La passerelle ci-dessus a besoin d'Internet des deux côtés. Sans Internet, l'habitant envoie son SMS à un vrai mobile de la
mairie (numéro réglé dans l'espace mairie, page « Sans réseau », ou `VITE_SMS_CELLULE`). vigiPop le traite seul :
- téléphone Android de la mairie avec la version « passerelle », relié en Bluetooth : le SMS devient une fiche sans aucun geste ;
- avec l'app normale : « Partager » le SMS, choisir vigiPop, « Transmettre » ;
- sinon : page « Sans réseau », « En collant un SMS reçu ».
La demande part sur le serveur au retour d'Internet, sans doublon. Détails : `docs/RELAIS-BLUETOOTH.md`.
Le SMS a besoin d'une antenne qui fonctionne : il ne remplace ni le 112, ni le relais entre téléphones.

## 2. Code de connexion par SMS (désactivé : la connexion se fait par e-mail)

Choix de Thomas (20/11/2026) : la connexion se fait par un code reçu **par e-mail** (gratuit,
`docs/CONNEXION.md`). Le SMS reste possible plus tard sans refaire l'app : régler la passerelle
ci-dessous, puis `VITE_CONNEXION_PAR=sms` **et** `VITE_CONNEXION_SMS=1` dans `.env.production`.
Le champ e-mail disparaît alors et le numéro de mobile devient l'identifiant.

Supabase envoie lui-même le code (« OTP ») par la passerelle choisie.

1. **Authentication → Sign In / Providers → Phone** : activer, choisir le fournisseur SMS
   (Twilio, MessageBird, Vonage, Textlocal…) et renseigner ses identifiants **dans Supabase
   seulement**.
2. Dans **SMS message**, garder `{{ .Code }}` dans le texte, par exemple :
   `Vigipop : votre code de connexion est {{ .Code }}. Il expire dans 10 minutes.`
3. Dans `.env.production`, ajouter `VITE_CONNEXION_PAR=sms` et `VITE_CONNEXION_SMS=1`.

Tant que `VITE_CONNEXION_SMS` n'est pas à `1`, l'app garde la connexion de démonstration
(n'importe quel code à 6 chiffres passe) : pratique pour les rendez-vous en mairie.

Le compte créé par SMS reste lié aux demandes déjà envoyées depuis ce téléphone : la session
anonyme est rattachée au numéro, elle n'est pas remplacée.

## 3. Rappels avant effacement d'un compte inactif

La migration `0016_comptes_inactifs.sql` écrit dans la table `sms_a_envoyer` les rappels envoyés 30 puis 7 jours
avant l'effacement d'un compte resté 3 ans sans ouverture de l'app. Tant qu'aucune passerelle ne lit cette table
(clé de service, colonne `envoye_a` à remplir après l'envoi), seuls les abonnés aux notifications sont prévenus.
Un compte n'est **jamais effacé sans rappel réellement parti** : sans notification ni SMS marqué envoyé, il est
gardé. Brancher la passerelle avant la mise en service réelle. Les lignes sont effacées après 30 jours.

