// Précisions demandées à l'habitant qui propose du matériel ou des compétences (29/12/2026, demande de Thomas).
// Les libellés sont enregistrés tels quels (volontaires.materiels et volontaires.competences, migration 0031) :
// ce qui est ajouté avec « Autre » se range dans la même liste. En renommer un laisse l'ancien chez ceux qui l'ont choisi.

export type TypePrecision = 'materiel' | 'competences'
export type Precisions = Record<TypePrecision, string[]>

export const precisionsVides: Precisions = { materiel: [], competences: [] }

export const LONGUEUR_PRECISION = 60
// Même limite que la base (migration 0031)
export const MAX_PRECISIONS = 40

export const listesPrecisions: Record<TypePrecision, { question: string; exemple: string; groupes: { titre: string; choix: string[] }[] }> = {
  materiel: {
    question: 'Quel matériel pouvez-vous prêter ?',
    exemple: 'Ex. : fendeuse à bois',
    groupes: [
      {
        titre: 'Eau et inondation',
        choix: ['Pompe vide-cave', 'Motopompe', 'Aspirateur à eau', 'Déshumidificateur', 'Sacs de sable', 'Bottes et gants'],
      },
      {
        titre: 'Électricité et éclairage',
        choix: ['Groupe électrogène', 'Batterie ou station électrique', 'Rallonges et enrouleurs', 'Lampes et projecteurs'],
      },
      {
        titre: 'Déblayer et réparer',
        choix: ['Pelles, pioches, seaux', 'Brouette ou diable', 'Outils de bricolage', 'Bâches et cordes', 'Échelle', 'Tronçonneuse', 'Nettoyeur haute pression', 'Remorque', 'Tracteur ou mini-pelle'],
      },
      {
        titre: 'Accueillir et dépanner',
        choix: ['Couvertures et duvets', 'Matelas et lits de camp', 'Tables et chaises', 'Tente ou barnum', 'Chauffage électrique', 'Vêtements', 'Matériel pour bébé', 'Fauteuil roulant ou béquilles', 'Talkies-walkies ou radio'],
      },
    ],
  },
  competences: {
    question: 'Quelles compétences avez-vous ?',
    exemple: 'Ex. : autre langue, autre métier',
    groupes: [
      {
        // Le PSC1 s'appelle PSC (Premiers secours citoyen) depuis l'arrêté du 15 juin 2024 ; les anciens diplômes restent valables
        titre: 'Secours et soins',
        choix: ['Premiers secours (PSC, ex-PSC1)', 'Secouriste du travail (SST)', 'Secouriste en équipe (PSE1, PSE2)', 'Sapeur-pompier, actif ou ancien', 'Médecin', 'Infirmier(e)', 'Aide-soignant(e)', 'Soutien psychologique'],
      },
      {
        titre: 'Technique',
        choix: ['Électricité', 'Plomberie', 'Maçonnerie', 'Charpente et couverture', 'Tronçonnage', 'Mécanique', 'Conduite d’engins', 'Permis poids lourd', 'Informatique', 'Radioamateur'],
      },
      {
        titre: 'Accompagner',
        choix: ['Garde d’enfants', 'Aide aux personnes âgées', 'Aide aux personnes handicapées', 'Cuisine pour un groupe', 'Soin des animaux', 'Aide aux démarches et papiers'],
      },
      {
        titre: 'Langues',
        choix: ['Langue des signes', 'Anglais', 'Allemand', 'Arabe', 'Espagnol', 'Portugais', 'Ukrainien'],
      },
    ],
  },
}

export const estTypePrecision = (id: string): id is TypePrecision => id === 'materiel' || id === 'competences'

// Pour comparer sans tenir compte des accents, des majuscules ni de la forme des apostrophes
export const sansAccents = (texte: string) =>
  texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase().trim()

// Ce qui est demandé et que l'autre a déclaré (même règle que materiels_communs, migration 0032)
export const materielsCommuns = (demandes: string[], declares: string[]) =>
  demandes.filter((d) => declares.some((x) => sansAccents(x) === sansAccents(d)))

const choixProposes = (type: TypePrecision) => listesPrecisions[type].groupes.flatMap((g) => g.choix)

// Ce que l'habitant a ajouté lui-même avec « Autre »
export const precisionsLibres = (type: TypePrecision, choisies: string[]) => choisies.filter((c) => !choixProposes(type).includes(c))

// Ajout par « Autre » : plusieurs réponses séparées par des virgules, sans doublon ;
// une réponse déjà proposée dans la liste y est simplement cochée
export function ajouterPrecisions(type: TypePrecision, choisies: string[], saisie: string): string[] {
  const resultat = [...choisies]
  for (const morceau of saisie.split(/[,;\n]/)) {
    const texte = morceau.replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_PRECISION)
    if (!texte || resultat.length >= MAX_PRECISIONS) continue
    if (resultat.some((r) => sansAccents(r) === sansAccents(texte))) continue
    resultat.push(choixProposes(type).find((c) => sansAccents(c) === sansAccents(texte)) ?? texte[0].toUpperCase() + texte.slice(1))
  }
  return resultat
}
