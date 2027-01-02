import type { LieuServeur, MissionServeur, ZoneRisqueServeur, ZoneServeur } from '../services/serveur'

// Données de démonstration, commune inventée « Rivebelle » : tout est fictif tant que la phase RGPD n'est pas validée.
// Ne jamais remplacer par de vraies données d'habitants dans ce prototype.

export const commune = 'Rivebelle'

export const risques = ['Inondation', 'Tempête', 'Feu de forêt']

// Lieux de démonstration, au même format que ceux du serveur
// Numéro SMS de la cellule de crise en mode démo : tranche réservée aux œuvres de fiction (ARCEP)
export const numeroSmsDemo = '0639980000'

// Coordonnées fictives autour du centre de la commune démo
export const centreCommune: [number, number] = [47.0585, -0.88]

export const lieuxDemo: LieuServeur[] = [
  { id: 'gymnase', type: 'accueil', nom: 'Gymnase des Prés', details: 'ouvert 24 h/24 · repas chauds', distance: '1,2 km', places: 80, ouvert: true, adresse: '4 rue des Prés, Rivebelle', lat: 47.0612, lng: -0.8745 },
  { id: 'salle', type: 'accueil', nom: 'Salle des fêtes', details: 'lits de camp', distance: '2,4 km', places: 40, ouvert: false, adresse: '12 rue Saint-Jean, Rivebelle', lat: 47.0538, lng: -0.8871 },
  { id: 'eau', type: 'eau', nom: 'Place du Marché', details: 'eau potable en bouteilles', distance: '800 m', places: null, ouvert: true, adresse: 'Place du Marché, Rivebelle', lat: 47.0605, lng: -0.8815 },
  { id: 'soins', type: 'soins', nom: 'Poste de secours', details: 'Croix-Rouge · premiers soins', distance: '1,5 km', places: null, ouvert: true, adresse: '8 rue de la Gare, Rivebelle', lat: 47.0634, lng: -0.8856 },
]

// Zone à éviter fictive (bord de rivière inondé), affichée en mode crise de démo
export const zonesDemo: ZoneServeur[] = [
  {
    id: 'zone-demo',
    nom: 'Quartier Bord de Rive inondé',
    consigne: 'Ne pas circuler, même à pied : courant fort.',
    points: [
      [47.0569, -0.8838],
      [47.0592, -0.8829],
      [47.0601, -0.8771],
      [47.0583, -0.8752],
      [47.0561, -0.8786],
    ],
  },
]

// Zone inondable fictive, comme la mairie la reprendrait du TIM : visible en veille comme en crise
export const zonesRisqueDemo: ZoneRisqueServeur[] = [
  {
    id: 'risque-demo',
    risque: 'Inondation',
    nom: 'Zone inondable de la Rive',
    consigne: "En cas d'alerte crue, montez à l'étage et ne prenez pas votre voiture.",
    source: 'Document des risques de la commune (fictif)',
    points: [
      [47.0552, -0.8862],
      [47.0590, -0.8851],
      [47.0612, -0.8790],
      [47.0596, -0.8735],
      [47.0570, -0.8728],
      [47.0548, -0.8780],
    ],
  },
]

// Géolocalisation (mode démo) : une seconde commune VigiPop fictive, pour montrer ce qui change
// quand on visite une autre ville. Rayon en km autour du centre.
export const rayonCommuneDemo = 6

export type CommuneDemo = {
  id: string
  nom: string
  centre: [number, number]
  rayonKm: number
  risques: string[]
  lieux: LieuServeur[]
}

export const communesDemo: CommuneDemo[] = [
  {
    id: 'demo-voisine',
    nom: 'Hautepierre',
    centre: [47.4736, -0.5541],
    rayonKm: 8,
    risques: ['Crue', 'Tempête'],
    lieux: [
      { id: 'voisine-accueil', type: 'accueil', nom: 'Palais des sports', details: 'ouvert 24 h/24', distance: '900 m', places: 120, ouvert: true, adresse: '1 avenue du Stade, Hautepierre', lat: 47.4762, lng: -0.5498 },
      { id: 'voisine-soins', type: 'soins', nom: 'Poste de secours du centre', details: 'premiers soins', distance: '1,1 km', places: null, ouvert: true, adresse: '3 place de la Mairie, Hautepierre', lat: 47.4711, lng: -0.5587 },
    ],
  },
]

