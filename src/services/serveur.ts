import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { creerServeurLocal } from './serveurLocal.ts'

// Serveur commun app citoyenne ↔ tableau de bord mairie (Supabase, hébergé en UE).
// Sans ces variables, l'app reste en mode démo local (bouton « Démo » pour la crise).
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Clé publique : « publishable » (nouveau nom chez Supabase) ou « anon » (ancien nom)
const cleAnon = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

// Démonstration hors ligne (VITE_SERVEUR_LOCAL=1, sans Supabase) : un faux serveur dans le navigateur
// relie l'app habitant et l'espace mairie ouverts sur le même ordinateur. Données fictives uniquement.
const local = !(url && cleAnon) && import.meta.env.VITE_SERVEUR_LOCAL === '1'
export const serveurLocal = local

export const serveur: SupabaseClient | null = url && cleAnon ? createClient(url, cleAnon) : local ? creerServeurLocal('habitant') : null

// Espace mairie : même serveur, mais sa propre session en démonstration locale
export const serveurMairie: SupabaseClient | null = local ? creerServeurLocal('mairie') : serveur

// Commune de démonstration créée par supabase/migrations/0001_init.sql
export const COMMUNE_ID = (import.meta.env.VITE_COMMUNE_ID as string | undefined) ?? '00000000-0000-4000-8000-000000000001'

export type StatutDemande = 'transmise' | 'prise_en_charge' | 'aide_organisee' | 'close'

export type CriseServeur = {
  id: string
  titre: string
  consigne: string
  active: boolean
  declenchee_a: string
}

export type LieuServeur = {
  id: string
  type: 'accueil' | 'eau' | 'soins' | 'autre'
  nom: string
  details: string
  distance: string
  places: number | null
  ouvert: boolean
  adresse: string
  lat: number | null
  lng: number | null
}

export type ZoneServeur = {
  id: string
  nom: string
  consigne: string
  points: [number, number][]
}

// Zone exposée à un risque connu (TIM, DICRIM) : permanente, visible en veille comme en crise
export type ZoneRisqueServeur = {
  id: string
  risque: string
  nom: string
  consigne: string
  source: string
  points: [number, number][]
}

export type MissionServeur = {
  id: string
  titre: string
  rendez_vous: string
  duree: string
  lieu: string
  coordinateur: string
  ressource: string
  equipe: string
  consignes: string
  // Catégorie d'aide demandée (id de ressource) ; vide : ouverte à tous
  categorie: string
  // Point de rendez-vous placé sur la carte (missions créées depuis la migration 0010)
  adresse?: string
  lat?: number | null
  lng?: number | null
  // Demande d'aide pour laquelle la mission a été créée (migration 0021)
  demande_id?: string | null
  // Action collective ou aide à une personne, et volontaires recherchés (migration 0027)
  nature?: 'collective' | 'personne'
  places?: number | null
}

export type NatureMission = 'collective' | 'personne'
export const lieuCellule = 'Adresse donnée par la cellule de crise'
// Avant la migration 0027 : une mission liée à une demande (ou à son numéro) aide une personne
export const natureMission = (m: MissionServeur): NatureMission =>
  m.nature ?? (m.demande_id || /· VGP-/.test(m.titre) || m.lieu === lieuCellule ? 'personne' : 'collective')

export type DemandeServeur = {
  id: string
  reference: string
  situation: string
  besoins: string[]
  // Matériel cherché par l'habitant (migration 0032)
  materiels?: string[]
  personnes: number
  personne_vulnerable: boolean
  position: string
  prenom: string
  // Nom de famille, facultatif (migration 0019)
  nom?: string
  // Membre de la cellule qui s'occupe de la demande (migration 0020)
  suivie_par?: string
  telephone: string
  statut: StatutDemande
  // Ce que la mairie a prévu, lu par l'habitant (migration 0010)
  reponse_mairie?: string
  // Demande arrivée par SMS (migration 0013, avec le texte reçu) ou par des téléphones voisins (migration 0028)
  source?: 'app' | 'sms' | 'relais'
  message_sms?: string | null
  created_at: string
  updated_at: string
}

