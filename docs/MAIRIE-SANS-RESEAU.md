# Espace mairie pendant une coupure de réseau

L'espace mairie reste utilisable sur un ordinateur où il a déjà été ouvert et connecté. Il travaille alors sur une
copie locale et met de côté ce qui doit partir vers le serveur. Il ne « marche » pas entièrement sans réseau : les
demandes envoyées par Internet attendent, et la plupart des habitants ne sont pas prévenus tant que le réseau n'est pas
revenu. L'écran le dit. Des demandes peuvent arriver autrement : par le téléphone de la mairie relié en Bluetooth (relais et SMS lus automatiquement), ou en
collant un SMS (`docs/RELAIS-BLUETOOTH.md`).

## Avant une crise
1. Installer l'espace mairie (`…/vigipop-app/mairie/`) sur l'ordinateur de la cellule, et s'y connecter une fois avec le réseau.
2. Le laisser ouvert, ou l'ouvrir de temps en temps : la copie se rafraîchit toute seule, elle est gardée 30 jours.
3. Verrouiller la session de l'ordinateur en le quittant : la copie contient des noms et des numéros.

## Ce qui est possible
| | Gestes |
| --- | --- |
| Tout de suite | Recevoir les demandes et les SMS d'aide par le téléphone de la mairie, ou coller un SMS ; lire les demandes, les aidants, les lieux, le journal et le bilan ; appeler ; imprimer ; exporter |
| Envoyé tout seul au retour | Suivi d'une demande, lieu ouvert, fermé ou supprimé, bénévoles, entreprises, zones, risques, rayon des visiteurs, clôture d'une mission |
| À relire avant l'envoi | Message à un habitant, mission, message aux volontaires, consigne : leur texte a pu vieillir pendant la coupure |
| Impossible | Déclencher ou terminer la crise, proposer un foyer, un transport ou du matériel, ajouter un lieu, importer un GeoJSON, se connecter |

La même liste est dans l'app : page « Sans réseau » (`#/mairie/sans-reseau`), dans le menu pendant une coupure ou tant
que des gestes attendent, et toute l'année par un lien dans Paramètres. Un bouton « réseau nécessaire » est bloqué, une
petite horloge signale un geste qui partira plus tard.

## Comment ça marche (`src/mairie/`)
- `horsLigne.ts` : état du réseau, file des gestes, envoi. **Toute écriture de l'espace mairie passe par `envoyer()`.**
  Une nouvelle fonction qui écrit directement au serveur serait perdue pendant une coupure.
- `copies.ts` : lecture et préchargement du réseau d'entraide et des bilans. `cache.ts` : copies datées dans le navigateur.
- `SansReseau.tsx` : bandeau, marque « pas encore envoyé », page des possibilités.
- La coupure est jugée sur les réponses du serveur, pas seulement sur le Wi-Fi (box allumée mais Internet coupé).
- **Deux postes** : un geste garde la valeur vue avant la coupure. Si la fiche a changé entre-temps, rien n'est écrasé :
  la cellule voit le nouvel état et choisit d'envoyer ou d'abandonner.
- **Session** : sans réseau, une session déjà ouverte sur l'ordinateur suffit pour lire la copie locale. Le serveur
  redemande une session valide, avec la double authentification, avant d'accepter le moindre envoi.
- **Déconnexion** : elle ne ferme que l'ordinateur utilisé (les autres postes du compte restent ouverts) ; elle efface la copie et les gestes en attente, après confirmation s'il en reste.

## Essayer
Démo (`…/vigipop-app/demo-mairie/`) : bouton « Simuler une coupure (démo) » en haut de l'écran.

## Limites
- Un ordinateur jamais connecté, ou déconnecté avant la coupure, ne peut rien ouvrir.
- L'ordinateur a besoin d'électricité, et les appels d'une ligne téléphonique qui fonctionne.
- Les envois partent quand l'espace mairie est ouvert.
- Une demande faite par téléphone ou à l'accueil se note sur papier. En dépannage, « Coller un SMS » accepte un texte tapé à la main.