// Étapes du bouton « Simuler un déplacement » : chez soi, ville voisine abonnée, zone sans VigiPop
export const positionsDemo: { libelle: string; position: [number, number] }[] = [
  { libelle: 'chez moi', position: centreCommune },
  { libelle: 'Hautepierre', position: communesDemo[0].centre },
  { libelle: 'une ville sans VigiPop', position: [46.58, 0.34] },
]

// Hébergement solidaire chez l'habitant : un nombre, jamais d'adresse privée
export const hebergementsSolidairesDemo = 3

// Entraide de la commune (démo) : nombres agrégés, jamais de nom
export const voisinsPretsDemo = 142
export const bilanCriseDemo = { titre: 'Crue de la Rive', demandes_aidees: 58, aidants: 34 }

export const libelleLieu: Record<LieuServeur['type'], string> = {
  accueil: "Centre d'accueil",
  eau: "Distribution d'eau",
  soins: 'Secours',
  autre: "Point d'aide",
}

export const situations = [
  { id: 'sinistre', label: 'Sinistré(e), en sécurité' },
  { id: 'bloque', label: 'Bloqué(e) chez moi' },
  { id: 'evac', label: "Besoin d'évacuation" },
  { id: 'blesse', label: 'Blessé(e)' },
] as const

export const besoins = [
  { id: 'heb', label: 'Hébergement' },
  { id: 'eau', label: 'Eau & repas' },
  { id: 'med', label: 'Médicaments' },
  { id: 'transport', label: 'Transport' },
  { id: 'materiel', label: 'Matériel' },
] as const

export type SituationId = (typeof situations)[number]['id']
export type BesoinId = (typeof besoins)[number]['id']

export const ressources = [
  { id: 'heb', label: 'Hébergement temporaire', detail: "chambre d'amis, canapé-lit" },
  { id: 'vehicule', label: 'Véhicule', detail: 'voiture, utilitaire' },
  { id: 'materiel', label: 'Matériel', detail: 'pompe, groupe électrogène, bâches' },
  // La main-d'œuvre fait partie des offres des volontaires (choix du 22/10/2026)
  { id: 'mainoeuvre', label: "Main-d'œuvre", detail: 'déblayer, porter, nettoyer' },
  { id: 'competences', label: 'Compétences', detail: 'secourisme, soins, langues' },
  { id: 'temps', label: 'Temps disponible', detail: 'prendre des nouvelles, garder des enfants' },
] as const

export type RessourceId = (typeof ressources)[number]['id']

// Rien de coché d'office : chacun choisit ce qu'il peut vraiment apporter
export const ressourcesParDefaut: RessourceId[] = []

// Missions de démonstration : chaque volontaire ne voit que celles de ses catégories d'aide
export const missionsDemo: MissionServeur[] = [
  {
    id: 'demo-vehicule',
    titre: "Distribution d'eau aux habitants du quartier Bord de Rive",
    coordinateur: 'Nicolas',
    rendez_vous: '15:00',
    duree: '2 h',
    equipe: '4 volontaires',
    nature: 'collective',
    places: 4,
    ressource: 'Véhicule',
    categorie: 'vehicule',
    lieu: 'Salle des fêtes',
    consignes: "N'entrez jamais dans une zone inondée. Gilet fourni sur place. Suivez uniquement les consignes du coordinateur.",
  },
  {
    id: 'demo-mainoeuvre',
    titre: 'Déblayer la cour de l’école des Prés',
    coordinateur: 'Nicolas',
    rendez_vous: '16:30',
    duree: '3 h',
    equipe: '6 volontaires',
    nature: 'collective',
    places: 6,
    ressource: "Main-d'œuvre",
    categorie: 'mainoeuvre',
    lieu: 'École des Prés',
    consignes: 'Gants et bottes obligatoires. Ne touchez à aucun câble électrique.',
  },
]
