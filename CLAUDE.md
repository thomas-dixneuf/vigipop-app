# VigiPop — consignes pour Claude Code

VigiPop est une startup à impact social : identification, localisation et assistance des
personnes sinistrées lors de catastrophes. Cette app est la partie citoyenne. Elle complète
les secours et l'alerte officielle (FR-Alert), elle ne les remplace jamais.

## Règles produit (non négociables)
- **Données fictives uniquement** dans ce prototype (`src/data/fictif.ts`). Jamais de vraies
  données d'habitants avant la validation RGPD.
- **Le 112 reste visible** sur tout le parcours sinistré.
- Deux états : **veille** (préparation) et **crise** (déclenchée par la mairie). La barre de
  navigation reste identique dans les deux.
- **Entraide au cœur** (06/12/2026, choix de Thomas) : « l'entraide de vos habitants, organisée par votre commune ».
  Onglet **Entraide** dans la barre (Accueil, Entraide, Carte, Mon profil), compteur « N voisins prêts à aider »
  (`voisins_prets`, migration 0023, aucun chiffre sous 10), offres envoyées à la mairie dès la veille (disponible = faux),
  « Ce que je peux offrir » proposé après l'inscription, gestes sûrs en attendant une mission, merci et bilan après la crise
  (`bilan_derniere_crise`, aucun chiffre sous 3 aidants). Jamais de place de marché entre particuliers : la mairie reste
  le client et celle qui organise.
- Un signalement ne doit **jamais être bloqué** par la connexion, le réseau ou le GPS :
  saisie d'adresse en secours, envoi différé hors ligne.
- Connexion sans mot de passe par un **code à 6 chiffres reçu par e-mail** (choix de Thomas, 20/11/2026,
  `docs/CONNEXION.md`). Le numéro de mobile reste demandé pour être rappelé par la mairie (non vérifié).
  Le SMS est un réglage caché (`VITE_CONNEXION_PAR=sms`) : rien ne doit parler de connexion par SMS dans l'app tant
  qu'il n'est pas activé. Google / Apple : prévus ensuite.
- **Se préparer, sans compte et partout en France** (01/01/2027, choix de Thomas) : `#/preparer` (catastrophes naturelles déjà reconnues
  dans la commune, `public/risques/`, refait par `scripts/risques-communes.py`) et `#/preparer/plan` (points de rendez-vous, proche à
  prévenir, sac pour 3 jours). Tout reste sur le téléphone et s'efface à la déconnexion. Toujours citer la source et la date, ne jamais
  écrire qu'une commune est « sans risque ». Le compte reste exigé pour proposer son aide.
- **Le reste de l'app, sans compte, n'est accessible qu'en mode crise** (`src/components/AccesProtege.tsx`) :
  signalement, consignes, lieux ouverts. Se proposer comme volontaire exige toujours un compte.
  Le 112 reste affiché sur l'écran de lancement, avec ou sans compte. Exception : la **carte**
  (`#/carte`) est consultable sans compte à tout moment, pour repérer les secours avant une crise.
- **Compte express** : sans compte, la demande d'aide propose prénom, nom de famille (migration 0019) et numéro de
  rappel, « fortement conseillés » mais jamais bloquants. Ces informations pré-remplissent l'inscription proposée
  après l'envoi ; le compte créé reste lié à la même demande.
- **Carte** : fond OpenStreetMap (Leaflet), adresses officielles via la Base Adresse Nationale,
  « Itinéraire » ouvre Google Maps. Jamais d'adresse privée (hébergement chez l'habitant) sur
  la carte des habitants : seulement un nombre de foyers. Le serveur propose automatiquement le
  foyer le plus proche (répartition automatique désactivable par la mairie, migration 0018), l'hébergeur accepte ou
  refuse, puis la personne sinistrée voit l'offre et peut la décliner : le foyer suivant lui est proposé (jamais deux
  fois le même). La mairie supervise et peut réattribuer.
  En crise, « Mes trajets » au-dessus de la carte : foyer qui m'héberge (après accord), mission acceptée, personne que je
  transporte ou à qui j'apporte du matériel, chacun avec son itinéraire (`src/outils/mesTrajets.ts`).
  Zones à éviter (zones touchées le jour J) tracées par la mairie, en rouge plein. Zones exposées aux risques connus (TIM fourni par la
  commune, DICRIM) : tracées ou importées en GeoJSON par la mairie, permanentes, en pointillés bleu nuit ; en crise elles s'estompent et une légende distingue « zone touchée aujourd'hui » de « zone exposée connue ».
