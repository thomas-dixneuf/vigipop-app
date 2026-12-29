import { useSyncExternalStore } from 'react'
import { serveurLocal, serveurMairie as serveur, type DemandeServeur } from '../services/serveur.ts'
import {
  chiffrerDemande,
  creerCles,
  dechiffrerDemande,
  empreinte,
  lirePaquet,
  signerAnnonce,
  type Annonce,
  type ClesPrivees,
  type ClesPubliques,
  type DemandeRelayee,
  type PaquetAnnonce,
  type PaquetDemande,
} from '../relais/paquets.ts'
import { demandeDepuisSms } from '../relais/sms.ts'
import { ecrireCache, lireCache } from './cache.ts'
import { avecReseau, rattacher } from './horsLigne.ts'

// Ordinateur de la mairie sans Internet (docs/RELAIS-BLUETOOTH.md) : le téléphone d'un agent, relié en Bluetooth,
// lui apporte les demandes relayées de proche en proche et les SMS partagés. L'ordinateur les déchiffre avec la clé
// de la commune, les affiche tout de suite, et les dépose sur le serveur au retour d'Internet.

// Mêmes identifiants dans android/.../LienMairie.java
const SERVICE = '7f1b0001-5c1e-4c39-9d0b-76696769506f'
const SORTIE = '7f1b0002-5c1e-4c39-9d0b-76696769506f'
const ENTREE = '7f1b0003-5c1e-4c39-9d0b-76696769506f'
const TAILLE = '7f1b0004-5c1e-4c39-9d0b-76696769506f'

// Web Bluetooth (Chrome et Edge) n'est pas décrit par TypeScript : seulement ce qui sert ici
type Caracteristique = EventTarget & {
  value?: DataView
  readValue(): Promise<DataView>
  startNotifications(): Promise<unknown>
  writeValueWithResponse(v: Uint8Array<ArrayBuffer>): Promise<void>
}
type Gatt = {
  connected: boolean
  connect(): Promise<{ getPrimaryService(u: string): Promise<{ getCharacteristic(u: string): Promise<Caracteristique> }> }>
  disconnect(): void
}
type Appareil = EventTarget & { name?: string; gatt: Gatt }
type Bluetooth = { requestDevice(o: { filters: { services: string[] }[] }): Promise<Appareil> }
const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth
export const bluetoothPossible = !!bluetooth

type Cles = { publiques: ClesPubliques; privees: ClesPrivees }
export type Relayee = { paquet: PaquetDemande; demande: DemandeRelayee; recuA: string; deposee: boolean; refusee?: boolean }
type Etat = {
  commune: string
  cles: Cles | null
  lien: 'aucun' | 'connexion' | 'relie' | 'perdu'
  telephone: string
  erreur: string
  recues: Relayee[]
}
let etat: Etat = { commune: '', cles: null, lien: 'aucun', telephone: '', erreur: '', recues: [] }
const abonnes = new Set<() => void>()
function changer(modif: Partial<Etat>) {
  etat = { ...etat, ...modif }
  for (const f of abonnes) f()
}
export function useLien() {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )
}
export const relayees = () => etat.recues

const cleRecues = () => `relais-${etat.commune}`
function garderRecues(recues: Relayee[]) {
  if (!ecrireCache(cleRecues(), recues)) changer({ erreur: 'Espace de stockage plein : cette demande n’est pas gardée. Notez-la sur papier.' })
  changer({ recues })
}

export function ouvrirRelais(commune: string) {
  if (etat.commune === commune) return
  changer({
    commune,
    cles: lireCache<Cles>(`cles-${commune}`)?.valeur ?? null,
    recues: lireCache<Relayee[]>(`relais-${commune}`)?.valeur ?? [],
  })
}

// Déconnexion : plus rien en mémoire (la copie sur le disque est effacée avec le reste)
export function fermerRelais() {
  oublierTelephone()
  derniereAnnonce = null
  derniereAuTelephone = null
  changer({ commune: '', cles: null, recues: [], erreur: '' })
}

