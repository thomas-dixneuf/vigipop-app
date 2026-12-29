// Paquets échangés entre téléphones sans Internet (docs/RELAIS-BLUETOOTH.md).
// - « d » : une demande d'aide, chiffrée pour la commune. Les téléphones qui la transportent ne peuvent pas la lire.
// - « a » : une annonce de la mairie (consigne, accusés de réception), lisible par tous mais signée : un téléphone
//   ne l'affiche que si la signature est celle de sa commune.
// Même déchiffrement dans supabase/functions/recevoir-relais/index.ts : modifier les deux ensemble.

export type PaquetDemande = {
  v: 1
  t: 'd'
  // Identifiant du paquet, tiré au hasard : il ne dit rien de la demande
  p: string
  c: string
  // Fin de validité (ms)
  x: number
  // Nombre de téléphones traversés
  s: number
  // Clé éphémère, vecteur, contenu chiffré
  e: string
  n: string
  d: string
}
export type PaquetAnnonce = { v: 1; t: 'a'; c: string; m: number; x: number; j: string; g: string }
export type Paquet = PaquetDemande | PaquetAnnonce

export type DemandeRelayee = {
  id: string
  // Prouve que la demande appartient à ce téléphone ; ne circule que chiffré
  jeton: string
  maj: number
  cree: number
  reference: string
  situation: string
  besoins: string[]
  // Matériel cherché ; absent si le téléphone a une version plus ancienne de l'app
  materiels?: string[]
  personnes: number
  vulnerable: boolean
  position: string
  prenom: string
  nom: string
  telephone: string
  // Demande tirée d'un SMS partagé ou collé par un agent : texte reçu
  sms?: string
}
export type Annonce = {
  crise: { id: string; titre: string; consigne: string; depuis: string }
  // Lieux ouverts (identifiants)
  ouverts: string[]
  // Empreintes des demandes reçues par la mairie
  recues: string[]
}

export type ClesPubliques = { chiffre: JsonWebKey; signe: JsonWebKey }
export type ClesPrivees = ClesPubliques

export const TAILLE_MAX = 30000
const HEURE = 3600_000
export const DUREE_DEMANDE = 48 * HEURE
export const DUREE_ANNONCE = 48 * HEURE

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const
const SIGNE = { name: 'ECDSA', namedCurve: 'P-256' } as const
const octets = (t: string) => new TextEncoder().encode(t)

export const enBase64 = (b: ArrayBuffer | Uint8Array) => btoa(Array.from(new Uint8Array(b), (o) => String.fromCharCode(o)).join(''))
export const deBase64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))

export async function creerCles(): Promise<{ publiques: ClesPubliques; privees: ClesPrivees }> {
  const chiffre = await crypto.subtle.generateKey(EC, true, ['deriveBits'])
  const signe = await crypto.subtle.generateKey(SIGNE, true, ['sign', 'verify'])
  const jwk = (c: CryptoKey) => crypto.subtle.exportKey('jwk', c)
  return {
    publiques: { chiffre: await jwk(chiffre.publicKey), signe: await jwk(signe.publicKey) },
    privees: { chiffre: await jwk(chiffre.privateKey), signe: await jwk(signe.privateKey) },
  }
}

async function cleAes(privee: CryptoKey, publique: CryptoKey, sel: Uint8Array<ArrayBuffer>) {
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: publique }, privee, 256)
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: sel, info: octets('vigipop-relais-1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
const entete = (p: Pick<PaquetDemande, 'p' | 'c' | 'x'>) => octets(`1|d|${p.p}|${p.c}|${p.x}`)

export async function chiffrerDemande(demande: DemandeRelayee, commune: string, cle: JsonWebKey): Promise<PaquetDemande> {
  const ephemere = await crypto.subtle.generateKey(EC, true, ['deriveBits'])
  const e = new Uint8Array(await crypto.subtle.exportKey('raw', ephemere.publicKey))
  const aes = await cleAes(ephemere.privateKey, await crypto.subtle.importKey('jwk', cle, EC, false, []), e)
  const n = crypto.getRandomValues(new Uint8Array(12))
  const base = { p: crypto.randomUUID(), c: commune, x: Date.now() + DUREE_DEMANDE }
  const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: entete(base) }, aes, octets(JSON.stringify(demande)))
  return { v: 1, t: 'd', ...base, s: 0, e: enBase64(e), n: enBase64(n), d: enBase64(d) }
}

