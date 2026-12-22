import { serveurMairie as serveur, type CriseServeur, type DemandeServeur } from '../services/serveur.ts'
import type { Volontaire } from './aidants.ts'
import { lireCache } from './cache.ts'
import { rafraichirCopie } from './horsLigne.ts'

// Pages qui lisent leurs propres données : leur copie est préparée d'avance, tant que le réseau marche,
// pour s'ouvrir pendant une coupure même si personne ne les avait consultées.

export type Inscrit = Volontaire & { disponible?: boolean }
export type MessageVolontaires = { id: string; texte: string; categorie: string; created_at: string }
export type ReseauLu = { inscrits: Inscrit[]; messages: MessageVolontaires[] | null }

export async function chargerReseau(communeId: string): Promise<ReseauLu | null> {
  const [v, m] = await Promise.all([
    serveur!.from('volontaires').select('*').eq('commune_id', communeId),
    serveur!.from('messages_volontaires').select('*').eq('commune_id', communeId).order('created_at', { ascending: false }).limit(10),
  ])
  if (v.error) return null
  return {
    inscrits: ((v.data as Inscrit[] | null) ?? []).filter((x) => x.ressources.length > 0),
    // Table absente tant que la migration 0027 n'est pas lancée
    messages: m.error ? null : ((m.data as MessageVolontaires[] | null) ?? []),
  }
}

export type CriseBilan = CriseServeur & { terminee_a: string | null }
// Seulement ce qui sert à compter : la copie du bilan ne contient ni nom, ni numéro, ni adresse
type DemandeComptee = Pick<DemandeServeur, 'situation' | 'besoins' | 'personnes' | 'personne_vulnerable' | 'statut'>
export type Statistiques = {
  demandes: DemandeComptee[]
  delais: number[]
  missions: number
  hebergements: number
  entraides: number
}

export async function chargerCrises(communeId: string): Promise<CriseBilan[] | null> {
  const { data, error } = await serveur!
    .from('crises')
    .select('id, titre, consigne, active, declenchee_a, terminee_a')
    .eq('commune_id', communeId)
    .order('declenchee_a', { ascending: false })
    .limit(10)
  return error ? null : ((data as CriseBilan[] | null) ?? [])
}

export async function chargerBilan(communeId: string, crise: CriseBilan): Promise<Statistiques | null> {
  const debut = crise.declenchee_a
  const fin = crise.terminee_a ?? new Date().toISOString()
  const [demandes, journal, hebergements, entraides] = await Promise.all([
    // Toutes les demandes traitées pendant la crise, y compris celles arrivées juste avant son déclenchement
    serveur!.from('demandes').select('*').eq('commune_id', communeId).gte('updated_at', debut).lte('created_at', fin),
    serveur!.from('journal').select('action, details, created_at').eq('commune_id', communeId).gte('created_at', debut).lte('created_at', fin).limit(5000),
    serveur!.from('hebergements').select('statut, created_at').eq('commune_id', communeId).gte('created_at', debut).lte('created_at', fin),
    serveur!.from('entraides').select('statut, created_at').eq('commune_id', communeId).gte('created_at', debut).lte('created_at', fin),
  ])
  if (demandes.error || journal.error) return null
  const liste = (demandes.data as DemandeServeur[] | null) ?? []
  const evenements = (journal.data as { action: string; details: Record<string, string>; created_at: string }[] | null) ?? []
  // Délai de prise en charge : du dépôt de la demande à son premier passage « prise en charge »
  const premierePrise = new Map<string, string>()
  for (const e of [...evenements].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (e.action === 'statut_demande' && e.details.vers !== 'transmise' && !premierePrise.has(e.details.demande)) {
      premierePrise.set(e.details.demande, e.created_at)
    }
  }
  const acceptes = (lignes: unknown) => ((lignes as { statut: string }[] | null) ?? []).filter((h) => h.statut === 'acceptee').length
  return {
    demandes: liste.map(({ situation, besoins, personnes, personne_vulnerable, statut }) => ({ situation, besoins, personnes, personne_vulnerable, statut })),
    delais: liste.flatMap((d) => {
      const prise = premierePrise.get(d.reference)
      return prise ? [(Date.parse(prise) - Date.parse(d.created_at)) / 60000] : []
    }),
    missions: evenements.filter((e) => e.action === 'mission_creee').length,
    hebergements: acceptes(hebergements.data),
    entraides: acceptes(entraides.data),
  }
}

export const cleReseau = (communeId: string) => `reseau-${communeId}`
export const cleCrises = (communeId: string) => `crises-${communeId}`
export const cleBilan = (criseId: string) => `bilan-${criseId}`

export async function prechargerCopies(communeId: string) {
  await rafraichirCopie(cleReseau(communeId), () => chargerReseau(communeId))
  const crises = await rafraichirCopie(cleCrises(communeId), () => chargerCrises(communeId))
  for (const c of crises?.valeur ?? []) {
    // Une crise terminée ne change plus : son bilan n'est lu qu'une fois
    if (!c.active && lireCache(cleBilan(c.id))) continue
    await rafraichirCopie(cleBilan(c.id), () => chargerBilan(communeId, c))
  }
}
