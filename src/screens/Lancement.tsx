import { Link } from 'react-router-dom'
import BoutonInstallerApp from '../components/BoutonInstallerApp.tsx'
import Icone from '../components/Icone.tsx'
import { LogoVertical } from '../components/Logo.tsx'
import Anneaux, { Pulsation } from '../components/Ondes.tsx'
import { serveur } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'


export default function Lancement() {
  const { utilisateur, mode, alerte, geoloc, geolocProposee, repondreGeoloc, compteEfface, oublierCompteEfface, basculerMode } = useAppState()
  // Sans compte, seul le mode crise ouvre l'app (accès d'urgence)
  const urgenceSansCompte = !utilisateur && mode === 'crise'
  const propositionGeoloc = !urgenceSansCompte && !geoloc && !geolocProposee
  const compact = urgenceSansCompte || propositionGeoloc
  const haut = compact ? 32 : 48
  // Symbole au-dessus du nom : le symbole fait la moitié de la largeur du logo
  const tailleLogo = compact ? 96 : 140
  const largeurLogo = tailleLogo * 2
  // Accès d'urgence : écran sombre, plein et lisible, sans motif ; sinon l'écran de marque, plein Bleu VigiPop
  const sombre = urgenceSansCompte
  const lienClair = {
    color: sombre ? 'var(--bleu-clair)' : 'var(--blanc)',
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
      {/* Ouverture : le logo rebondit, les anneaux jaillissent puis s'arrêtent */}
      {!sombre && (
        <Anneaux
          x="50%"
          y={`${haut + tailleLogo / 2}px`}
          rayon={Math.round(tailleLogo * 1.5)}
          nombre={3}
          couleurs={['rgba(255, 255, 255, 0.05)', 'rgba(255, 255, 255, 0.035)', 'rgba(255, 255, 255, 0.025)']}
          entree={{ debut: 0.7, rayonDepart: tailleLogo / 2 }}
        />
      )}
      <div className={sombre ? 'apparait' : 'logo-entree'} style={{ position: 'relative', zIndex: 6 }}>
        {/* Démonstration seulement (sans serveur) : un double toucher sur le logo simule la crise, sans bouton visible */}
        <div onDoubleClick={serveur ? undefined : basculerMode}>
          <span className="logo-sur-bleu" style={{ display: 'block' }}>
            <LogoVertical largeur={largeurLogo} fond="fonce" />
          </span>
        </div>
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
            VigiPop vous montre les lieux d'accueil et les alertes de la commune où vous êtes, même en visite. Votre position sert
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
          <p style={{ textAlign: 'center', fontSize: 16, lineHeight: 1.5, color: 'var(--bleu-voile)', maxWidth: 300 }}>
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
            {/* Sans compte, partout en France : les risques de sa commune et le plan du foyer (choix de Thomas, 01/01/2027) */}
            <Link to="/preparer" className="bouton bouton--principal" style={{ width: '100%', fontSize: 18 }}>
              Me préparer, sans compte
            </Link>
            <Link to="/inscription" className="bouton bouton--contour" style={{ width: '100%' }}>
              Créer mon compte
            </Link>
            <Link to="/connexion" style={{ ...lienClair, marginTop: -4 }}>
              J'ai déjà un compte
            </Link>
            {/* Sans compte, à tout moment : un bouton à contour, distinct des liens de compte ; « De passage ? » est proposé sur la carte */}
            <Link to="/carte" className="bouton bouton--contour" style={{ width: '100%', marginTop: 4 }}>
              <Icone nom="carte" taille={20} />
              Voir la carte des secours
            </Link>
          </>
        )}

        {/* Ordinateur ou Android ouvert dans Chrome / Edge : l'app s'installe comme un logiciel (pas en accès d'urgence) */}
        {!urgenceSansCompte && <BoutonInstallerApp style={{ ...lienClair, background: 'none', border: 'none', justifyContent: 'center' }} />}
        {/* Le 112 reste joignable même sans compte et sans crise déclarée */}
        <a href="tel:112" style={{ ...lienClair, color: 'var(--blanc)', fontWeight: 500, fontSize: 14, textDecoration: 'none', marginTop: 4, gap: 8 }}>
          Danger immédiat ?
          {/* Rouge du 112 en pastille : lisible sur le fond bleu comme sur le fond sombre */}
          <strong style={{ background: 'var(--danger)', color: 'var(--blanc)', borderRadius: 999, padding: '4px 12px' }}>Appelez le 112</strong>
        </a>
      </div>
    </div>
  )
}
