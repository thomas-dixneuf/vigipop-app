import { Link, useNavigate } from 'react-router-dom'
import BoutonDemo from '../components/BoutonDemo.tsx'
import BoutonInstallerApp from '../components/BoutonInstallerApp.tsx'
import Icone from '../components/Icone.tsx'
import Logo from '../components/Logo.tsx'
import Ondes from '../components/Ondes.tsx'
import { useAppState } from '../state/AppState.tsx'

const lienClair = { color: 'var(--bleu-clair)', fontSize: 15, fontWeight: 400, minHeight: 44, display: 'flex', alignItems: 'center', textUnderlineOffset: 4, textDecorationColor: 'rgba(178, 216, 222, 0.45)' } as const

export default function Lancement() {
  const navigate = useNavigate()
  const { utilisateur, mode, alerte, geoloc, activerGeoloc, geolocProposee, repondreGeoloc, compteEfface, oublierCompteEfface } = useAppState()
  // Sans compte, seul le mode crise ouvre l'app (accès d'urgence)
  const urgenceSansCompte = !utilisateur && mode === 'crise'
  const propositionGeoloc = !urgenceSansCompte && !geoloc && !geolocProposee
  const compact = urgenceSansCompte || propositionGeoloc
  const haut = compact ? 32 : 96
  const tailleLogo = compact ? 160 : 280

  return (
    <div
      className="ecran ecran--sombre"
      style={{ position: 'relative', overflow: 'hidden', alignItems: 'center', justifyContent: 'space-between', padding: `${haut}px 28px 32px`, gap: 24 }}
    >
      {/* Les ondes partent du logo ; pas en accès d'urgence (écran plein et lisible) */}
      {!urgenceSansCompte && <Ondes x="50%" y={`${haut + tailleLogo / 2}px`} nombre={16} ecart={compact ? 26 : 32} />}
      <div style={{ position: 'relative' }}>
        <Logo taille={tailleLogo} slogan />
      </div>

      {compteEfface && !utilisateur && (
        // Compte effacé après 3 ans sans ouverture de l'app et deux rappels (RGPD, migration 0016)
        <section aria-labelledby="titre-compte-efface" style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 16, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 24px 60px -24px rgba(4, 24, 36, 0.6)' }}>
          <h2 id="titre-compte-efface" style={{ fontSize: 21 }}>
            Votre compte a été effacé
          </h2>
          <span style={{ fontSize: 14, lineHeight: 1.4 }}>
            L'app n'avait pas été ouverte depuis 3 ans. Après deux rappels, votre compte a été effacé comme le prévoit notre
            politique de confidentialité (RGPD). En cas de crise, vous pouvez toujours demander de l'aide <strong>sans compte</strong>.
          </span>
          <Link to="/inscription" state={{ compteEfface: true }} className="bouton bouton--principal" onClick={oublierCompteEfface}>
            Recréer mon compte (1 minute)
          </Link>
          <button type="button" className="bouton bouton--contour" onClick={oublierCompteEfface}>
            Plus tard
          </button>
        </section>
      )}

      {urgenceSansCompte ? (
        <section role="alert" style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 16, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 8, borderLeft: '4px solid var(--urgence)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--urgence)' }}>
            <Icone nom="alerte" taille={16} epaisseur={2.4} />
            Mode crise activé par la mairie
          </span>
          <span className="titre" style={{ fontSize: 21, lineHeight: 1.2 }}>{alerte?.titre}</span>
          <span style={{ fontSize: 14, lineHeight: 1.4 }}>
            Vous pouvez demander de l'aide <strong>sans créer de compte</strong>.
          </span>
        </section>
      ) : propositionGeoloc ? (
        // Dès la première ouverture : refusable, et jamais un passage obligé (le 112 reste en dessous)
        <section
          aria-labelledby="titre-geoloc"
          style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 16, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 24px 60px -24px rgba(4, 24, 36, 0.6)' }}
        >
          <h2 id="titre-geoloc" style={{ fontSize: 21, lineHeight: 1.2 }}>
            Voir les secours de la ville où vous êtes ?
          </h2>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--texte-doux)' }}>
            Vigipop vous montre les lieux d'accueil et les alertes de la commune où vous êtes, même en visite. Votre position sert
            seulement à trouver la commune : elle n'est jamais enregistrée.
          </span>
          <button type="button" className="bouton bouton--principal" onClick={() => repondreGeoloc(true)}>
            Autoriser la localisation
          </button>
          <button type="button" className="bouton bouton--contour" onClick={() => repondreGeoloc(false)}>
            Plus tard
          </button>
        </section>
      ) : (
        <p className="titre" style={{ textAlign: 'center', fontSize: 24, fontWeight: 400, lineHeight: 1.35, color: 'var(--blanc)', maxWidth: 320 }}>
          Signaler sa situation, trouver de l'aide, aider ses voisins.
        </p>
      )}

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        {utilisateur ? (
          <Link to="/accueil" className="bouton bouton--clair" style={{ width: '100%', fontSize: 18 }}>
            {utilisateur.prenom ? `Continuer, ${utilisateur.prenom}` : 'Continuer'}
          </Link>
        ) : urgenceSansCompte ? (
          <>
            <Link to="/signaler" className="bouton bouton--urgence" style={{ width: '100%', fontSize: 18 }}>
              J'ai besoin d'aide
            </Link>
            <Link to="/accueil" className="bouton bouton--clair" style={{ width: '100%', fontSize: 16 }}>
              Voir les consignes et lieux ouverts
            </Link>
            <Link to="/inscription" style={lienClair}>
              Créer un compte pour aider
            </Link>
          </>
        ) : (
          <>
            <Link to="/inscription" className="bouton bouton--clair" style={{ width: '100%', fontSize: 18 }}>
              Créer mon compte
            </Link>
            <Link to="/connexion" style={lienClair}>
              J'ai déjà un compte
            </Link>
            <Link to="/carte" style={lienClair}>
              Voir la carte des secours
            </Link>
            {/* De passage, ou sa ville n'a pas Vigipop : la carte montre les services de la ville où l'on est */}
            {!geoloc && geolocProposee && (
              <button
                type="button"
                style={{ ...lienClair, background: 'none', border: 'none', textAlign: 'center', justifyContent: 'center' }}
                onClick={() => {
                  activerGeoloc(true)
                  navigate('/carte')
                }}
              >
                De passage ? Voir les services de la ville où je suis
              </button>
            )}
          </>
        )}

        {/* Ordinateur ou Android ouvert dans Chrome / Edge : l'app s'installe comme un logiciel (pas en accès d'urgence) */}
        {!urgenceSansCompte && <BoutonInstallerApp style={{ ...lienClair, background: 'none', border: 'none', justifyContent: 'center' }} />}
        {/* Le 112 reste joignable même sans compte et sans crise déclarée */}
        <a href="tel:112" style={{ ...lienClair, color: 'var(--blanc)', fontSize: 14, textDecoration: 'none', marginTop: 4 }}>
          Danger immédiat ?&nbsp;<strong style={{ color: 'var(--consigne)' }}>Appelez le 112</strong>
        </a>
        {!utilisateur && <BoutonDemo sombre />}
      </div>
    </div>
  )
}
