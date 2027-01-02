// Historique des catastrophes naturelles reconnues par l'État, embarqué dans l'app (scripts/risques-communes.py) :
// il s’affiche même si Géorisques est en panne. Seul le nom tapé part au géocodeur officiel (IGN), pour trouver la commune.

export type TypeEvenement = 'inondation' | 'terrain' | 'secheresse' | 'tempete' | 'neige' | 'avalanche' | 'divers'
export type Historique = { total: number; types: { type: TypeEvenement; nombre: number; derniere: number }[]; jusqu: string }

export const nomsEvenements: Record<TypeEvenement, string> = {
  inondation: 'Inondation',
  terrain: 'Mouvement de terrain',
  secheresse: 'Sécheresse (maisons fissurées)',
  tempete: 'Tempête ou cyclone',
  neige: 'Grêle ou neige',
  avalanche: 'Avalanche',
  divers: 'Autre événement',
}

type Fichier = { jusqu: string; communes: Record<string, [string, number, [TypeEvenement, number, number][]]> }

// Commune absente du fichier : aucune reconnaissance depuis 1982 (total à 0). Erreur : fichier illisible.
export async function historiqueCommune(code: string): Promise<Historique> {
  const departement = code.startsWith('97') ? code.slice(0, 3) : code.slice(0, 2)
  const reponse = await fetch(`${import.meta.env.BASE_URL}risques/${departement}.json`)
  if (!reponse.ok) throw new Error('historique illisible')
  const fichier = (await reponse.json()) as Fichier
  const commune = fichier.communes[code]
  return {
    total: commune?.[1] ?? 0,
    types: (commune?.[2] ?? []).map(([type, nombre, derniere]) => ({ type, nombre, derniere })),
    jusqu: fichier.jusqu,
  }
}
