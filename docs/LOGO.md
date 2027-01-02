# Logos VigiPop

Choix de Thomas (19/12/2026) : **un seul logo partout**, le symbole « Deux voisins », seul ou complété par le nom
« VigiPop » écrit avec les lettres de l'ancien logo (jamais retapé dans une police). L'ancien logo empilé « vigi / Pop »
(`logo.png`, `logo-slogan.png`) n'est plus affiché dans l'app ; les fichiers restent pour un retour en arrière.

- **Symbole** : anneau blanc en haut à gauche (vigi), anneau bleu clair en forme de « p » en bas à droite (Pop),
  amande noire au croisement (le point de rencontre, et un œil pour la vigilance ; noire depuis le 19/12/2026, choix de Thomas), sur un carré Bleu VigiPop.
- **Quel logo où** : petit ou carré (icône de l'app, favicon, notifications, en-tête de l'accueil) → symbole seul ;
  place pour lire le nom (lancement, connexion, documents, affiches) → symbole au-dessus du nom (`logo-vertical`) ;
  bandeaux étroits (en-tête mairie, site) → symbole + nom sur une ligne (`logo-en-ligne`). Versions `-fonce` sur fond bleu,
  avec une ombre douce (`.logo-sur-bleu`) pour que le carré se détache.
- **Fichiers** : `public/logo-symbole.svg`, `public/logo-vertical(-fonce).svg`, `public/logo-en-ligne(-fonce).svg`, `public/logo-symbole-petit.svg` (traits épaissis sous 32 px), icônes web
  (`favicon.png`, `apple-touch-icon.png`, `icon-192/512.png`, `icon-maskable-512.png`), Android (`android/.../mipmap-*`),
  iOS (`AppIcon-512@2x.png`), sources Capacitor (`assets/icon-*.png`). Kit complet (SVG, variantes une couleur,
  version horizontale, règles d'usage) : dossier « logos/symbole-vigipop » des fichiers du projet.
- **« o » aligné** (choix de Thomas, 02/01/2027) : dans le nom, le haut du « o » de « Pop » s'aligne sur les autres
  minuscules, avec le même écart autour du « o » pour ne pas déformer le « P » et le « p ». Symbole et icônes inchangés.
  Fichiers d'avant : dossier « logos/ancien-logo-avant-2027-01-02 » des fichiers du projet.
- **Marge dans les icônes** (02/01/2027, remarque de Thomas sur Android) : le symbole occupe 66 % de la largeur visible
  de l'icône (62 % dans l'icône ronde), comme les autres applis. Icônes Android, iOS, web et sources Capacitor. Favicon et
  icône « maskable » inchangés. Avant / après : dossier « logos/icone-marge-2027-01-02 » des fichiers du projet.

## Revenir à l'ancien logo

Le changement tient en un seul commit. L’état d’avant est le commit `165f5e3` de main (16/12/2026).

1. Sur GitHub, ouvrir la PR « Nouveau logo : symbole Deux voisins » et cliquer sur **Revert**, puis fusionner la PR
   créée. Le site se remet à jour tout seul ; les applis Android/iOS reprennent l'ancienne icône à la construction
   suivante.
2. Ou en ligne de commande : `git checkout 165f5e3 -- public android/app/src/main/res ios/App/App/Assets.xcassets assets src/components/Logo.tsx`.

Sur les téléphones déjà installés, l'icône change à la prochaine mise à jour de l'app (PWA : à la réouverture).