// Clés de la commune : créées une seule fois, à la première ouverture avec Internet, puis gardées sur cet ordinateur
export async function preparerCles(commune: string) {
  if (serveurLocal) {
    // Démonstration : des clés pour cet ordinateur seulement
    if (!etat.cles) {
      const cles = await creerCles()
      if (etat.commune === commune && ecrireCache(`cles-${commune}`, cles)) changer({ cles })
    }
    return
  }
  type Ligne = { publique: ClesPubliques; privee: ClesPrivees }
  const lire = () => avecReseau(() => serveur!.from('cles_relais').select('publique, privee').eq('commune_id', commune).maybeSingle())
  let r = await lire()
  // Table absente tant que la migration 0028 n'est pas lancée : pas de relais, le reste fonctionne
  if (!r || r.error) return
  if (!r.data) {
    const { publiques, privees } = await creerCles()
    // Écriture directe : sans réseau elle n'a pas de sens, et un autre poste a pu créer la clé en même temps
    await avecReseau(() => serveur!.from('cles_relais').insert({ commune_id: commune, publique: publiques, privee: privees }))
    r = await lire()
  }
  const ligne = r?.data as Ligne | null | undefined
  if (!ligne || etat.commune !== commune) return
  const cles = { publiques: ligne.publique, privees: ligne.privee }
  ecrireCache(`cles-${commune}`, cles)
  changer({ cles })
}

// ─── Réception ───

async function recevoir(brut: string) {
  const p = lirePaquet(brut)
  if (p?.t !== 'd' || p.c !== etat.commune || !etat.cles || etat.recues.some((r) => r.paquet.p === p.p)) return
  const demande = await dechiffrerDemande(p, etat.cles.privees.chiffre)
  if (demande) ajouter(p, demande)
}
function ajouter(paquet: PaquetDemande, demande: DemandeRelayee): 'ajoutee' | 'deja' {
  const avant = etat.recues.find((r) => r.demande.id === demande.id || r.demande.reference === demande.reference)
  // Version plus ancienne, ou SMS d'une demande déjà arrivée par les téléphones voisins
  if (avant && (demande.sms || (!avant.demande.sms && avant.demande.maj >= demande.maj))) return 'deja'
  // L'habitant avait aussi écrit un SMS : ce que la cellule a déjà fait suit la vraie demande
  if (avant && avant.demande.id !== demande.id) rattacher(avant.demande.id, demande.id)
  garderRecues([{ paquet, demande, recuA: new Date().toISOString(), deposee: false }, ...etat.recues.filter((r) => r !== avant)])
  return 'ajoutee'
}

export async function collerSms(texte: string, telephone: string, connues: DemandeServeur[]): Promise<'ajoutee' | 'deja' | 'sans-cle'> {
  if (!etat.cles) return 'sans-cle'
  const demande = demandeDepuisSms(texte, telephone)
  if (connues.some((d) => d.reference === demande.reference || (d.message_sms && d.message_sms === demande.sms))) return 'deja'
  return ajouter(await chiffrerDemande(demande, etat.commune, etat.cles.publiques.chiffre), demande)
}

const contenu = (d: DemandeRelayee) => ({
  situation: d.situation,
  besoins: d.besoins,
  ...(d.materiels ? { materiels: d.materiels } : {}),
  personnes: d.personnes,
  personne_vulnerable: d.vulnerable,
  position: d.position,
  prenom: d.prenom,
  nom: d.nom,
  telephone: d.telephone,
})
// Ajoute au tableau les demandes que le serveur ne connaît pas encore, et ce que l'habitant a changé depuis
export function avecRelayees(demandes: DemandeServeur[], recues: Relayee[]): DemandeServeur[] {
  const attente = recues.filter((r) => !r.deposee)
  if (!attente.length) return demandes
  const connues = new Set(demandes.flatMap((d) => [d.id, d.reference]))
  const nouvelles = attente
    .filter(({ demande: d }) => !connues.has(d.id) && !connues.has(d.reference))
    .map(({ demande: d, recuA }): DemandeServeur => ({
      id: d.id,
      reference: d.reference,
      ...contenu(d),
      statut: 'transmise',
      suivie_par: '',
      reponse_mairie: '',
      source: d.sms ? 'sms' : 'relais',
      message_sms: d.sms ?? null,
      created_at: new Date(Math.min(d.cree, Date.parse(recuA))).toISOString(),
      updated_at: recuA,
    }))
  const corrigees = demandes.map((d) => {
    const r = attente.find((x) => x.demande.id === d.id && !x.refusee)
    return r ? { ...d, ...contenu(r.demande) } : d
  })
  return [...nouvelles, ...corrigees]
}

