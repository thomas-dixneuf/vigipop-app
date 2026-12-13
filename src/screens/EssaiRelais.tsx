import { useEffect, useRef, useState } from 'react'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import { Relais, relaisDisponible, type EtatRelais } from '../outils/relaisProche.ts'

// Écran d'essai (version de test Android seulement) : deux téléphones ou plus s'échangent des demandes
// sans Internet, en Bluetooth et Wi-Fi direct, et mesurent portée, délai et batterie.
const ETAPES = [
  'Coupez les données mobiles et le Wi-Fi sur tous les téléphones (le Bluetooth et la localisation restent allumés).',
  'Côte à côte : touchez « Démarrer » sur chaque téléphone et attendez « connecté ».',
  'Éloignez-vous pas à pas (5 m, 10 m, 20 m, 40 m…) et notez quand les pings décrochent. Puis à travers un mur, un étage.',
  'Livraison différée : éloignez le téléphone B hors de portée, envoyez une demande depuis A, puis rapprochez B. Elle doit arriver.',
  'Avec 3 téléphones en ligne (A … B … C, A et C trop loin l\'un de l\'autre) : une demande de A doit arriver à C en 2 sauts.',
  'Laissez tourner 30 minutes pour mesurer la batterie, puis « Copier les résultats » et envoyez-les à Claude.',
]

export default function EssaiRelais() {
  const [etat, setEtat] = useState<EtatRelais | null>(null)
  const [erreur, setErreur] = useState('')
  const [copie, setCopie] = useState(false)
  const relais = useRef<Relais | null>(null)
  // Horloge de l'écran (durées, silences), mise à jour chaque seconde
  const [maintenant, setMaintenant] = useState(() => Date.now())

  useEffect(() => {
    relais.current = new Relais(setEtat)
    setEtat(relais.current.etat)
    const minuteur = window.setInterval(() => setMaintenant(Date.now()), 1000)
    return () => {
      window.clearInterval(minuteur)
      void relais.current?.arreter()
    }
  }, [])

  const basculer = async () => {
    setErreur('')
    try {
      if (etat?.actif) await relais.current?.arreter()
      else await relais.current?.demarrer()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e))
    }
  }

  const copier = async () => {
    if (!relais.current) return
    const texte = relais.current.resume()
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 3000)
    } catch {
      setErreur('Copie impossible : faites une capture d\'écran du journal.')
    }
  }

  const minutes = etat?.debutA ? (maintenant - etat.debutA) / 60000 : 0

  return (
    <div className="ecran">
      <EnTeteRetour retour="/">
        <h1 style={{ fontSize: 28 }}>Essai sans réseau</h1>
        <span className="texte-doux">Relais entre téléphones, sans Internet</span>
      </EnTeteRetour>

      <main className="contenu" style={{ paddingTop: 10, gap: 12 }}>
        {!relaisDisponible ? (
          <p className="carte texte-doux" style={{ lineHeight: 1.45 }}>
            Cet essai fonctionne seulement dans l'application Android pour l'instant (pas sur iPhone, iPad ni navigateur).
          </p>
        ) : (
          <>
            <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 18, color: 'var(--bleu-nuit)' }}>Ce téléphone : {etat?.nom}</strong>
              {etat?.appareil && <span className="texte-doux">{etat.appareil}</span>}
              {etat?.actif && (
                <span className="texte-doux">
                  Depuis {minutes.toFixed(1)} min · batterie {etat.batterieDebut} % → {etat.batterie} %{etat.enCharge ? ' (en charge, mesure faussée)' : ''}
                </span>
              )}
              <button type="button" className={`bouton ${etat?.actif ? 'bouton--contour' : 'bouton--principal'}`} onClick={() => void basculer()}>
                {etat?.actif ? 'Arrêter l\'essai' : 'Démarrer'}
              </button>
              {erreur && (
                <span role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>
                  {erreur}
                </span>
              )}
            </section>

            {etat?.actif && (
              <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 16, color: 'var(--bleu-nuit)' }}>Voisins ({etat.voisins.filter((v) => v.etat === 'connecté').length} connectés)</strong>
                {etat.voisins.length === 0 && <span className="texte-doux">Recherche des téléphones vigiPop à proximité…</span>}
                {etat.voisins.map((v) => {
                  const silence = v.dernierPongA ? Math.round((maintenant - v.dernierPongA) / 1000) : undefined
                  const ok = v.etat === 'connecté' && silence !== undefined && silence < 8
                  return (
                    <div key={v.id} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '8px 0', borderTop: '1px solid var(--bleu-voile)' }}>
                      <span style={{ fontWeight: 700 }}>
                        <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, marginRight: 8, background: ok ? '#2e9d5b' : v.etat === 'connecté' ? 'var(--urgence)' : '#9aa8b0' }} />
                        {v.nom} · {v.etat}
                      </span>
                      <span className="texte-doux" style={{ fontSize: 14 }}>
                        {v.connecteA ? `Connecté en ${((v.connecteA - v.trouveA) / 1000).toFixed(1)} s · ` : ''}
                        pings {v.pingsRecus}/{v.pingsEnvoyes}
                        {v.dernierAllerRetour !== undefined ? ` · aller-retour ${v.dernierAllerRetour} ms` : ''}
                        {silence !== undefined && silence >= 8 ? ` · sans réponse depuis ${silence} s` : ''}
                      </span>
                    </div>
                  )
                })}
              </section>
            )}

            {etat?.actif && (
              <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 16, color: 'var(--bleu-nuit)' }}>Demandes d'essai</strong>
                <button type="button" className="bouton bouton--urgence" onClick={() => relais.current?.envoyerDemande(`Demande d'essai de ${etat.nom}`)}>
                  Envoyer une demande d'essai
                </button>
                {etat.paquets.map((p) => (
                  <span key={p.id} className="texte-doux" style={{ fontSize: 14 }}>
                    {p.moi
                      ? `Envoyée par moi à ${new Date(p.cree).toLocaleTimeString('fr-FR')}`
                      : `De ${p.origine} via ${p.via} · ${p.sauts} saut${p.sauts > 1 ? 's' : ''} · délai ~${((p.recuA - p.cree) / 1000).toFixed(1)} s`}
                  </span>
                ))}
              </section>
            )}

            <button type="button" className="bouton bouton--clair" onClick={() => void copier()}>
              {copie ? 'Résultats copiés' : 'Copier les résultats'}
            </button>

            <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 16, color: 'var(--bleu-nuit)' }}>Comment faire l'essai</strong>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6, lineHeight: 1.45, fontSize: 14 }}>
                {ETAPES.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ol>
            </section>

            {etat && etat.journal.length > 0 && (
              <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <strong style={{ fontSize: 16, color: 'var(--bleu-nuit)' }}>Journal</strong>
                {etat.journal.slice(0, 30).map((l, i) => (
                  <span key={i} style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--texte-doux)' }}>
                    {l}
                  </span>
                ))}
              </section>
            )}
          </>
        )}
        <p className="texte-doux" style={{ fontSize: 13, lineHeight: 1.4 }}>
          Essai technique, aucune demande n'est envoyée à la mairie. En cas de danger immédiat, appelez le 112.
        </p>
      </main>
    </div>
  )
}
