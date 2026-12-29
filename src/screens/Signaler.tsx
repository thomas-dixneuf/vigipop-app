import ChampAdresse from '../components/ChampAdresse.tsx'
import { useEffect, useState } from 'react'
import ChampTelephone from '../components/ChampTelephone.tsx'
import { Navigate, useNavigate } from 'react-router-dom'
import ChoixPrecisions from '../components/ChoixPrecisions.tsx'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import Icone from '../components/Icone.tsx'
import { besoins, situations, type BesoinId, type SituationId } from '../data/fictif.ts'
import { ajouterPrecisions } from '../data/precisions.ts'
import { champ, libelle } from '../outils/formulaire.ts'
import { useAppState } from '../state/AppState.tsx'

type Position =
  | { etat: 'recherche' }
  | { etat: 'trouvee'; texte: string; precision: number }
  | { etat: 'indisponible' }

function heureActuelle() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function nouvelleReference() {
  return `VG-${Math.floor(1000 + Math.random() * 9000)}`
}

export default function Signaler() {
  const navigate = useNavigate()
  const { mode, apresCrise, demande, enregistrerDemande, utilisateur, contact, communeAffichee: commune } = useAppState()

  // Mise à jour de la situation : on repart de la demande précédente.
  // Une demande close (fin de crise) n'est plus suivie : on en ouvre une nouvelle.
  const enCours = demande && demande.statut !== 'close' ? demande : null
  const [situation, setSituation] = useState<SituationId | null>(demande?.situation ?? null)
  const [choix, setChoix] = useState<BesoinId[]>(demande?.besoins ?? [])
  const [materiels, setMateriels] = useState<string[]>(demande?.materiels ?? [])
  // « Mon foyer » (profil) pré-remplit une première demande
  const foyer = utilisateur?.foyer
  const [personnes, setPersonnes] = useState(demande?.personnes ?? foyer?.personnes ?? 1)
  const [vulnerable, setVulnerable] = useState(demande?.personneVulnerable ?? foyer?.vulnerable ?? false)
  const [position, setPosition] = useState<Position>(() =>
    'geolocation' in navigator ? { etat: 'recherche' } : { etat: 'indisponible' },
  )
  // Sans GPS : l'adresse du domicile est proposée, modifiable
  const [adresseSaisie, setAdresseSaisie] = useState(foyer?.adresse ?? '')
  // Avec un compte, la mairie a déjà le numéro ; sans compte, on le propose sans l'exiger
  const [prenom, setPrenom] = useState(demande?.prenom || contact?.prenom || '')
  const [nom, setNom] = useState(demande?.nom || contact?.nom || '')
  const [telephone, setTelephone] = useState(demande?.telephone || contact?.telephone || '')

  useEffect(() => {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setPosition({
          etat: 'trouvee',
          texte: `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`,
          precision: Math.round(p.coords.accuracy),
        }),
      () => setPosition({ etat: 'indisponible' }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [])

  // Hors crise, on ne signale pas (le 112 reste affiché) ; sauf juste après une crise, pour dire
  // à la mairie qu'on a encore besoin d'aide
  if (mode === 'veille' && !apresCrise && !demande) return <Navigate to="/accueil" replace />

  const basculerBesoin = (id: BesoinId) =>
    setChoix((liste) => (liste.includes(id) ? liste.filter((b) => b !== id) : [...liste, id]))

  const positionTexte =
    position.etat === 'trouvee' ? position.texte : adresseSaisie.trim() || null
  // La position est le minimum vital pour que la mairie puisse intervenir
  const peutEnvoyer = situation !== null && positionTexte !== null

  const envoyer = () => {
    if (!peutEnvoyer) return
    enregistrerDemande({
      id: enCours?.id,
      reference: enCours?.reference ?? nouvelleReference(),
      situation,
      besoins: choix,
      materiels: choix.includes('materiel') ? materiels : [],
      personnes,
      personneVulnerable: vulnerable,
      position: positionTexte,
      prenom: utilisateur?.prenom ?? prenom.trim(),
      nom: utilisateur ? (utilisateur.nom ?? '') : nom.trim(),
      telephone: utilisateur?.telephone ?? telephone.trim(),
      envoyeeA: heureActuelle(),
    })
    navigate('/demande', { replace: true })
  }

  return (
    <div className="ecran">
      <EnTeteRetour retour="/accueil">
        <h1 style={{ fontSize: 30 }}>{enCours ? 'Mettre à jour ma situation' : "J'ai besoin d'aide"}</h1>
        <span className="texte-doux">3 questions · transmis à la cellule de crise de {commune}</span>
      </EnTeteRetour>

      <main className="contenu" style={{ gap: 18, paddingTop: 10 }}>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>1. Ma situation</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {situations.map((s) => (
              <button key={s.id} type="button" className="puce" aria-pressed={situation === s.id} onClick={() => setSituation(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          {situation === 'blesse' && (
            <a
              href="tel:112"
              style={{ textDecoration: 'none', background: 'var(--danger)', color: 'var(--blanc)', borderRadius: 12, padding: '12px', fontSize: 15, fontWeight: 600 }}
            >
              Blessé(e) : appelez d'abord le 112 →
            </a>
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>2. Ma position</h2>
          <div className="carte" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ color: 'var(--bleu)' }}>
              <Icone nom="pin" taille={28} />
            </span>
            {position.etat === 'recherche' && <span style={{ fontSize: 14 }}>Recherche de votre position…</span>}
            {position.etat === 'trouvee' && (
              <span style={{ fontSize: 14, lineHeight: 1.35 }}>
                <strong>Position GPS trouvée</strong>
                <br />
                <span className="texte-doux">
                  {position.texte} · précision {position.precision} m
                </span>
              </span>
            )}
            {position.etat === 'indisponible' && (
              <div style={{ flex: 1 }}>
                {/* Liste d'adresses officielles ; sans réseau, le texte tapé part quand même (jamais bloquant) */}
                <ChampAdresse
                  variante="app"
                  libelleChamp="GPS indisponible : indiquez votre adresse"
                  valeurInitiale={adresseSaisie}
                  verifieeInitialement={!!foyer?.adresse && adresseSaisie === foyer.adresse}
                  onTexte={setAdresseSaisie}
                  onChoix={(r) => r && setAdresseSaisie(r.libelle)}
                />
              </div>
            )}
          </div>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>
            3. Mes besoins <span style={{ fontWeight: 400, color: 'var(--texte-doux)', fontSize: 13 }}>(plusieurs choix)</span>
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {besoins.map((b) => (
              <button key={b.id} type="button" className="puce" aria-pressed={choix.includes(b.id)} onClick={() => basculerBesoin(b.id)}>
                {b.label}
              </button>
            ))}
          </div>
          {choix.includes('materiel') && (
            <ChoixPrecisions
              type="materiel"
              choisies={materiels}
              onBasculer={(t) => setMateriels((liste) => (liste.includes(t) ? liste.filter((m) => m !== t) : [...liste, t]))}
              onAjouter={(saisie) => setMateriels((liste) => ajouterPrecisions('materiel', liste, saisie))}
              question="De quel matériel avez-vous besoin ?"
              aide="vigiPop cherchera un voisin qui prête ce matériel. Vous ne savez pas ? Envoyez quand même : la mairie s’en occupe."
            />
          )}
          <div className="carte" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 6px 6px 14px', marginTop: 4 }}>
            <span style={{ fontSize: 15 }}>Nombre de personnes</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button type="button" aria-label="Retirer une personne" onClick={() => setPersonnes((n) => Math.max(1, n - 1))} style={compteur}>
                −
              </button>
              <span aria-live="polite" style={{ width: 32, textAlign: 'center', fontSize: 18, fontWeight: 600 }}>
                {personnes}
              </span>
              <button type="button" aria-label="Ajouter une personne" onClick={() => setPersonnes((n) => Math.min(20, n + 1))} style={compteur}>
                +
              </button>
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, minHeight: 44 }}>
            <input type="checkbox" checked={vulnerable} onChange={(e) => setVulnerable(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--bleu)' }} />
            Dont une personne âgée, handicapée ou un enfant en bas âge
          </label>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ fontSize: 19 }}>
            4. Pour que la mairie vous rappelle{' '}
            {!utilisateur && <span style={{ fontWeight: 400, color: 'var(--texte-doux)', fontSize: 13 }}>(fortement conseillé)</span>}
          </h2>
          {utilisateur ? (
            <p className="carte" style={{ fontSize: 14 }}>
              La mairie pourra vous rappeler au <strong>{utilisateur.telephone}</strong>.
            </p>
          ) : (
            <div className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="texte-doux" style={{ fontSize: 13, lineHeight: 1.4 }}>
                Sans numéro, la mairie ne peut pas vous rappeler. Vous pouvez quand même envoyer votre demande.
              </span>
              <label style={libelle}>
                Prénom
                <input type="text" value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder="Prénom" autoComplete="given-name" maxLength={60} style={champ} />
              </label>
              <label style={libelle}>
                Nom de famille
                <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom de famille" autoComplete="family-name" maxLength={60} style={champ} />
              </label>
              <ChampTelephone valeur={telephone} onChange={setTelephone} />
            </div>
          )}
        </section>
      </main>

      <footer style={{ position: 'sticky', bottom: 0, padding: '12px 20px calc(18px + env(safe-area-inset-bottom))', background: 'var(--blanc)', borderTop: '1px solid var(--bordure)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <button type="button" className="bouton bouton--urgence" style={{ fontSize: 18 }} onClick={envoyer} disabled={!peutEnvoyer}>
          {enCours ? 'Envoyer la mise à jour' : 'Envoyer ma demande'}
        </button>
        <span className="texte-doux" style={{ fontSize: 12, textAlign: 'center' }}>
          {situation === null
            ? 'Choisissez votre situation pour envoyer.'
            : positionTexte === null && position.etat !== 'recherche'
              ? 'Indiquez votre adresse pour envoyer.'
              : 'Pas de réseau ? La demande partira dès que possible.'}
        </span>
      </footer>
    </div>
  )
}

const compteur = {
  width: 44,
  height: 44,
  borderRadius: 10,
  border: 'none',
  background: 'var(--bleu-voile)',
  color: 'var(--bleu-nuit)',
  fontSize: 22,
} as const
