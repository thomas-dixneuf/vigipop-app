import { Link, useLocation, useNavigate } from 'react-router-dom'
import ChampAdresse from '../components/ChampAdresse.tsx'
import ChoixPrecisions from '../components/ChoixPrecisions.tsx'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import Icone from '../components/Icone.tsx'
import { ressources } from '../data/fictif.ts'
import { estTypePrecision } from '../data/precisions.ts'
import { useAppState } from '../state/AppState.tsx'

export default function Aider() {
  const navigate = useNavigate()
  // Juste après l'inscription : on peut passer cette étape d'un geste
  const premiereFois = !!(useLocation().state as { premiereFois?: boolean } | null)?.premiereFois
  const { mode, ressources: actives, precisions, basculerPrecision, ajouterPrecision, basculerRessource, seRendreDisponible, seRendreIndisponible, enregistrerOffres, disponible, accueil, definirAccueil } = useAppState()
  const enCrise = mode === 'crise'
  // Hébergement : adresse vérifiée obligatoire (le foyer le plus proche est proposé d'après elle)
  const adresseManquante = actives.includes('heb') && accueil.lat === null

  // Rappel, jamais un blocage : une offre sans détail reste utile
  const aPreciser = actives.filter(estTypePrecision).filter((t) => precisions[t].length === 0)
  const exemples = (r: (typeof ressources)[number], active: boolean) => {
    if (active && r.id === 'heb') return `${accueil.places} place${accueil.places > 1 ? 's' : ''} · chez moi`
    if (active && estTypePrecision(r.id)) {
      const n = precisions[r.id].length
      return n > 0 ? `${n} choix · à voir plus bas` : 'À préciser plus bas'
    }
    return `Ex. : ${r.detail}`
  }

  const valider = () => {
    if (enCrise) {
      seRendreDisponible()
      navigate('/mission')
    } else {
      enregistrerOffres()
      navigate('/accueil')
    }
  }

  return (
    <div className="ecran">
      <EnTeteRetour retour="/accueil">
        <h1 style={{ fontSize: 32 }}>Ce que je peux offrir</h1>
        <span className="texte-doux">Pour aider vos voisins, avec votre mairie</span>
      </EnTeteRetour>

      <main className="contenu" style={{ paddingTop: 10 }}>
        <p style={{ fontSize: 15, lineHeight: 1.45 }}>
          Touchez ce que vous pourriez apporter à un voisin en difficulté. En crise, votre mairie vous proposera seulement ce qui
          correspond, et vous restez libre de refuser. Vous pouvez changer d'avis à tout moment.
        </p>

        <section aria-label="Mes types d'aide" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {ressources.map((r) => {
            const active = actives.includes(r.id)
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => basculerRessource(r.id)}
                className="bloc apparait"
                style={{
                  minHeight: 118,
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  border: 'none',
                  padding: 16,
                  background: active ? 'var(--bleu)' : 'var(--bleu-voile)',
                  color: active ? 'var(--blanc)' : 'var(--bleu-nuit)',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: active ? 'var(--bleu-clair)' : 'var(--blanc)',
                    color: 'var(--bleu-nuit)',
                  }}
                >
                  {active && <Icone nom="valide" taille={16} epaisseur={3} />}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <span className="titre" style={{ fontSize: 19, color: 'inherit' }}>{r.label}</span>
                  <span style={{ fontSize: 12.5, lineHeight: 1.35, color: active ? 'var(--bleu-clair)' : 'var(--texte-doux)' }}>
                    {/* Des exemples, pas des choix déjà faits pour la personne */}
                    {exemples(r, active)}
                  </span>
                </span>
              </button>
            )
          })}
        </section>

        {actives.includes('heb') && (
          <section aria-label="Mon offre d'hébergement" className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ fontSize: 15, color: 'var(--bleu-nuit)' }}>Hébergement : combien de personnes pouvez-vous accueillir ?</strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="bouton bouton--clair"
                style={{ width: 52, minHeight: 52, padding: 0, fontSize: 24 }}
                aria-label="Une place de moins"
                disabled={accueil.places <= 1}
                onClick={() => definirAccueil({ places: accueil.places - 1 })}
              >
                −
              </button>
              <span aria-live="polite" style={{ fontSize: 18, fontWeight: 600, minWidth: 90, textAlign: 'center' }}>
                {accueil.places} place{accueil.places > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                className="bouton bouton--clair"
                style={{ width: 52, minHeight: 52, padding: 0, fontSize: 24 }}
                aria-label="Une place de plus"
                disabled={accueil.places >= 20}
                onClick={() => definirAccueil({ places: accueil.places + 1 })}
              >
                +
              </button>
            </div>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Adresse du logement où vous accueilleriez</span>
            <ChampAdresse
              variante="app"
              valeurInitiale={accueil.adresse}
              verifieeInitialement={accueil.lat !== null}
              obligatoire
              onTexte={(adresse) => definirAccueil({ adresse })}
              onChoix={(r) => definirAccueil(r ? { adresse: r.libelle, lat: r.lat, lng: r.lng } : { lat: null, lng: null })}
            />
            <span className="texte-doux" style={{ lineHeight: 1.4 }}>
              Elle ne sera donnée à une personne sinistrée qu'après votre accord.
            </span>
          </section>
        )}

        {(['materiel', 'competences'] as const).filter((t) => actives.includes(t)).map((t) => (
          <ChoixPrecisions
            key={t}
            type={t}
            choisies={precisions[t]}
            onBasculer={(texte) => basculerPrecision(t, texte)}
            onAjouter={(saisie) => ajouterPrecision(t, saisie)}
            aide={
              t === 'materiel'
                ? 'Touchez tout ce que vous êtes prêt(e) à prêter. En crise, vigiPop s’en sert pour vous solliciter à bon escient.'
                : 'Touchez tout ce que vous savez faire. Votre mairie verra que c’est vous qui le déclarez : elle peut vous demander un justificatif.'
            }
          />
        ))}
      </main>

      <footer style={{ position: 'sticky', bottom: 0, padding: '12px 20px calc(18px + env(safe-area-inset-bottom))', background: 'var(--blanc)', borderTop: '1px solid var(--bordure)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <button type="button" className="bouton bouton--principal" style={{ fontSize: 18 }} onClick={valider} disabled={actives.length === 0 || adresseManquante}>
          {enCrise ? (disponible ? 'Enregistrer mes types d’aide' : 'Je suis disponible maintenant') : 'Enregistrer mes offres'}
        </button>
        {adresseManquante && (
          <span className="texte-doux" style={{ textAlign: 'center' }}>
            Hébergement : choisissez l'adresse du logement dans la liste pour continuer.
          </span>
        )}
        {!adresseManquante && aPreciser.length > 0 && (
          <span className="texte-doux" style={{ textAlign: 'center' }}>
            {aPreciser.map((t) => (t === 'materiel' ? 'Quel matériel' : 'Quelles compétences')).join(' ? ')} ? Précisez dans la liste si vous le pouvez.
          </span>
        )}
        {enCrise && disponible && (
          <button
            type="button"
            className="bouton bouton--contour"
            onClick={() => {
              seRendreIndisponible()
              navigate('/accueil')
            }}
          >
            Je ne suis plus disponible
          </button>
        )}
        {actives.length === 0 && (
          <span className="texte-doux" style={{ fontSize: 12, textAlign: 'center' }}>
            Choisissez au moins une façon d'aider.
          </span>
        )}
        {premiereFois && (
          <Link to="/accueil" style={{ textAlign: 'center', fontWeight: 600, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            Plus tard
          </Link>
        )}
      </footer>
    </div>
  )
}
