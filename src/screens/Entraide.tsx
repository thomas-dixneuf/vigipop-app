import { Link } from 'react-router-dom'
import Bandeau112 from '../components/Bandeau112.tsx'
import BarreNav from '../components/BarreNav.tsx'
import Icone from '../components/Icone.tsx'
import MerciAidant from '../components/MerciAidant.tsx'
import MessagesMairie from '../components/MessagesMairie.tsx'
import PropositionHebergement from '../components/PropositionHebergement.tsx'
import ReseauEntraide from '../components/ReseauEntraide.tsx'
import SollicitationEntraide from '../components/SollicitationEntraide.tsx'
import { ressources as toutesRessources } from '../data/fictif.ts'
import { estTypePrecision } from '../data/precisions.ts'
import { useAppState } from '../state/AppState.tsx'

// Comment l'entraide est organisée : toujours par la mairie, jamais sans l'accord de l'aidant
const etapes = [
  'Vous dites ce que vous pourriez offrir : un logement, un véhicule, du matériel, du temps.',
  'En crise, la mairie vous propose seulement ce qui correspond. Vous acceptez ou vous refusez.',
  'Vos coordonnées ne sont données qu’après votre accord. La mairie suit chaque aide jusqu’au bout.',
]

// Onglet « Entraide » : même place en veille et en crise, pour que l'aide entre voisins se voie tous les jours
export default function Entraide() {
  const { mode, utilisateur, ressources, offresEnregistrees, disponible, mission, missionServeur, accueil, precisions } = useAppState()
  const enCrise = mode === 'crise'
  const mesOffres = offresEnregistrees ? toutesRessources.filter((r) => ressources.includes(r.id)) : []

  return (
    <div className="ecran">
      <header style={{ padding: '20px 20px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 style={{ fontSize: 30 }}>Entraide</h1>
        <span className="texte-doux" style={{ fontSize: 14 }}>Entre voisins, organisée par votre mairie</span>
      </header>
      <main className="contenu">
        <MerciAidant />
        <MessagesMairie />

        {enCrise && utilisateur && (
          <>
            <PropositionHebergement />
            <SollicitationEntraide />
            <Link to={disponible ? '/mission' : '/aider'} className="bloc apparait" style={{ background: 'var(--bleu-clair)', color: 'var(--bleu-nuit)', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, minHeight: 92 }}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span className="titre" style={{ fontSize: 24, color: 'inherit' }}>{mission === 'acceptee' ? 'Ma mission' : disponible ? 'Vous êtes disponible' : 'Je veux aider'}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu-fonce)' }}>
                  {mission === 'acceptee'
                    ? 'Acceptée · voir le rendez-vous'
                    : disponible
                      ? missionServeur
                        ? 'Une mission vous est proposée'
                        : 'La mairie vous proposera une mission qui vous correspond'
                      : 'Me rendre disponible pour la mairie'}
                </span>
              </span>
              <span style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--blanc)', color: 'var(--bleu)' }}>
                <Icone nom="chevron" taille={22} />
              </span>
            </Link>
          </>
        )}

        {enCrise && !utilisateur && (
          <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
            <strong style={{ fontSize: 17, color: 'var(--bleu-nuit)' }}>Vous voulez aider ?</strong>
            <span style={{ fontSize: 15, lineHeight: 1.45 }}>
              Pour proposer votre aide, créez un compte en une minute : la mairie doit savoir qui vient. Pour demander de l’aide, aucun compte
              n’est nécessaire.
            </span>
            <Link to="/inscription" className="bouton bouton--principal">
              Créer un compte pour aider
            </Link>
          </section>
        )}

        <ReseauEntraide />

        {utilisateur && (
          <section aria-labelledby="titre-mes-offres" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 id="titre-mes-offres" className="titre-section">Ce que je peux offrir</h2>
            {mesOffres.length === 0 ? (
              <div className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
                <span style={{ fontSize: 15, lineHeight: 1.45 }}>
                  Vous n’avez encore rien indiqué. Une chambre libre, une voiture, une pompe ou quelques heures : tout compte.
                </span>
                <Link to="/aider" className="bouton bouton--principal">
                  Dire ce que je peux offrir
                </Link>
              </div>
            ) : (
              <div className="liste">
                {mesOffres.map((r) => (
                  <Link key={r.id} to="/aider" className="ligne">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Icone nom="valide" taille={18} couleur="var(--bleu)" epaisseur={2.6} />
                      <strong>{r.label}</strong>
                    </span>
                    <span className="texte-doux">{r.id === 'heb'
                        ? `${accueil.places} place${accueil.places > 1 ? 's' : ''}`
                        : estTypePrecision(r.id)
                          ? precisions[r.id].length > 2
                            ? `${precisions[r.id].slice(0, 2).join(', ')} et ${precisions[r.id].length - 2} de plus`
                            : precisions[r.id].join(', ') || 'À préciser'
                          : ''}</span>
                  </Link>
                ))}
                <Link to="/aider" className="ligne" style={{ color: 'var(--bleu)', fontWeight: 600 }}>
                  Modifier ce que je peux offrir
                  <span className="chevron"><Icone nom="chevron" taille={18} /></span>
                </Link>
              </div>
            )}
          </section>
        )}

        <section aria-labelledby="titre-comment" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="titre-comment" className="titre-section">Comment ça marche</h2>
          <ol className="liste" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {etapes.map((texte, i) => (
              <li key={i} className="ligne" style={{ justifyContent: 'flex-start', alignItems: 'flex-start' }}>
                <span aria-hidden="true" style={{ width: 28, height: 28, flexShrink: 0, borderRadius: 14, background: 'var(--bleu-voile)', color: 'var(--bleu-nuit)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600 }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: 14.5, lineHeight: 1.45 }}>{texte}</span>
              </li>
            ))}
          </ol>
        </section>

        {enCrise && <Bandeau112 />}
      </main>
      <BarreNav />
    </div>
  )
}
