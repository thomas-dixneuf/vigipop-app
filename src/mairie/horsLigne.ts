import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { serveurLocal, serveurMairie as serveur } from '../services/serveur.ts'
import { ecrireCache, effacerCacheMairie, lireCache, type Copie } from './cache.ts'

// Espace mairie sans réseau (22/12/2026, docs/MAIRIE-SANS-RESEAU.md) :
// 1. les écrans lisent la dernière copie reçue, gardée sur l'ordinateur ;
// 2. chaque geste est enregistré dans une file, visible à l'écran, et part au retour du réseau ;
// 3. ce qui arriverait trop tard chez un habitant ou un volontaire attend d'être relu (« relire ») ;
// 4. rien n'écrase le travail d'un collègue : si la fiche a changé entre-temps, on demande.

export type TableMairie =
  | 'demandes'
  | 'lieux'
  | 'missions'
  | 'zones_danger'
  | 'zones_risque'
  | 'entreprises_convention'
  | 'benevoles_association'
  | 'communes'
  | 'crises'
  | 'messages_volontaires'
export type Ligne = Record<string, unknown>

export type Geste = {
  // Change à chaque modification du geste : un geste modifié pendant son envoi n'est pas perdu
  version: string
  // Heure du geste, sur cet ordinateur
  a: string
  table: TableMairie
  type: 'insert' | 'update' | 'delete'
  // Identifiant de la fiche ; pour un ajout, choisi ici : un envoi répété ne crée jamais de doublon
  cible: string
  valeur: Ligne
  // Ce que le serveur affichait avant la coupure, pour les champs modifiés
  avant?: Ligne
  // Colonnes à retirer si le serveur ne les connaît pas encore (migration pas lancée)
  repli?: string[]
  // Phrase courte montrée dans la liste d'attente
  libelle: string
  // À relire avant l'envoi : message à un habitant ou à des volontaires, consigne
  relire?: boolean
  // Pourquoi l'envoi n'a pas pu se faire tout seul
  probleme?: string
}

type NouveauGeste = Pick<Geste, 'table' | 'type' | 'libelle'> & Partial<Pick<Geste, 'cible' | 'valeur' | 'repli' | 'relire'>>
export type Resultat = { erreur: boolean; differe: boolean; relire: boolean }

type Etat = {
  horsLigne: boolean
  // Démonstration seulement : coupure simulée
  simulee: boolean
  depuis: string | null
  file: Geste[]
  // Gestes partis tout seuls au dernier retour du réseau
  envoyes: number
}

// La démonstration n'a pas de vrai serveur : seule la coupure simulée compte
const navigateurCoupe = () => !serveurLocal && !navigator.onLine

let commune = ''
let reference: Partial<Record<TableMairie, Ligne[]>> = {}
let etat: Etat = { horsLigne: navigateurCoupe(), simulee: false, depuis: navigateurCoupe() ? new Date().toISOString() : null, file: [], envoyes: 0 }
const abonnes = new Set<() => void>()

function changer(modif: Partial<Etat>) {
  etat = { ...etat, ...modif }
  for (const f of abonnes) f()
}

export const etatReseau = () => etat
export function useReseau() {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )
}

export function signalerCoupure() {
  if (!etat.horsLigne) changer({ horsLigne: true, depuis: new Date().toISOString(), envoyes: 0 })
}
export function signalerRetour() {
  if (etat.horsLigne) changer({ horsLigne: false, depuis: null })
}
export const oublierEnvoyes = () => changer({ envoyes: 0 })
export function simulerCoupure(coupe: boolean) {
  changer({ simulee: coupe })
  if (coupe) signalerCoupure()
}

// ─── File d'attente ───

const cleFile = () => `file-${commune}`
const lireFile = () => lireCache<Geste[]>(cleFile(), true)?.valeur ?? []
function ecrireFile(file: Geste[]) {
  if (!ecrireCache(cleFile(), file)) return false
  changer({ file })
  return true
}

export function ouvrirFile(communeId: string) {
  commune = communeId
  changer({ file: lireFile() })
}
// Espace mairie ouvert dans deux onglets : une seule file
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (commune && e.key?.endsWith(cleFile())) changer({ file: lireFile() })
  })
  window.addEventListener('offline', () => !serveurLocal && signalerCoupure())
}

