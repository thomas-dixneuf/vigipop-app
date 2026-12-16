# Logos vigiPop

Choix de Thomas (16/12/2026) : on garde le logo empilé « vigi / Pop » et on ajoute le symbole « Deux voisins » pour les
petites tailles.

- **Symbole** : anneau blanc en haut à gauche (vigi), anneau bleu clair en forme de « p » en bas à droite (Pop),
  amande bleu profond au croisement (le point de rencontre, et un œil pour la vigilance).
- **Quel logo où** : petit ou carré (icône de l'app, favicon, notifications, en-têtes de moins de 64 px) → symbole ;
  place pour lire le nom (lancement, connexion, documents, affiches) → logo empilé. Bandeaux étroits → symbole + nom sur
  une ligne. Jamais les deux côte à côte.
- **Fichiers** : `public/logo-symbole.svg`, `public/logo-symbole-petit.svg` (traits épaissis sous 32 px), icônes web
  (`favicon.png`, `apple-touch-icon.png`, `icon-192/512.png`, `icon-maskable-512.png`), Android (`android/.../mipmap-*`),
  iOS (`AppIcon-512@2x.png`), sources Capacitor (`assets/icon-*.png`). Kit complet (SVG, variantes une couleur,
  version horizontale, règles d'usage) : dossier « logos/symbole-vigipop » des fichiers du projet.

## Revenir à l'ancien logo

Le changement tient en un seul commit. L'état d'avant est marqué par l'étiquette git `logo-avant-symbole`.

1. Sur GitHub, ouvrir la PR « Nouveau logo : symbole Deux voisins » et cliquer sur **Revert**, puis fusionner la PR
   créée. Le site se remet à jour tout seul ; les applis Android/iOS reprennent l'ancienne icône à la construction
   suivante.
2. Ou en ligne de commande : `git checkout logo-avant-symbole -- public android/app/src/main/res ios/App/App/Assets.xcassets assets src/components/Logo.tsx`.

Sur les téléphones déjà installés, l'icône change à la prochaine mise à jour de l'app (PWA : à la réouverture).
