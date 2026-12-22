import { useSyncExternalStore } from 'react'
import { COMMUNE_ID, serveur, assurerSession } from '../services/serveur.ts'
import {
  chiffrerDemande,
  empreinte,
  lireAnnonce,
  lirePaquet,
  type Annonce,
  type ClesPubliques,
  type DemandeRelayee,
  type Paquet,
  type PaquetAnnonce,
  type PaquetDemande,
} from './paquets.ts'
import { demandeDepuisSms } from './sms.ts'
import { relaisDisponible, transport, type EvenementVoisin } from './transport.ts'

// Relais entre téléphones, sans Internet (docs/RELAIS-BLUETOOTH.md). Ce téléphone :
// 1. confie sa propre demande, chiffrée, aux téléphones vigiPop à portée ;
// 2. garde celles de ses voisins et les passe à son tour, une seule fois à chacun ;
// 3. dès qu'il a Internet, les dépose sur le serveur de la mairie ;
// 4. relaie la dernière annonce signée de la mairie (consigne, accusés de réception).

const CLE = 'vigipop-relais'
const SAUTS_MAX = 8
const PAQUETS_MAX = 200
// Téléphone de la mairie qui reçoit les SMS : il garde tout tant que l'ordinateur n'est pas relié
const PAQUETS_MAX_MAIRIE = 1500
const VUS_MAX = 1500
const DEPOT_MS = 20_000

type Garde = {
  // Choix de l'habitant : faire relais pendant une crise ou une coupure
  actif: boolean
  paquets: PaquetDemande[]
  // Paquets déjà passés par ici : ne sont ni repris ni relayés une seconde fois
  vus: string[]
  annonces: Record<string, PaquetAnnonce>
  cles: Record<string, ClesPubliques>
  // Ma demande : le paquet qui la transporte, et la version qu'il contient
  mienne: { demande: string; maj: number; p: string; confiee: boolean } | null
  // Demandes remises à la mairie par ce téléphone, pour l'habitant qui relaie
  remises: number
  // Téléphone de la mairie : la liaison avec l'ordinateur se rouvre seule au lancement de l'app
  mairieVoulue: boolean
  // SMS d'aide lus et transmis sans intervention (version « passerelle »)
  smsTransmis: number
}
const vide: Garde = { actif: false, paquets: [], vus: [], annonces: {}, cles: {}, mienne: null, remises: 0, mairieVoulue: false, smsTransmis: 0 }

function lire(): Garde {
  try {
    const g = { ...vide, ...(JSON.parse(localStorage.getItem(CLE) ?? '{}') as Partial<Garde>) }
    const maintenant = Date.now()
    return { ...g, paquets: g.paquets.filter((p) => p.x > maintenant), annonces: Object.fromEntries(Object.entries(g.annonces).filter(([, a]) => a.x > maintenant)) }
  } catch {
    return vide
  }
}

type Etat = Garde & {
  enMarche: boolean
  erreur: string
  // Téléphones vigiPop reliés en ce moment
  voisins: string[]
  // Ordinateur de la mairie : fermé, visible (en attente), relié
  mairie: 'ferme' | 'attente' | 'relie'
  // Lecture automatique des SMS : absente de l'app du Play Store, autorisée, ou refusée
  smsAuto: 'absente' | 'oui' | 'refusee'
  // SMS partagé par l'agent, à vérifier avant l'envoi à l'ordinateur
  sms: string | null
}
let etat: Etat = { ...lire(), enMarche: false, erreur: '', voisins: [], mairie: 'ferme', smsAuto: 'absente', sms: null }
const abonnes = new Set<() => void>()

function changer(modif: Partial<Etat>) {
  etat = { ...etat, ...modif }
  const { actif, paquets, vus, annonces, cles, mienne, remises, mairieVoulue, smsTransmis } = etat
  try {
    localStorage.setItem(CLE, JSON.stringify({ actif, paquets, vus, annonces, cles, mienne, remises, mairieVoulue, smsTransmis }))
  } catch {
    // Stockage plein : le relais continue en mémoire
  }
  for (const f of abonnes) f()
}