- **Blessé(e) ou évacuation** (espace mairie) : bandeau « les secours d'abord » avec « Appeler le 112 » sur la demande ;
  jamais de volontaire habitant proposé, seulement la Protection civile en renfort une fois les secours prévenus.
- **Suivi d'une demande** (mairie) : chaque fiche montre ses étapes (Reçue, En cours, Aide organisée, Close), ce que
  l'habitant voit, le temps d'attente ; après chaque geste une phrase dit ce qui a changé et la demande reste à l'écran.
  « Clore » demande la raison. Nouvelle demande : nombre dans l'onglet du navigateur et son (coupable). Position GPS
  affichée en adresse la plus proche (recherche inverse IGN/BAN). Connexion mairie : « Mot de passe oublié ? » (code
  e-mail puis double authentification) et clé de secours imprimable à l'inscription de la double authentification.
- **Missions ciblées** : une mission a un type d'aide ; un volontaire ne reçoit que celles des
  types qu'il propose. Après un refus, la suivante de ses types lui est proposée. L'hébergement
  ne passe jamais par une mission (mise en relation dédiée). La cellule ajoute à une mission des bénévoles de la
  Protection civile (migration 0021) ; les entreprises conventionnées ne font jamais de mission, elles prêtent du matériel.
  Quand la cellule agit sur une demande eau ou médicaments, la mission est créée automatiquement (liée à la demande,
  sans l'adresse de l'habitant, donnée par téléphone au volontaire qui accepte).
- **Précisions des offres** (migration 0031, 29/12/2026, demande de Thomas) : « Matériel » et « Compétences » demandent lesquels
  (`src/data/precisions.ts`, propositions puis « Autre »), jamais bloquant. La mairie les lit et les cherche (« pompe », « infirmier »),
  toujours marquées « déclaré par l'habitant, non vérifié ». La demande d'aide dit aussi quel matériel
  il faut (même liste, migration 0032, jamais bloquant, aussi par SMS et relais). Dire PSC (Premiers secours citoyen), l'ancien PSC1.
- **Offre envoyée à sa seule mairie** (01/01/2027, migration 0033) : si la commune du compte n'utilise pas VigiPop, l'offre, le nom et le
  numéro restent sur le téléphone (`rattacheA`, `src/outils/commune.ts`) et une fiche déjà envoyée est retirée. L'app le dit à l'habitant.
- **Qui peut aider** : une seule liste mélangée (volontaires, Protection civile, entreprises pour le matériel), étiquetée
  par sorte, les libres et les plus proches d'abord. Les entreprises ne répondent qu'au besoin « Matériel ». En crise, la page
  « Demandes et aidants » a trois onglets numérotés (18/12/2026) : 1. Demandes (pleine largeur), 2. Qui peut aider (avec
  « Besoins à couvrir », qui dit pour chaque besoin par qui et comment il est réglé.
- **Types d'aide** (mairie) : repris du formulaire « J'ai besoin d'aide » (Secours blessé/évacuation, Bloqué(e) chez soi,
  Hébergement, Eau & repas, Médicaments, Transport, Matériel), étiquettes en bleus de la charte, orange seulement pour Secours (`.mairie-type--*`, 18/12/2026), filtre au-dessus
  des demandes et étiquettes sur chaque demande.