// Dernières fiches reçues du serveur, pour savoir plus tard si un collègue les a changées
export function definirReference(lignes: Partial<Record<TableMairie, Ligne[]>>) {
  reference = lignes
}

const egal = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const memeFiche = (a: Pick<Geste, 'table' | 'cible'>, b: Pick<Geste, 'table' | 'cible'>) => a.table === b.table && a.cible === b.cible
const version = () => crypto.randomUUID()

function extraire(ligne: Ligne | undefined, cles: string[]): Ligne {
  const r: Ligne = {}
  if (ligne) for (const c of cles) if (ligne[c] !== undefined) r[c] = ligne[c]
  return r
}

// Un seul geste en attente par fiche : le dernier choix remplace le précédent
function ajouter(g: Geste): boolean {
  const file = lireFile()
  const deja = file.find((x) => memeFiche(x, g))
  const autres = file.filter((x) => x !== deja)
  if (deja?.type === 'insert') {
    // Fiche créée pendant la coupure : elle n'est jamais partie, on la corrige ou on l'oublie sur place
    if (g.type === 'delete' || g.valeur.active === false) return ecrireFile(detacher(autres, g.cible))
    return ecrireFile(file.map((x) => (x === deja ? { ...deja, version: version(), valeur: { ...deja.valeur, ...g.valeur } } : x)))
  }
  if (g.type === 'delete' || !deja) return ecrireFile([...autres, g])
  const valeur = { ...deja.valeur, ...g.valeur }
  const avant = { ...g.avant, ...deja.avant }
  // Retour à la situation de départ (lieu ouvert puis refermé) : plus rien à envoyer
  if (Object.keys(valeur).every((c) => c in avant && egal(valeur[c], avant[c]))) return ecrireFile(autres)
  return ecrireFile([...autres, { ...g, valeur, avant, relire: g.relire || deja.relire }])
}

// Une fiche jamais envoyée disparaît : les autres gestes ne la citent plus
const detacher = (file: Geste[], cible: string) =>
  file.map((g) => {
    const liees = Object.keys(g.valeur).filter((c) => g.valeur[c] === cible)
    return liees.length ? { ...g, version: version(), valeur: { ...g.valeur, ...Object.fromEntries(liees.map((c) => [c, null])) } } : g
  })

// Une demande reçue par SMS puis par les téléphones voisins change d'identifiant : les gestes en attente suivent
export function rattacher(ancien: string, nouveau: string) {
  const file = lireFile()
  if (!file.some((g) => g.cible === ancien || Object.values(g.valeur).includes(ancien))) return
  ecrireFile(
    file.map((g) => ({
      ...g,
      version: version(),
      cible: g.cible === ancien ? nouveau : g.cible,
      valeur: Object.fromEntries(Object.entries(g.valeur).map(([c, v]) => [c, v === ancien ? nouveau : v])),
    })),
  )
}

export function abandonner(g: Geste) {
  const reste = lireFile().filter((x) => !memeFiche(x, g))
  ecrireFile(g.type === 'insert' ? detacher(reste, g.cible) : reste)
}

// Le geste dépend d'une fiche pas encore envoyée (bénévole ajouté à une mission en attente)
const attendUneFiche = (g: Geste, file: Geste[]) =>
  file.some((x) => x.type === 'insert' && !memeFiche(x, g) && Object.values(g.valeur).includes(x.cible))

// ─── Dialogue avec le serveur ───

type Issue = 'ok' | 'reseau' | 'refus'
type Reponse = { data: unknown; error: { message?: string; code?: string } | null; status?: number }

const delai = (ms: number) => new Promise<null>((r) => window.setTimeout(() => r(null), ms))
// Requête sans réponse, ou passerelle en panne : le geste n'est pas refusé, il attend
const pannes = [0, 502, 503, 504, 520, 521, 522, 523, 524]
const enPanne = (r: Reponse) => !!r.error && r.status !== undefined && pannes.includes(r.status)