export const etatRelais = () => etat
export function useRelais() {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )
}

// ─── Annonces de la mairie ───

type SurAnnonce = (commune: string, annonce: Annonce, m: number) => void
let surAnnonce: SurAnnonce | null = null
export function ecouterAnnonces(f: SurAnnonce) {
  surAnnonce = f
  // Annonce reçue avant l'ouverture de l'écran
  for (const a of Object.values(etat.annonces)) void annoncer(a)
  return () => {
    if (surAnnonce === f) surAnnonce = null
  }
}
async function annoncer(p: PaquetAnnonce) {
  const cle = etat.cles[p.c]
  const annonce = cle && (await lireAnnonce(p, cle.signe))
  if (annonce) surAnnonce?.(p.c, annonce, p.m)
}
export const maDemandeRecue = async (annonce: Annonce, id: string) => annonce.recues.includes(await empreinte(id))

async function recevoirAnnonce(p: PaquetAnnonce, sauf?: string) {
  if ((etat.annonces[p.c]?.m ?? 0) >= p.m) return
  const cle = etat.cles[p.c]
  // Commune inconnue de ce téléphone : signature invérifiable, l'annonce n'est ni montrée ni relayée
  if (!cle || !(await lireAnnonce(p, cle.signe))) return
  if ((etat.annonces[p.c]?.m ?? 0) >= p.m) return
  changer({ annonces: { ...etat.annonces, [p.c]: p } })
  void annoncer(p)
  diffuser(p, { sauf })
}

// Lu sur le serveur avec le nom de la commune, tant qu'il y a du réseau
export function noterCommune(id: string, commune: { cle_relais?: ClesPubliques | null; annonce_relais?: string | null }) {
  const cle = commune.cle_relais
  if (cle?.chiffre && cle.signe && JSON.stringify(etat.cles[id]) !== JSON.stringify(cle)) changer({ cles: { ...etat.cles, [id]: cle } })
  const p = commune.annonce_relais ? lirePaquet(commune.annonce_relais) : null
  if (p?.t === 'a' && p.c === id) void recevoirAnnonce(p)
}

// ─── Paquets ───

function diffuser(p: Paquet, cible: { vers?: string; sauf?: string } = {}) {
  const donnees = JSON.stringify(p)
  if (etat.enMarche && etat.voisins.length > 0) void transport.envoyer({ donnees, ...cible }).catch(() => undefined)
  if (etat.mairie === 'relie' && !cible.vers && p.t === 'd') void transport.envoyerMairie({ donnees }).catch(() => undefined)
}

function recevoir(brut: string, de?: string) {
  const p = lirePaquet(brut)
  if (!p) return
  if (p.t === 'a') {
    void recevoirAnnonce(p, de)
    return
  }
  if (etat.vus.includes(p.p) || p.s >= SAUTS_MAX) return
  const suivant: PaquetDemande = { ...p, s: p.s + 1 }
  // Plein : les plus anciens des voisins partent d'abord, jamais ma propre demande
  const autres = etat.paquets.filter((x) => x.p !== etat.mienne?.p)
  const mien = etat.paquets.filter((x) => x.p === etat.mienne?.p)
  changer({ paquets: [...mien, ...autres.slice(-((etat.mairieVoulue ? PAQUETS_MAX_MAIRIE : PAQUETS_MAX) - 1)), suivant], vus: [...etat.vus, p.p].slice(-VUS_MAX) })
  diffuser(suivant, { sauf: de })
  void deposer()
}

const oublier = (ids: string[]) => changer({ paquets: etat.paquets.filter((x) => !ids.includes(x.p)) })