- **Paires automatiques** : besoin « Transport » → volontaire avec véhicule, « Matériel » → volontaire
  qui a **déclaré ce matériel** (0032 : celui qui en a le plus, puis le plus proche ; non précisé ou déclaré par personne :
  aucune sollicitation au hasard, la mairie choisit), proposés au plus proche disponible (table `entraides`, une sollicitation
  à la fois par volontaire). Coordonnées échangées seulement après l'accord. Les autres besoins (eau, médicaments,
  animaux) passent par le tableau « Besoins et volontaires » de la mairie, qui crée une mission ciblée.
- **Notifications** : centre de notifications dans l'app, alertes du téléphone, push app fermée
  (`docs/NOTIFICATIONS.md`). Applications Android/iOS : push natif (Firebase / Apple, migration 0022) avec un
  message **anonyme** seulement (« Nouvelle alerte de votre commune »), jamais le contenu de l'alerte. Clé privée VAPID uniquement dans les secrets Supabase, jamais dans
  le dépôt ni dans une conversation. Complète FR-Alert, ne le remplace jamais.
- **SMS** : SMS de secours reçus dans le tableau de bord (`recevoir-sms`, migration 0013, sans doublon
  avec l'app). Connexion par SMS possible plus tard seulement (`docs/SMS.md`).
- **RGPD** : suppression de compte par l'habitant, effacement automatique chaque nuit (migration 0014),
  déconnexion qui ne garde que les informations publiques ; « Mon foyer » reste sur le téléphone.
- **Comptes inactifs** (migration 0016) : l'inactivité se juge sur l'**ouverture de l'app** (signalée une fois par jour,
  `etat_compte`), jamais sur les connexions. 3 ans sans ouverture → rappel J-30 puis J-7 (notification + SMS, file
  `sms_a_envoyer`), puis effacement ; jamais sans rappel réellement parti, ni pendant une crise de sa commune, ni avec une
  demande en cours. Au retour,
  message « votre compte a été effacé » et recréation pré-remplie. La demande d'aide n'exige jamais de compte.
- **Géolocalisation** (migration 0015) : avec l'accord de l'habitant (désactivé par défaut), l'app affiche les services
  de la commune VigiPop où il se trouve (`commune_a_proximite`, centre et rayon réglés par la mairie). La position sert
  au calcul et n'est **jamais enregistrée**. Une demande en cours reste suivie par sa commune (pas de bascule) ; les
  missions et l'abonnement aux alertes restent sur sa commune. Hors couverture : « cette ville n'utilise pas encore
  VigiPop », le 112 reste affiché. Les **statistiques de passage** sont un accord séparé, facultatif, jamais coché
  d'office : rien n'est collecté ni revendu tant que le cadre (agrégation, seuils, avis CNIL) n'est pas validé.
- **Adresses vérifiées** : toute saisie de commune ou d'adresse passe par `ChampAdresse` (liste du géocodeur officiel
  IGN/BAN ; sans réponse, liste embarquée `src/data/adressesEmbarquees.ts`). Inscription, profil, foyer, hébergement et
  mairie exigent un choix dans la liste ; le signalement accepte le texte tapé (jamais bloquant). L'inscription demande
  aussi le **pays** (`src/data/pays.ts`, France par défaut) : hors de France, la commune est tapée librement et le
  numéro accepte l'indicatif du pays (`ChampPaysCommune`).