// Lance une lecture ou une écriture ; null : serveur injoignable. Sans session valide, le serveur répondrait
// « vide » au lieu d'une erreur : on la vérifie d'abord, pour ne jamais effacer la copie avec du vide.
export async function avecReseau<T>(travail: () => PromiseLike<T>, attente = 20000): Promise<T | null> {
  if (!serveur || etat.simulee || navigateurCoupe()) return null
  const client = serveur
  const essai = (async () => {
    const { data } = await client.auth.getSession()
    return data.session ? await travail() : null
  })()
  return Promise.race([essai.catch(() => null), delai(attente)])
}

async function executer(g: Geste): Promise<Issue> {
  const envoyer = async (valeur: Ligne): Promise<Reponse | null> =>
    avecReseau<Reponse>(() => {
      const table = serveur!.from(g.table)
      if (g.type === 'insert') return table.insert({ ...valeur, id: g.cible })
      if (g.type === 'delete') return table.delete().eq('id', g.cible)
      return table.update(valeur).eq('id', g.cible).select('id')
    }, 12000)
  let r = await envoyer(g.valeur)
  if (r?.error && !enPanne(r) && g.repli?.some((c) => c in g.valeur))
    r = await envoyer(Object.fromEntries(Object.entries(g.valeur).filter(([c]) => !g.repli!.includes(c))))
  if (!r || enPanne(r)) return 'reseau'
  // Déjà enregistré lors d'un envoi dont la réponse s'était perdue
  if (g.type === 'insert' && r.error?.code === '23505') return 'ok'
  if (r.error) return 'refus'
  return g.type === 'update' && Array.isArray(r.data) && r.data.length === 0 ? 'refus' : 'ok'
}

const dejaChange = 'Un autre poste a modifié cette fiche pendant la coupure.'

// Un collègue a-t-il changé les mêmes informations pendant la coupure ?
async function verifier(g: Geste): Promise<Issue | { probleme: string }> {
  if (g.type === 'insert') {
    if (g.table !== 'missions' || !g.valeur.demande_id) return 'ok'
    const r = await avecReseau<Reponse>(() =>
      serveur!.from('missions').select('id').eq('demande_id', g.valeur.demande_id).eq('categorie', g.valeur.categorie).eq('active', true),
    )
    if (!r || enPanne(r)) return 'reseau'
    const autres = ((r.data as Ligne[] | null) ?? []).filter((m) => m.id !== g.cible)
    return autres.length ? { probleme: 'Une mission de ce type existe déjà pour cette demande.' } : 'ok'
  }
  const r = await avecReseau<Reponse>(() => serveur!.from(g.table).select('*').eq('id', g.cible).maybeSingle())
  if (!r || r.error) return 'reseau'
  const actuelle = r.data as Ligne | null
  // Déjà supprimée par un collègue : rien à redire
  if (!actuelle && g.type === 'delete') return 'ok'
  if (!actuelle) return { probleme: 'Cette fiche n’existe plus sur le serveur.' }
  const change = Object.keys(g.avant ?? {}).some((c) => c in actuelle && !egal(actuelle[c], g.avant![c]) && !egal(actuelle[c], g.valeur[c]))
  if (!change) return 'ok'
  if (g.table !== 'demandes') return { probleme: dejaChange }
  const statuts: Record<string, string> = { transmise: 'Nouvelle', prise_en_charge: 'En cours', aide_organisee: 'Aide organisée', close: 'Close' }
  const suivi = actuelle.suivie_par ? `, suivie par ${String(actuelle.suivie_par)}` : ''
  return { probleme: `${dejaChange} Elle est maintenant « ${statuts[String(actuelle.statut)] ?? String(actuelle.statut)} »${suivi}.` }
}

