// Rivebelle, commune inventée de la démonstration. Son plan est dessiné par scripts/carte-rivebelle.mjs :
// une mairie qui s'entraîne ne voit ainsi les rues d'aucune vraie ville, et la carte marche sans Internet.
// Mêmes limites que dans le script.
const SUD = 47.0345
const NORD = 47.0825
const OUEST = -0.92
const EST = -0.84

export const limitesRivebelle: [[number, number], [number, number]] = [
  [SUD, OUEST],
  [NORD, EST],
]
export const planRivebelle = './carte-rivebelle.svg'

// Démonstration seulement : sur le vrai serveur, ces coordonnées désignent une vraie ville
const demonstration = import.meta.env.VITE_SERVEUR_LOCAL === '1' || !import.meta.env.VITE_SUPABASE_URL

export const dansRivebelle = (lat: number, lng: number) => demonstration && lat > SUD && lat < NORD && lng > OUEST && lng < EST

// Repères du plan, pour donner un nom de lieu à un point de la carte
const quartiers: [nom: string, lat: number, lng: number][] = [
  ['Place du Marché', 47.0605, -0.8808],
  ['Les Prés', 47.0655, -0.8712],
  ['La Gare', 47.0648, -0.8905],
  ['Bord de Rive', 47.0588, -0.8768],
  ['Quai de la Rive', 47.0572, -0.8865],
  ['Saint-Jean', 47.0519, -0.8862],
  ['Le Moulin', 47.053, -0.8716],
]

export function lieuRivebelle(lat: number, lng: number) {
  const distance = (q: (typeof quartiers)[number]) => Math.hypot(q[1] - lat, (q[2] - lng) * 0.68)
  return `${[...quartiers].sort((a, b) => distance(a) - distance(b))[0][0]}, Rivebelle`
}