- **Localisation proposée au lancement** (une fois, refusable avec « Plus tard », jamais en mode crise sans compte).
- **Espace mairie en pages** (`#/mairie/...`), menu simple, sans texte sous les liens : à quoi sert chaque lien s'affiche dans une bulle au survol ou au clavier (19/12/2026) : Accueil
  (en crise, « À faire maintenant » : un geste par ligne, avec son bouton) ; Demandes et aidants (`#/mairie/renforts`,
  en crise trois onglets : 1. Demandes, étapes Nouvelles, En cours, Terminées, sans bouton « Prendre
  en charge » : la demande passe en cours au nom du membre de la cellule dès qu'il agit, migration 0020 ; sous chaque
  demande, « Qui peut aider ? » ; 2. Qui peut aider : besoins à couvrir + liste unique ; 3. Missions (actions collectives,
  aide à une personne, mises en relation) ; hors crise, page « Demandes » seulement s'il en reste une ouverte) ;
  Réseau d'entraide (`#/mairie/reseau`, toute l'année, onglets Habitants volontaires, Protection civile, Entreprises :
  plus de page « Renforts » séparée, choix de Thomas 18/12/2026) ; Lieux d'accueil ;
  Journal et bilan ; tout en bas du menu, « Paramètres » (risques du DICRIM, qui deviennent les modèles d'alerte de crise, visiteurs géolocalisés ; réglage technique des notifications replié, pour l'équipe VigiPop). Hors crise, l'Accueil sert aussi à tracer ou importer les zones exposées.
  En crise, un bandeau rouge pleine largeur « Crise en cours depuis HH:MM » sous l'en-tête, « À faire maintenant » en panneau blanc à filet Bleu VigiPop. À la première connexion, la mairie renseigne d'abord les risques de sa commune ; elle peut passer
  l'étape (« Je ne les connais pas encore ») : rappel permanent sur l'Accueil et écran de nouveau proposé chaque semaine. **Hors crise**, seules les infos de la
  mairie s'affichent (Demandes d'aide absente du menu ; une demande reçue hors crise s'annonce sur l'Accueil). Le nom de la commune vient du compte
  (pas de renommage) ; son centre est trouvé automatiquement. Pas de sigle sans explication (TIM → « zones exposées »).
- **Réseau d'entraide** (mairie, `#/mairie/reseau`, migration 0027, 18/12/2026) : tous ceux qui peuvent aider, en trois
  onglets (Habitants volontaires, Protection civile, Entreprises). Premier onglet : toute l'année, les volontaires inscrits
  (offres de veille comprises), ce qu'ils proposent, par secteur autour du centre (Centre, Nord, Est, Sud, Ouest), les
  manques en phrases, le lien de l'app à partager, et « Écrire aux volontaires » (`messages_volontaires`, tous ou un type
  d'aide, alerte sur le téléphone et bloc « Message de votre mairie » dans l'onglet Entraide).
- **Deux sortes de missions** (migration 0027, `missions.nature`) : **action collective** (un endroit, une heure, N volontaires
  recherchés, jauge « 3 sur 8 ») et **aide à une personne** (un habitant précis, souvent liée à une demande, jamais son adresse :
  la mairie la donne par téléphone). Rangées à part dans l'onglet Missions ; l'app du volontaire affiche la sorte.
- **Partenaires** (migration 0017, mairie seule) : entreprises sous convention (matériel, SIRET, fin de convention ;
  solliciter → matériel engagé → rendu) et bénévoles d'association type réserve communale / Protection civile
  (compétences ; mobiliser → fin de mission). Chaque changement de statut passe au journal.
- **Mairie hors ligne** (22/12/2026, `docs/MAIRIE-SANS-RESEAU.md`) : l'espace mairie s'ouvre et se lit sans réseau sur un ordinateur
  déjà connecté (copie locale, 30 jours, effacée à la déconnexion). **Toute écriture passe par `envoyer()`** (`src/mairie/horsLigne.ts`) :
  gestes gardés puis envoyés au retour ; messages, missions et consigne à relire avant l'envoi ; jamais d'écrasement du travail d'un autre poste.
  L'écran montre toujours ce qui est possible, en attente ou bloqué (`data-reseau`, page `#/mairie/sans-reseau`) et ce que l'habitant ne voit
  pas encore. Ne jamais écrire « 100 % sans réseau ». Impression et export des demandes, bilan de crise sans donnée nominative.