// Ma demande n'a pas pu partir : elle est confiée aux voisins. Appelé à chaque nouvelle version.
let preparation: Promise<void> = Promise.resolve()
export function confierMaDemande(demande: DemandeRelayee, commune: string) {
  preparation = preparation.then(async () => {
    const cle = etat.cles[commune]
    const dejaConfiee = etat.mienne?.demande === demande.id && etat.mienne.maj >= demande.maj && etat.paquets.some((x) => x.p === etat.mienne?.p && x.x > Date.now())
    if (!cle || dejaConfiee) return
    const p = await chiffrerDemande(demande, commune, cle.chiffre)
    changer({
      paquets: [...etat.paquets.filter((x) => x.p !== etat.mienne?.p), p],
      vus: [...etat.vus, p.p].slice(-VUS_MAX),
      mienne: { demande: demande.id, maj: demande.maj, p: p.p, confiee: etat.enMarche && etat.voisins.length > 0 },
    })
    diffuser(p)
  }).catch(() => undefined)
}
// Elle est arrivée directement, ou la crise est finie : ce téléphone cesse de la proposer
export function reprendreMaDemande() {
  preparation = preparation.then(() => {
    if (etat.mienne) changer({ paquets: etat.paquets.filter((x) => x.p !== etat.mienne?.p), mienne: null })
  })
}

// ─── SMS reçu par un agent, transmis à l'ordinateur de la mairie ───

// Au démarrage : « Partager » a pu ouvrir l'app
export function ecouterPartage(f: () => void) {
  const ecoute = transport.addListener('partage', ({ texte }) => {
    changer({ sms: texte })
    f()
  })
  return () => void ecoute.then((e) => e.remove())
}
export const oublierSms = () => changer({ sms: null })
// Faux : clé de la commune inconnue de ce téléphone
export async function transmettreSms(texte: string, telephone: string, commune: string): Promise<boolean> {
  const cle = etat.cles[commune]
  if (!cle) return false
  recevoir(JSON.stringify(await chiffrerDemande(demandeDepuisSms(texte, telephone), commune, cle.chiffre)))
  changer({ sms: null })
  return true
}

// Version « passerelle » : le SMS écrit par vigiPop part vers l'ordinateur sans que personne ne touche au téléphone
let lecture: Promise<void> = Promise.resolve()
function smsRecu(texte: string, de: string) {
  lecture = lecture.then(async () => {
    const cle = etat.cles[COMMUNE_ID]
    // Clé pas encore reçue : montré à l'agent plutôt que perdu
    if (!cle) return changer({ sms: texte, erreur: 'Ce téléphone n’a pas la clé de la commune : ouvrez vigiPop une fois avec Internet.' })
    recevoir(JSON.stringify(await chiffrerDemande(demandeDepuisSms(texte, de), COMMUNE_ID, cle.chiffre)))
    changer({ smsTransmis: etat.smsTransmis + 1 })
  }).catch(() => changer({ sms: texte }))
}

// ─── Dépôt sur le serveur, dès qu'Internet répond ───

let depotEnCours = false
export async function deposer() {
  const aDeposer = etat.paquets.filter((p) => p.x > Date.now()).slice(0, 20)
  if (!serveur || depotEnCours || !navigator.onLine || aDeposer.length === 0) return
  depotEnCours = true
  try {
    await assurerSession(serveur)
    const { data, error } = await serveur.functions.invoke('recevoir-relais', { body: { paquets: aDeposer } })
    const resultats = (data as { resultats?: Record<string, string> } | null)?.resultats
    if (error || !resultats) return
    const finis = aDeposer.filter((p) => resultats[p.p] && resultats[p.p] !== 'plus-tard').map((p) => p.p)
    const remises = aDeposer.filter((p) => p.p !== etat.mienne?.p && ['recue', 'mise-a-jour'].includes(resultats[p.p])).length
    oublier(finis)
    if (remises) changer({ remises: etat.remises + remises })
    // Il en reste : la suite tout de suite
    if (finis.length === aDeposer.length && etat.paquets.length > 0) window.setTimeout(() => void deposer(), 500)
  } catch {
    // Toujours pas d'Internet : les demandes restent sur ce téléphone, nouvel essai plus tard
  } finally {
    depotEnCours = false
  }
}

// ─── Marche et arrêt ───

