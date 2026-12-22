// Copie locale du tableau de bord : si le réseau de la mairie tombe, la cellule de crise
// garde sous les yeux la dernière liste reçue (et peut l'imprimer).
// Données personnelles : effacées à la déconnexion du coordinateur, et au bout de 30 jours sans connexion.

const PREFIXE = 'vigipop-mairie-'
const DUREE_MAX_MS = 30 * 24 * 3600 * 1000

export type Copie<T> = { a: string; valeur: T }

// sansLimite : les gestes en attente d'envoi ne sont jamais effacés en silence
export function lireCache<T>(cle: string, sansLimite = false): Copie<T> | null {
  try {
    const brut = localStorage.getItem(PREFIXE + cle)
    if (!brut) return null
    const copie = JSON.parse(brut) as Copie<T>
    if (!sansLimite && Date.now() - Date.parse(copie.a) > DUREE_MAX_MS) {
      localStorage.removeItem(PREFIXE + cle)
      return null
    }
    return copie
  } catch {
    return null
  }
}

// Vrai si la copie est bien enregistrée (faux : stockage plein ou indisponible)
export function ecrireCache<T>(cle: string, valeur: T): boolean {
  try {
    localStorage.setItem(PREFIXE + cle, JSON.stringify({ a: new Date().toISOString(), valeur }))
    return true
  } catch {
    return false
  }
}

export function effacerCacheMairie() {
  try {
    for (const cle of Object.keys(localStorage)) if (cle.startsWith(PREFIXE)) localStorage.removeItem(cle)
  } catch {
    // Rien à effacer
  }
}