- **Relais sans Internet** (22/12/2026, `docs/RELAIS-BLUETOOTH.md`, migration 0028) : téléphones Android qui se passent les demandes
  par Bluetooth (choix de l'habitant, éteint par défaut), jusqu'à un téléphone qui a Internet ou à l'ordinateur de la mairie relié
  au téléphone d'un agent. Demandes **chiffrées** pour la commune, annonces de la mairie **signées** : ne jamais relayer en clair.
  Format des paquets en double (`src/relais/paquets.ts` et `supabase/functions/recevoir-relais`) : modifier les deux ensemble.
  **Avant la crise** (migration 0029) : relais proposé dans « Se préparer », message de la mairie à tous les habitants (« Prévenir avant une crise »).
  **SMS traités par VigiPop, pas par les agents** (Thomas, 22/12) : **numéro unique VigiPop** pour toutes les communes
  (`VITE_SMS_CELLULE`, code de la commune dans le SMS, migration 0030) ; en option, téléphone de la mairie (`communes.numero_sms`) en version « passerelle » (`android/app/src/passerelle`, jamais sur le Play Store). Permission SMS interdite dans l'app des habitants.
  Le plugin Android ne fait que transporter. Toujours dire « sans garantie d'arrivée » ; iPhone et navigateur : rien n'est affiché.
- **Textes** : jamais « jour J » (Thomas, 22/12/2026) : « en cas de crise » ou « le moment venu ». VigiPop agit (il montre, propose, prévient) et la mairie organise. Écriture inclusive dans les questionnaires habitants (« Blessé(e) », « Sinistré(e) »). Pas de besoin
  « Animaux » dans la demande d'aide. « Je suis en sécurité » peut être annulé (avec confirmation).
- Accessibilité : zones tactiles ≥ 44 px, vrais `<button>` et `<a>`, contrastes AA.

## Charte
**Nom** : la marque s'écrit **VigiPop**, V et P majuscules (choix de Thomas, 01/01/2027, remplace « vigiPop » du 13/12/2026), comme sur le site, dans tous les textes de l'app, de
l'espace mairie et des notifications (identifiants techniques inchangés : `vigipop-demo`, `vigipop_*`…).
**Cohérence app / mairie / site** (20/12/2026) : surtitres sans capitales (13 px, gras, Bleu VigiPop) ; choix en cours
(puce, onglet de page, filtre) en Bleu VigiPop, le noir restant au repère du menu ou de la barre ; aucune couleur hors
charte sur les cartes (zones exposées en bleu clair à bord pointillé Bleu profond, demandes en orange, « vous êtes ici » en noir).
Variables dans `src/index.css`. Le **Bleu VigiPop** `#1B5B78` est la couleur dominante de la marque (choix de Thomas, 19/12/2026 :
« la couleur dominante qui fait la DA ») : écran de lancement en plein bleu, en-têtes (accueil, espace mairie, site), boutons
principaux, blocs forts (`.bloc--nuit`). **Bleu profond** `#12384A` (`--bleu-nuit`) pour le texte fort, **Bleu clair** `#B0DDE6` en accent
(boutons secondaires, consignes, entraide), beaucoup de **blanc** et de bleus doux (`--bleu-voile`, `--bleu-doux`). Le **noir**
`#0A0C0E` (`--noir`) : la même touche dans l'app et l'espace mairie, par cohérence (demande de Thomas, 19/12) : les titres, et le
repère « vous êtes ici » (onglet actif de la barre de l'app, lien actif du menu mairie), et l'amande du symbole (choix de Thomas, 19/12) ; jamais en aplat ni en grand bloc (essayés le 19/12 : « on a perdu la couleur dominante », « un énorme carré noir qui complexifie la
lisibilité »). Pas de rose ni
d'autre couleur vive (refusés par Thomas : « on perd la DA »). L'**orange** (`--urgence`) est réservé aux
gestes urgents ; le **rouge** (`--danger`) au 112 et au repère « Crise en cours » de l'accueil en crise ; le **bleu clair** (`--consigne`, #B0DDE6) aux consignes de crise (plus d'ambre, choix de Thomas, 04/12/2026) ; pas de violet. Polices embarquées (`@fontsource`) :
**Outfit** 600 pour les titres (choix de Thomas 19/12/2026 : même police sur le site, l'app et l'espace mairie), **Plus Jakarta Sans** pour le texte.
Socle commun site / app / mairie (19/12/2026) : mêmes couleurs, Bleu VigiPop dominant, même orange et même rouge, bouton principal
Bleu VigiPop à texte blanc (blanc à texte Bleu profond sur fond bleu), bouton secondaire bleu clair, arrondis 14 px (boutons).
Chaque support garde son ambiance (photos du site, anneaux de l'app, mairie sobre).
Motif : les **anneaux** du point du « i » (`src/components/Ondes.tsx`), animés doucement, jamais derrière un paragraphe
ni en mode crise (seule la pulsation reste) ; animations coupées si l'utilisateur limite les animations.
**Un seul logo partout** (choix de Thomas, 19/12/2026) : le symbole « Deux voisins », seul ou complété par le nom écrit avec les
lettres de l'ancien logo, jamais retapé dans une police. Fichiers dans `public/` : `logo-symbole.svg` / `logo-symbole-petit.svg`
(symbole seul : icône, favicon, notifications, en-tête de l'accueil), `logo-en-ligne(-fonce).svg` (symbole + nom en ligne : bandeaux,
en-tête mairie), `logo-vertical(-fonce).svg` (symbole au-dessus du nom : lancement, connexion). `-fonce` = sur fond bleu. L'ancien logo
empilé (`logo.png`, `logo-slogan.png`) n'est plus affiché nulle part. `Logo.tsx` fournit les trois. Règles et retour en arrière : `docs/LOGO.md`.

## Maquettes de référence
- DA d'origine : https://claude.ai/artifact/Br6dZo449UJ3GGEw1iem4a
- Accents urgence (référence actuelle) : https://claude.ai/artifact/LYHinyv5K2VnWhE7x8tyHv

## Serveur
- Supabase (UE). Schéma et droits : `supabase/migrations/` ; mise en place : `docs/SUPABASE.md`.
- Toute nouvelle table : RLS activée, droits par commune via `public.est_coordinateur()`.
- Sécurité (`docs/SECURITE.md`) : espace mairie avec double authentification exigée par le serveur (migration 0025,
  `est_coordinateur()` demande une session « aal2 ») ; jamais de secret dans le dépôt ; toute fonction SECURITY DEFINER
  nouvelle : `revoke execute ... from public, anon` puis droits au strict nécessaire.
- Côté app : `src/services/serveur.ts` ; sans variables d'environnement, mode démo local.
- Démonstration hors ligne avec l'espace mairie : `VITE_SERVEUR_LOCAL=1` (faux serveur dans le navigateur,
  `src/services/serveurLocal.ts`, données fictives). Sans `VITE_VUE` : habitant et mairie côte à côte
  (`src/presentation/`) ; `VITE_VUE=mairie` : espace mairie seul (compte `mairie@demo.vigipop.fr` / `demo`).
- Espace mairie : `src/mairie/` (route `#/mairie`). Application installable sur ordinateur (`npm run build:mairie`,
  publiée avec l'app) : `mairie/` (serveur réel) et `demo-mairie/` (données fictives, hors ligne). Fichier à
  double-cliquer sans Internet : `npm run fichier:mairie` → `vigipop-mairie-hors-ligne.html`.

## Code
- React + TypeScript + Vite, PWA via `vite-plugin-pwa`, `HashRouter`.
- Applications Android et iOS : coque Capacitor (`android/`, `ios/`, `docs/APPLIS-NATIVES.md`), construites par le
  workflow « Applications Android et iOS ». Ne pas y mettre de logique : tout reste dans l'app web.
- Windows : pas de `.exe`. L'app web s'installe depuis le site (bouton « Installer l'app sur cet appareil »,
  `src/outils/installation.ts`) ; Microsoft Store via PWABuilder (`docs/WINDOWS.md`).
- Nommage et textes en français. Un écran par fichier dans `src/screens/`.
- Avant de livrer : `npm run build` et `npm run lint` doivent passer.