export async function dechiffrerDemande(p: PaquetDemande, clePrivee: JsonWebKey): Promise<DemandeRelayee | null> {
  try {
    const e = deBase64(p.e)
    const aes = await cleAes(await crypto.subtle.importKey('jwk', clePrivee, EC, false, ['deriveBits']), await crypto.subtle.importKey('raw', e, EC, false, []), e)
    const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(p.n), additionalData: entete(p) }, aes, deBase64(p.d))
    const demande = JSON.parse(new TextDecoder().decode(clair)) as DemandeRelayee
    return demande.id && demande.jeton && demande.maj ? demande : null
  } catch {
    return null
  }
}

const aSigner = (p: Pick<PaquetAnnonce, 'c' | 'm' | 'x' | 'j'>) => octets(`1|a|${p.c}|${p.m}|${p.x}|${p.j}`)
const ALGO = { name: 'ECDSA', hash: 'SHA-256' } as const

export async function signerAnnonce(annonce: Annonce, commune: string, clePrivee: JsonWebKey): Promise<PaquetAnnonce> {
  const m = Date.now()
  const base = { c: commune, m, x: m + DUREE_ANNONCE, j: JSON.stringify(annonce) }
  const g = await crypto.subtle.sign(ALGO, await crypto.subtle.importKey('jwk', clePrivee, SIGNE, false, ['sign']), aSigner(base))
  return { v: 1, t: 'a', ...base, g: enBase64(g) }
}

// null : signature fausse, annonce périmée ou datée du futur
export async function lireAnnonce(p: PaquetAnnonce, clePublique: JsonWebKey): Promise<Annonce | null> {
  try {
    if (p.x < Date.now() || p.m > Date.now() + 24 * HEURE) return null
    const cle = await crypto.subtle.importKey('jwk', clePublique, SIGNE, false, ['verify'])
    if (!(await crypto.subtle.verify(ALGO, cle, deBase64(p.g), aSigner(p)))) return null
    return JSON.parse(p.j) as Annonce
  } catch {
    return null
  }
}

// Empreinte courte d'une demande : l'annonce dit « reçue » sans publier d'identifiant
export async function empreinte(id: string) {
  return enBase64((await crypto.subtle.digest('SHA-256', octets(`vigipop|${id}`))).slice(0, 8))
}

const texte = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
// Ce qui arrive d'un autre téléphone n'est pas sûr : forme et taille vérifiées avant d'être gardé
export function lirePaquet(brut: string): Paquet | null {
  if (brut.length > TAILLE_MAX) return null
  try {
    const p = JSON.parse(brut) as Paquet
    if (p.v !== 1 || !texte(p.c, 40) || !Number.isFinite(p.x)) return null
    if (p.x < Date.now()) return null
    if (p.t === 'd') {
      const ok = texte(p.p, 40) && texte(p.e, 100) && texte(p.n, 20) && texte(p.d, 9000) && Number.isInteger(p.s) && p.s >= 0
      return ok && p.x <= Date.now() + DUREE_DEMANDE + 24 * HEURE ? { v: 1, t: 'd', p: p.p, c: p.c, x: p.x, s: p.s, e: p.e, n: p.n, d: p.d } : null
    }
    if (p.t === 'a') return Number.isFinite(p.m) && texte(p.j, TAILLE_MAX) && texte(p.g, 200) ? { v: 1, t: 'a', c: p.c, m: p.m, x: p.x, j: p.j, g: p.g } : null
    return null
  } catch {
    return null
  }
}
