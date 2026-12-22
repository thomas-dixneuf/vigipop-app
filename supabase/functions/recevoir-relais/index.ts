// vigiPop — fonction serveur « recevoir-relais » (Supabase Edge Function, Deno)
// Un téléphone qui retrouve Internet dépose ici les demandes chiffrées qu'il transportait pour ses voisins
// (docs/RELAIS-BLUETOOTH.md). Elles sont déchiffrées avec la clé de la commune, puis enregistrées sans doublon.
// À garder avec « Verify JWT » activé : seule une session de l'app (même anonyme) peut déposer.
// Même format que src/relais/paquets.ts : modifier les deux ensemble.
import { createClient } from 'npm:@supabase/supabase-js@2'

type Paquet = { v: number; t: string; p: string; c: string; x: number; e: string; n: string; d: string }

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const repondre = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const EC = { name: 'ECDH', namedCurve: 'P-256' }
const octets = (t: string) => new TextEncoder().encode(t)
const deBase64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))

async function dechiffrer(p: Paquet, clePrivee: JsonWebKey) {
  const e = deBase64(p.e)
  const privee = await crypto.subtle.importKey('jwk', clePrivee, EC, false, ['deriveBits'])
  const publique = await crypto.subtle.importKey('raw', e, EC, false, [])
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: publique }, privee, 256)
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  const aes = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: e, info: octets('vigipop-relais-1') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const clair = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deBase64(p.n), additionalData: octets(`1|d|${p.p}|${p.c}|${p.x}`) },
    aes,
    deBase64(p.d),
  )
  return JSON.parse(new TextDecoder().decode(clair))
}

Deno.serve(async (requete) => {
  if (requete.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const base = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const jeton = (requete.headers.get('authorization') ?? '').replace(/^Bearer /i, '')
  const { data: session } = await base.auth.getUser(jeton)
  if (!session.user) return repondre({ erreur: 'Session manquante' }, 401)

  const brut = await requete.text()
  if (brut.length > 200_000) return repondre({ erreur: 'Trop long' }, 413)
  let paquets: Paquet[]
  try {
    paquets = JSON.parse(brut).paquets
    if (!Array.isArray(paquets)) throw new Error()
  } catch {
    return repondre({ erreur: 'Format inconnu' }, 400)
  }

  const cles = new Map<string, JsonWebKey | null>()
  // Par paquet : « recue », « deja », « mise-a-jour », « refusee » (le téléphone l'oublie) ou « plus-tard » (il réessaie)
  const resultats: Record<string, string> = {}
  for (const p of paquets.slice(0, 20)) {
    if (p?.v !== 1 || p.t !== 'd' || typeof p.p !== 'string') continue
    if (!/^[0-9a-f-]{36}$/i.test(p.c) || !(p.x > Date.now())) {
      resultats[p.p] = 'refusee'
      continue
    }
    if (!cles.has(p.c)) {
      const { data, error } = await base.from('cles_relais').select('privee').eq('commune_id', p.c).maybeSingle()
      if (error) {
        resultats[p.p] = 'plus-tard'
        continue
      }
      cles.set(p.c, data?.privee?.chiffre ?? null)
    }
    const cle = cles.get(p.c)
    let demande: unknown = null
    try {
      demande = cle ? await dechiffrer(p, cle) : null
    } catch {
      demande = null
    }
    if (!demande) {
      resultats[p.p] = 'refusee'
      continue
    }
    const { data, error } = await base.rpc('recevoir_relais', { p_commune: p.c, p_deposant: session.user.id, p_demande: demande })
    // Donnée illisible (22…) : inutile de réessayer
    resultats[p.p] = error ? (error.code?.startsWith('22') ? 'refusee' : 'plus-tard') : String(data)
  }
  return repondre({ resultats })
})