// Au retour d'Internet, avant les gestes en attente : le serveur doit connaître la demande pour enregistrer son suivi.
// Vrai si au moins une demande a été déposée.
export async function deposerRelayees(): Promise<boolean> {
  let depose = false
  for (;;) {
    const attente = etat.recues.filter((r) => !r.deposee && !r.refusee).slice(0, 20)
    if (!attente.length) return depose
    if (serveurLocal) {
      const lignes = avecRelayees([], attente).map((d) => ({ ...d, commune_id: etat.commune }))
      const r = await avecReseau(() => serveur!.from('demandes').insert(lignes))
      if (!r || r.error) return depose
      garderRecues(etat.recues.map((x) => ({ ...x, deposee: true })))
      return true
    }
    // Coupure de plus de deux jours : le paquet a expiré, pas la demande
    const perimes = attente.filter((x) => x.paquet.x < Date.now() + 3600_000)
    if (perimes.length) {
      if (!etat.cles) return depose
      const cle = etat.cles.publiques.chiffre
      const neufs = new Map(await Promise.all(perimes.map(async (x) => [x.demande.id, await chiffrerDemande(x.demande, etat.commune, cle)] as const)))
      garderRecues(etat.recues.map((x) => ({ ...x, paquet: neufs.get(x.demande.id) ?? x.paquet })))
    }
    const lot = etat.recues.filter((r) => attente.some((x) => x.demande.id === r.demande.id))
    const r = await avecReseau(() => serveur!.functions.invoke('recevoir-relais', { body: { paquets: lot.map((x) => x.paquet) } }))
    const resultats = (r?.data as { resultats?: Record<string, string> } | null | undefined)?.resultats
    const finis = new Set(lot.map((x) => x.paquet.p).filter((p) => resultats?.[p] && resultats[p] !== 'plus-tard'))
    if (!finis.size) return depose
    depose = true
    // Refusée : elle reste affichée sur cet ordinateur, rien ne se perd.
    // Le contenu n'est plus utile ici : le serveur l'a. Le numéro du paquet reste, pour ne pas le reprendre au téléphone.
    garderRecues(etat.recues.map((x) => (!finis.has(x.paquet.p) ? x : resultats![x.paquet.p] === 'refusee' ? { ...x, refusee: true } : { ...x, deposee: true })).filter((x) => !x.deposee || x.paquet.x > Date.now()))
  }
}

// ─── Annonce signée vers les téléphones ───

let derniereAnnonce: { cle: string; paquet: PaquetAnnonce } | null = null
export async function preparerAnnonce(crise: Annonce['crise'], ouverts: string[], demandes: DemandeServeur[]): Promise<PaquetAnnonce | null> {
  if (!etat.cles) return null
  // Accusés de réception : seulement les demandes arrivées sans Internet, les autres habitants l'ont su directement
  const ids = [...new Set([...demandes.filter((d) => d.source === 'relais' || d.source === 'sms').map((d) => d.id), ...etat.recues.map((r) => r.demande.id)])].slice(0, 300)
  const annonce: Annonce = { crise, ouverts: [...ouverts].sort(), recues: (await Promise.all(ids.map(empreinte))).sort() }
  const cle = JSON.stringify(annonce)
  if (derniereAnnonce?.cle !== cle || derniereAnnonce.paquet.m < Date.now() - 12 * 3600_000)
    derniereAnnonce = { cle, paquet: await signerAnnonce(annonce, etat.commune, etat.cles.privees.signe) }
  return derniereAnnonce.paquet
}