function surVoisin(e: EvenementVoisin) {
  if (e.type === 'connecte') {
    changer({ voisins: [...etat.voisins.filter((v) => v !== e.id), e.id], mienne: etat.mienne && { ...etat.mienne, confiee: true } })
    // Livraison différée : le nouveau venu reçoit tout ce que ce téléphone transporte
    for (const a of Object.values(etat.annonces)) diffuser(a, { vers: e.id })
    for (const p of etat.paquets) diffuser(p, { vers: e.id })
  } else if (e.type === 'deconnecte') changer({ voisins: etat.voisins.filter((v) => v !== e.id) })
}

let ecoutes: Promise<unknown> | null = null
function brancher() {
  ecoutes ??= Promise.all([
    transport.addListener('voisin', surVoisin),
    transport.addListener('message', (m) => recevoir(m.donnees, m.de)),
    transport.addListener('mairie', ({ relie }) => {
      changer({ mairie: relie ? 'relie' : etat.mairie === 'ferme' ? 'ferme' : 'attente' })
      if (relie) for (const p of etat.paquets) void transport.envoyerMairie({ donnees: JSON.stringify(p) }).catch(() => undefined)
    }),
    transport.addListener('sms', (m) => smsRecu(m.texte, m.de)),
    transport.addListener('mairieMessage', (m) => recevoir(m.donnees)),
  ])
  return ecoutes
}

let depots: number | undefined
let demande = false
let manoeuvre: Promise<void> = Promise.resolve()
// Une seule manœuvre à la fois ; la dernière consigne gagne
function regler() {
  manoeuvre = manoeuvre.then(async () => {
    if (demande === etat.enMarche || !relaisDisponible) return
    if (demande) {
      try {
        await brancher()
        // Nom tiré au hasard à chaque démarrage : il ne permet pas de suivre un téléphone
        await transport.demarrer({ nom: Math.random().toString(36).slice(2, 10) })
        changer({ enMarche: true, erreur: '' })
        depots = window.setInterval(() => void deposer(), DEPOT_MS)
        window.addEventListener('online', deposer)
        void deposer()
      } catch (e) {
        demande = false
        changer({ actif: false, erreur: e instanceof Error ? e.message : 'Le relais n’a pas pu démarrer.' })
      }
    } else {
      window.clearInterval(depots)
      window.removeEventListener('online', deposer)
      await transport.arreter().catch(() => undefined)
      changer({ enMarche: false, voisins: [] })
    }
  })
}

// Actif si l'habitant l'a choisi, et seulement s'il sert : crise, coupure, ou écran du relais ouvert (force).
// Hors de ces cas, ni Bluetooth ni batterie utilisés.
let besoin = false
let force = false
export function reglerBesoin(b: boolean) {
  besoin = b
  demande = etat.actif && (besoin || force)
  regler()
}
export function forcerRelais(b: boolean) {
  force = b
  reglerBesoin(besoin)
}
export function activerRelais(actif: boolean) {
  changer({ actif, erreur: '' })
  demande = actif && (besoin || force)
  if (!actif) void fermerMairie()
  regler()
}

let depotsMairie: number | undefined
// Au lancement : le téléphone de la mairie reprend son rôle après un redémarrage
export const reprendreMairie = () => etat.mairieVoulue && etat.mairie === 'ferme' && void ouvrirMairie()
export async function ouvrirMairie() {
  try {
    await brancher()
    const { passerelle, sms } = await transport.ouvrirMairie()
    changer({ mairie: etat.mairie === 'relie' ? 'relie' : 'attente', mairieVoulue: true, smsAuto: !passerelle ? 'absente' : sms ? 'oui' : 'refusee', erreur: '' })
    void deposer()
    depotsMairie ??= window.setInterval(() => void deposer(), DEPOT_MS)
  } catch (e) {
    changer({ erreur: e instanceof Error ? e.message : 'Le lien avec l’ordinateur n’a pas pu s’ouvrir.' })
  }
}
export async function fermerMairie() {
  if (etat.mairie === 'ferme') return
  changer({ mairie: 'ferme', mairieVoulue: false, smsAuto: 'absente' })
  window.clearInterval(depotsMairie)
  depotsMairie = undefined
  await transport.fermerMairie().catch(() => undefined)
}