// Les habitants n'ont pas de mot de passe : une session anonyme suffit pour envoyer une demande
export async function assurerSession(client: SupabaseClient) {
  const { data } = await client.auth.getSession()
  if (data.session) return data.session.user.id
  const { data: anonyme, error } = await client.auth.signInAnonymously()
  if (error) throw error
  return anonyme.user!.id
}

export function heure(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export type StatutHebergement = 'proposee' | 'acceptee' | 'refusee' | 'annulee' | 'declinee'

// Proposition vue par l'hébergeur : coordonnées de la personne seulement après son accord
export type PropositionHebergementServeur = {
  id: string
  statut: StatutHebergement
  personnes: number
  personne_vulnerable: boolean
  besoins: string[]
  prenom: string
  telephone: string
  created_at: string
}

// Hébergement vu par la personne sinistrée : adresse seulement après l'accord de l'hébergeur
export type MonHebergementServeur = {
  statut: StatutHebergement
  prenom: string
  telephone: string
  adresse: string
  lat: number | null
  lng: number | null
}

// Transport et matériel : sollicitation automatique du volontaire le plus proche (migration 0011)
export type BesoinEntraide = 'transport' | 'materiel'

// Sollicitation vue par le volontaire : distance arrondie avant l'accord, coordonnées après
export type SollicitationServeur = {
  id: string
  besoin: BesoinEntraide
  statut: StatutHebergement
  personnes: number
  personne_vulnerable: boolean
  distance_km: number | null
  prenom: string
  telephone: string
  lieu: string
  created_at: string
  // Matériel demandé, et ce que ce volontaire en a déclaré (migration 0032)
  materiels?: string[]
  materiels_a_moi?: string[]
}

// Volontaire vu par la personne aidée : prénom et numéro seulement après son accord
export type AidantServeur = {
  besoin: BesoinEntraide
  // Ce qu'il apporte parmi le matériel demandé (migration 0032)
  materiels?: string[]
  statut: StatutHebergement
  prenom: string
  telephone: string
}

// Commune VigiPop où se trouve le téléphone (migration 0015). La position sert au calcul et
// n'est enregistrée nulle part. null : zone sans VigiPop ; undefined : pas de réponse (réseau, migration absente).
export type CommuneProche = { id: string; nom: string; centre: [number, number] }
export async function communeAProximite(client: SupabaseClient, lat: number, lng: number): Promise<CommuneProche | null | undefined> {
  const { data, error } = await client.rpc('commune_a_proximite', { p_lat: lat, p_lng: lng })
  if (error) return undefined
  const ligne = (data as { id: string; nom: string; lat: number; lng: number }[] | null)?.[0]
  return ligne ? { id: ligne.id, nom: ligne.nom, centre: [ligne.lat, ligne.lng] } : null
}

export function lienTelephone(numero: string) {
  return `tel:${numero.replace(/[\s.-]/g, '')}`
}

// Message de la mairie à tous les habitants avant une crise annoncée (migration 0029)
export type MessagePreparation = { texte: string; a: string }
type LigneMessage = { message_preparation?: string | null; message_preparation_a?: string | null }
// undefined : colonnes absentes, migration pas encore lancée. null : aucun message, ou plus de 3 jours
export function messageDeCommune(c: LigneMessage | null): MessagePreparation | null | undefined {
  if (!c || !('message_preparation' in c)) return serveurLocal ? null : undefined
  const { message_preparation: texte, message_preparation_a: a } = c
  return texte && a && messageValable({ texte, a }, Date.now()) ? { texte, a } : null
}
export const messageValable = (m: MessagePreparation, maintenant: number) => Date.parse(m.a) > maintenant - 72 * 3600_000
