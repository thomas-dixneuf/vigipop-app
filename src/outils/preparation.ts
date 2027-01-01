import { useState } from 'react'

// « Se préparer », ouvert sans compte : tout reste sur ce téléphone, rien n'est envoyé à VigiPop ni à une mairie.
const CLE = 'vigipop_preparation'

export type Preparation = {
  // Commune choisie (code INSEE) pour afficher son historique
  commune: { code: string; nom: string } | null
  personnes: number
  rendezVous: string
  refuge: string
  contactNom: string
  contactTelephone: string
  // Identifiants des objets du kit déjà prêts
  kit: string[]
}

const vide: Preparation = { commune: null, personnes: 1, rendezVous: '', refuge: '', contactNom: '', contactTelephone: '', kit: [] }

// Liste officielle : https://www.ecologie.gouv.fr/dossiers/comprendre-risques-naturels-sen-proteger/preparer-son-kit-durgence-72-h
export const kitUrgence: { id: string; nom: string }[] = [
  { id: 'eau', nom: 'Eau potable' },
  { id: 'nourriture', nom: 'Nourriture qui se garde et se mange sans cuisson' },
  { id: 'medicaments', nom: 'Médicaments' },
  { id: 'secours', nom: 'Trousse de premiers secours' },
  { id: 'papiers', nom: 'Photocopies des papiers d’identité' },
  { id: 'argent', nom: 'Argent liquide' },
  { id: 'cles', nom: 'Double des clés' },
  { id: 'lampe', nom: 'Lampe de poche' },
  { id: 'radio', nom: 'Radio à piles et piles de rechange' },
  { id: 'chargeur', nom: 'Chargeur de téléphone' },
  { id: 'vetements', nom: 'Vêtements chauds' },
  { id: 'couteau', nom: 'Couteau de poche ou ouvre-boîte' },
  { id: 'bougies', nom: 'Bougies et allumettes ou briquet' },
  { id: 'lunettes', nom: 'Lunettes de secours' },
  { id: 'jeux', nom: 'Jeux pour s’occuper' },
]

export const litresEau = (personnes: number) => personnes * 6

function lire(): Preparation {
  try {
    return { ...vide, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }
  } catch {
    return vide
  }
}

export function effacerPreparation() {
  try {
    localStorage.removeItem(CLE)
  } catch {
    // Stockage indisponible : rien n'a été gardé
  }
}

export function usePreparation() {
  const [preparation, setPreparation] = useState(lire)
  const modifier = (modifs: Partial<Preparation>) => {
    const suivante = { ...lire(), ...modifs }
    setPreparation(suivante)
    try {
      localStorage.setItem(CLE, JSON.stringify(suivante))
    } catch {
      // Stockage plein ou refusé : le plan reste affiché tant que l'écran est ouvert
    }
  }
  const effacer = () => {
    effacerPreparation()
    setPreparation(vide)
  }
  return { preparation, modifier, effacer }
}

// Étapes du plan : trois réponses courtes, puis le kit complet
export function etapesPlan(p: Preparation) {
  const faites = [p.rendezVous, p.refuge, p.contactTelephone].filter((t) => t.trim()).length + (p.kit.length === kitUrgence.length ? 1 : 0)
  return { faites, total: 4 }
}