// Tout geste de la mairie passe par ici : envoyé tout de suite, ou gardé si le réseau manque
export async function envoyer(n: NouveauGeste): Promise<Resultat> {
  const valeur = n.valeur ?? {}
  const cible = n.cible ?? crypto.randomUUID()
  const g: Geste = {
    version: version(),
    a: new Date().toISOString(),
    table: n.table,
    type: n.type,
    cible,
    valeur,
    avant: n.type === 'insert' ? undefined : extraire(reference[n.table]?.find((l) => l.id === cible), n.type === 'delete' ? [] : Object.keys(valeur)),
    repli: n.repli,
    libelle: n.libelle,
    relire: n.relire,
  }
  const file = lireFile()
  const surFicheEnAttente = attendUneFiche(g, file) || file.some((x) => x.type === 'insert' && memeFiche(x, g))
  if (!etat.horsLigne && !surFicheEnAttente) {
    const issue = await executer(g)
    if (issue === 'refus') return { erreur: true, differe: false, relire: false }
    if (issue === 'ok') {
      // Le choix fait en ligne remplace celui qui attendait pour la même fiche
      if (lireFile().some((x) => memeFiche(x, g))) abandonner(g)
      return { erreur: false, differe: false, relire: false }
    }
    signalerCoupure()
  }
  const garde = ajouter(g)
  return { erreur: !garde, differe: garde, relire: garde && !!lireFile().find((x) => memeFiche(x, g))?.relire }
}

// Envoie un geste de la file. force : la personne a relu et confirme, même si la fiche a changé.
async function envoyerDeLaFile(g: Geste, force: boolean): Promise<Issue> {
  if (!force) {
    const v = await verifier(g)
    if (v === 'reseau') return 'reseau'
    if (typeof v === 'object') {
      ecrireFile(lireFile().map((x) => (memeFiche(x, g) ? { ...x, probleme: v.probleme } : x)))
      return 'refus'
    }
  }
  const issue = await executer(g)
  if (issue === 'reseau') return issue
  ecrireFile(
    lireFile().flatMap((x) => {
      if (!memeFiche(x, g)) return [x]
      if (issue === 'refus') return [{ ...x, probleme: 'Le serveur a refusé cet envoi.' }]
      // Modifié pendant l'envoi : le nouveau choix repart, comparé à ce qui vient d'être enregistré
      if (x.version !== g.version) return [{ ...x, type: x.type === 'insert' ? ('update' as const) : x.type, avant: { ...x.avant, ...g.valeur } }]
      return []
    }),
  )
  return issue
}

// Au retour du réseau : les gestes sans risque partent seuls, dans l'ordre. Un seul envoi à la fois,
// même si l'espace mairie est ouvert dans deux onglets.
// Vrai si au moins un geste est parti.
let envoiEnCours: Promise<boolean> | null = null
export function viderFile(): Promise<boolean> {
  envoiEnCours ??= (async () => {
    const travail = async () => {
      let partis = 0
      // Chaque geste est tenté une seule fois par passage
      const tentes = new Set<string>()
      for (;;) {
        const file = lireFile()
        const suivant = file.find((g) => !g.relire && !g.probleme && !tentes.has(g.version) && !attendUneFiche(g, file))
        if (!suivant) break
        tentes.add(suivant.version)
        const issue = await envoyerDeLaFile(suivant, false)
        if (issue === 'reseau') break
        if (issue === 'ok') partis++
      }
      if (partis) changer({ envoyes: etat.envoyes + partis })
      return partis > 0
    }
    return navigator.locks ? await navigator.locks.request('vigipop-mairie-file', travail) : await travail()
  })().finally(() => {
    envoiEnCours = null
  })
  return envoiEnCours
}

// Bouton « Envoyer » de la liste à relire. La première fois, un changement fait ailleurs est signalé ;
// une fois signalé, la personne décide.
export async function envoyerRelu(g: Geste): Promise<Issue> {
  const issue = await envoyerDeLaFile(g, !!g.probleme)
  if (issue === 'reseau') signalerCoupure()
  if (issue === 'ok') await viderFile()
  return issue
}

// Ce que la mairie voit : la dernière copie du serveur, avec ses propres gestes en attente par-dessus
export function superposer<T extends { id: string }>(table: TableMairie, lignes: T[], file: Geste[], parDefaut: Partial<T> = {}): T[] {
  let r = lignes
  for (const g of file) {
    if (g.table !== table || g.probleme) continue
    if (g.type === 'delete' || g.valeur.active === false) r = r.filter((l) => l.id !== g.cible)
    else if (g.type === 'insert') {
      if (!r.some((l) => l.id === g.cible)) r = [{ created_at: g.a, updated_at: g.a, ...parDefaut, ...g.valeur, id: g.cible } as unknown as T, ...r]
    } else r = r.map((l) => (l.id === g.cible ? { ...l, ...g.valeur, updated_at: g.a } : l))
  }
  return r
}