let derniereAuTelephone: PaquetAnnonce | null = null
export function annoncerAuTelephone(p: PaquetAnnonce) {
  derniereAuTelephone = p
  if (etat.lien === 'relie') void ecrire(JSON.stringify(p))
}
// Avec Internet : les téléphones connectés la lisent sur le serveur et la passent aux autres.
// Recréée à chaque changement : une écriture perdue n'a pas besoin d'attendre dans la file des gestes.
export async function publierAnnonce(p: PaquetAnnonce) {
  await avecReseau(() => serveur!.from('communes').update({ annonce_relais: JSON.stringify(p) }).eq('id', etat.commune))
}

// ─── Lien Bluetooth ───

let appareil: Appareil | null = null
let entree: Caracteristique | null = null
let morceau = 20
let file: Promise<void> = Promise.resolve()

function ecrire(texte: string) {
  file = file
    .then(async () => {
      const octets = new TextEncoder().encode(texte)
      const taille = morceau - 1
      for (let i = 0; i < octets.length; i += taille) {
        if (!entree) return
        const bout = octets.subarray(i, i + taille)
        const m = new Uint8Array(bout.length + 1)
        m[0] = i + taille >= octets.length ? 1 : 0
        m.set(bout, 1)
        await entree.writeValueWithResponse(m)
      }
    })
    .catch(() => undefined)
  return file
}

function assembler() {
  let bouts: Uint8Array[] = []
  let taille = 0
  return (v: DataView) => {
    if (v.byteLength < 1) return
    const bout = new Uint8Array(v.buffer.slice(v.byteOffset + 1, v.byteOffset + v.byteLength))
    bouts.push(bout)
    taille += bout.length
    const fini = v.getUint8(0) === 1
    if (fini && taille <= 64 * 1024) {
      const tout = new Uint8Array(taille)
      let i = 0
      for (const b of bouts) {
        tout.set(b, i)
        i += b.length
      }
      void recevoir(new TextDecoder().decode(tout))
    }
    if (fini || taille > 64 * 1024) {
      bouts = []
      taille = 0
    }
  }
}

async function relier(a: Appareil) {
  const service = await (await a.gatt.connect()).getPrimaryService(SERVICE)
  const [sortie, ecriture, lecture] = await Promise.all([SORTIE, ENTREE, TAILLE].map((u) => service.getCharacteristic(u)))
  morceau = Math.min(500, Math.max(20, Number(new TextDecoder().decode(await lecture.readValue())) || 20))
  const lire = assembler()
  sortie.addEventListener('characteristicvaluechanged', () => sortie.value && lire(sortie.value))
  entree = ecriture
  await sortie.startNotifications()
  changer({ lien: 'relie', telephone: a.name || 'Téléphone de l’agent', erreur: '' })
  if (derniereAuTelephone) void ecrire(JSON.stringify(derniereAuTelephone))
}

// Téléphone trop loin ou écran verrouillé : nouvel essai toutes les 5 s, jusqu'à ce que l'agent arrête
async function surPerte(a: Appareil) {
  entree = null
  while (appareil === a && !a.gatt.connected) {
    changer({ lien: 'perdu' })
    await new Promise((r) => window.setTimeout(r, 5000))
    if (appareil !== a) return
    await relier(a).catch(() => a.gatt.disconnect())
  }
}

export async function choisirTelephone() {
  if (!bluetooth) return
  let a: Appareil
  try {
    a = await bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] })
  } catch (e) {
    // Fenêtre fermée sans choisir : rien à signaler
    if ((e as DOMException).name !== 'NotFoundError') changer({ erreur: 'Le Bluetooth de cet ordinateur ne répond pas. Vérifiez qu’il est allumé.' })
    return
  }
  appareil = a
  changer({ lien: 'connexion', erreur: '' })
  try {
    await relier(a)
    a.addEventListener('gattserverdisconnected', () => void surPerte(a))
  } catch {
    appareil = null
    a.gatt.disconnect()
    changer({ lien: 'aucun', erreur: 'La liaison a échoué. Sur le téléphone, gardez l’écran « Relais sans réseau » ouvert, puis réessayez.' })
  }
}
export function oublierTelephone() {
  const a = appareil
  appareil = null
  entree = null
  a?.gatt.disconnect()
  changer({ lien: 'aucun', telephone: '' })
}
