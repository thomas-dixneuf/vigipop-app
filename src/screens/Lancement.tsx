import { Link, useNavigate } from 'react-router-dom'
import BoutonDemo from '../components/BoutonDemo.tsx'
import BoutonInstallerApp from '../components/BoutonInstallerApp.tsx'
import Icone from '../components/Icone.tsx'
import Logo from '../components/Logo.tsx'
import Anneaux, { Pulsation, Rideau } from '../components/Ondes.tsx'
import { useAppState } from '../state/AppState.tsx'


export default function Lancement() {
  const navigate = useNavigate()
  const { utilisateur, mode, alerte, geoloc, activerGeoloc, geolocProposee, repondreGeoloc, compteEfface, oublierCompteEfface } = useAppState()
  // Sans compte, seul le mode crise ouvre l'app (accès d'urgence)
  const urgenceSansCompte = !utilisateur && mode === 'crise'
  const propositionGeoloc = !urgenceSansCompte && !geoloc && !geolocProposee
  const compact = urgenceSansCompte || propositionGeoloc
  const haut = compact ? 32 : 96
  const tailleLogo = compact ? 112 : 180
  // Accès d'urgence : écran sombre, plein et lisible, sans motif ; sinon l'écran de marque
  const sombre = urgenceSansCompte
  const lienClair = {
    color: sombre ? 'var(--bleu-clair)' : 'var(--bleu-nuit)',
    fontSize: 15,
    fontWeight: 600,
    minHeight: 44,
    display: 'flex',
    alignItems: 'center',
    textUnderlineOffset: 4,
  } as const

  return (
    <div
      className={`ecran ${sombre ? 'ecran--sombre' : 'ecran--marque'}`}
      style={{ position: 'relative', overflow: 'hidden', alignItems: 'center', justifyContent: 'space-between', padding: `${haut}px 28px 32px`, gap: 24 }}
    >
      {/* Ouverture : l'aplat bleu se resserre dans le logo, le logo rebondit, les anneaux jaillissent puis s'arrêtent */}
      {!sombre && (
        <Anneaux
          x="50%"
          y={`${haut + tailleLogo / 2}px`}
          rayon={Math.round(tailleLogo * 1.5)}
          nombre={3}
          couleurs={['#dcf0f5', '#cde8ef', '#bfe1ea']}
          entree={{ debut: 0.7, rayonDepart: tailleLogo / 2 }}
        />
      )}
      {!sombre && <Rideau x="50%" y={`${haut + tailleLogo / 2}px`} rayonFinal={tailleLogo / 2} />}
      <div className={sombre ? 'apparait' : 'logo-entree'} style={{ position: 'relative', zIndex: 6, borderRadius: tailleLogo / 4, boxShadow: '0 30px 60px -24px rgba(14, 58, 82, 0.55)' }}>
        <Logo taille={tailleLogo} />
      </div>

      {compteEfface && !utilisateur && (
        // Compte effacé après 3 ans sans ouverture de l'app et deux rappels (RGPD, migration 0016)
        <section aria-labelledby="titre-compte-efface" style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 22, padding: '22px 20px 18px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: 'var(--ombre)' }}>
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
        <section role="alert" style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 16, padding: '18px 20px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10, borderLeft: '4px solid var(--danger)' }}>
          {/* Même repère rouge que « Crise en cours » sur l'accueil */}
          <span className="pastille-crise">
            <Pulsation couleur="var(--blanc)" taille={16} />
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
          style={{ width: '100%', background: 'var(--blanc)', color: 'var(--texte)', borderRadius: 22, padding: '22px 20px 18px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: 'var(--ombre)' }}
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
        <div className="apparait" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, animationDelay: '0.15s' }}>
          {/* Signature de la marque */}
          <p className="titre" style={{ textAlign: 'center', fontSize: 40, maxWidth: 320 }}>
            Ensemble,
            <br />
            face à l'imprévu.
          </p>
          <p style={{ textAlign: 'center', fontSize: 16, lineHeight: 1.5, color: 'var(--texte-doux)', maxWidth: 300 }}>
            Signaler sa situation, trouver de l'aide, aider ses voisins.
          </p>
        </div>
      )}

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        {utilisateur ? (
          <Link to="/accueil" className="bouton bouton--principal" style={{ width: '100%', fontSize: 18 }}>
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
            <Link to="/inscription" className="bouton bouton--principal" style={{ width: '100%', fontSize: 18 }}>
              Créer mon compte
            </Link>
            <Link to="/connexion" style={{ ...lienClair, marginTop: -4 }}>
              J'ai déjà un compte
            </Link>
            {/* Sans compte, à tout moment : deux tuiles, à part des liens de compte */}
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: !geoloc && geolocProposee ? '1fr 1fr' : '1fr', gap: 10, marginTop: 6 }}>
              <Link to="/carte" className="bloc bloc--blanc tuile-lancement">
                <span className="tuile-lancement__icone"><Icone nom="carte" taille={22} /></span>
                <strong>Carte des secours</strong>
                <span className="texte-doux">Sans compte</span>
              </Link>
              {/* De passage, ou sa ville n'a pas Vigipop : la carte montre les services de la ville où l'on est */}
              {!geoloc && geolocProposee && (
                <button
                  type="button"
                  className="bloc bloc--blanc tuile-lancement"
                  onClick={() => {
                    activerGeoloc(true)
                    navigate('/carte')
                  }}
                >
                  <span className="tuile-lancement__icone"><Icone nom="pin" taille={22} /></span>
                  <strong>De passage ?</strong>
                  <span className="texte-doux">Services de la ville où je suis</span>
                </button>
              )}
            </div>
          </>
        )}

        {/* Ordinateur ou Android ouvert dans Chrome / Edge : l'app s'installe comme un logiciel (pas en accès d'urgence) */}
        {!urgenceSansCompte && <BoutonInstallerApp style={{ ...lienClair, background: 'none', border: 'none', justifyContent: 'center' }} />}
        {/* Le 112 reste joignable même sans compte et sans crise déclarée */}
        <a href="tel:112" style={{ ...lienClair, color: sombre ? 'var(--blanc)' : 'var(--texte)', fontWeight: 500, fontSize: 14, textDecoration: 'none', marginTop: 4 }}>
          Danger immédiat ?&nbsp;<strong style={{ color: sombre ? 'var(--consigne)' : 'var(--danger)' }}>Appelez le 112</strong>
        </a>
        {!utilisateur && <BoutonDemo sombre={sombre} />}
      </div>
    </div>
  )
}