// Phrase après un geste : ce qui est fait, ou ce qui attend
export const phraseDifferee = (r: Resultat) =>
  r.relire
    ? 'Enregistré sur cet ordinateur, pas encore envoyé. Vous le relirez avant l’envoi, au retour du réseau.'
    : 'Enregistré sur cet ordinateur. Envoi automatique au retour du réseau.'
export const phrase = (r: Resultat, echec: string, envoye: string) => (r.erreur ? echec : r.differe ? phraseDifferee(r) : envoye)

// ─── Lectures gardées sur l'ordinateur (réseau d'entraide, bilan) ───

export async function rafraichirCopie<T>(cle: string, lire: () => Promise<T | null>): Promise<Copie<T> | null> {
  const valeur = await avecReseau(lire)
  if (valeur === null) return null
  ecrireCache(cle, valeur)
  return { a: new Date().toISOString(), valeur }
}

// Lit le serveur, et à défaut la copie. manque : ni l'un ni l'autre.
export function useLecture<T>(cle: string | null, lire: () => Promise<T | null>, relance: unknown = 0): { copie: Copie<T> | null; manque: boolean } {
  const { horsLigne } = useReseau()
  const [lu, setLu] = useState<{ cle: string; copie: Copie<T> | null } | null>(null)
  useEffect(() => {
    if (!cle) return
    let annule = false
    void rafraichirCopie(cle, lire).then((copie) => {
      if (!annule) setLu({ cle, copie: copie ?? lireCache<T>(cle) })
    })
    return () => {
      annule = true
    }
    // lire est recréée à chaque affichage : la clé dit ce qui est lu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, relance, horsLigne])
  const aJour = lu?.cle === cle ? lu : null
  return { copie: aJour?.copie ?? (cle && !aJour ? lireCache<T>(cle) : null), manque: !!aJour && !aJour.copie }
}

// ─── Session sans réseau ───

const cleSession = () => Object.keys(localStorage).find((c) => /^sb-.+-auth-token$/.test(c))

// Session déjà ouverte sur cet ordinateur, lue sans réseau : elle ne donne accès qu'à la copie locale.
// Le serveur redemande une session valide avant tout envoi.
export function sessionGardee(): Session | null {
  try {
    const cle = cleSession()
    const s = cle ? (JSON.parse(localStorage.getItem(cle) ?? 'null') as Session | null) : null
    return s?.access_token && s.user ? s : null
  } catch {
    return null
  }
}

// Niveau de la session (« aal2 » après la double authentification), écrit dans le jeton
export function niveauSession(s: Session): string {
  try {
    const corps = s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return (JSON.parse(atob(corps)) as { aal?: string }).aal ?? 'aal1'
  } catch {
    return 'aal1'
  }
}

// Déconnexion : les données de la commune quittent l'ordinateur, même sans réseau
export async function seDeconnecter() {
  // Demandes arrivées par un téléphone ou un SMS, que le serveur n'a pas encore
  const n = etat.file.length + (lireCache<{ deposee: boolean }[]>(`relais-${commune}`)?.valeur.filter((r) => !r.deposee).length ?? 0)
  const perte = n ? ` ${n} envoi${n > 1 ? 's' : ''} en attente ${n > 1 ? 'seront perdus' : 'sera perdu'}.` : ''
  if (etat.horsLigne) {
    if (!window.confirm(`Se déconnecter sans réseau ?${perte} La copie de cet ordinateur sera effacée et vous ne pourrez pas vous reconnecter avant le retour du réseau.`)) return
  } else if (n && !window.confirm(`Se déconnecter ?${perte}`)) return
  const coupe = etat.horsLigne && !serveurLocal
  effacerCacheMairie()
  changer({ file: [], simulee: false, envoyes: 0 })
  if (coupe) {
    const cle = cleSession()
    if (cle) localStorage.removeItem(cle)
    window.location.reload()
    return
  }
  signalerRetour()
  // Cet ordinateur seulement : les autres postes de la mairie restent ouverts, même en pleine crise
  await serveur!.auth.signOut({ scope: 'local' })
}
