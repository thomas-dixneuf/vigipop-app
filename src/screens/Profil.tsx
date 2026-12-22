import { Link, useNavigate } from 'react-router-dom'
import BarreNav from '../components/BarreNav.tsx'
import BoutonInstallerApp from '../components/BoutonInstallerApp.tsx'
import Icone from '../components/Icone.tsx'
import { relaisDisponible } from '../relais/transport.ts'
import { useInstallationPossible } from '../outils/installation.ts'
import { serveur } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

const ligne = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  minHeight: 56,
  padding: '0 16px',
  textDecoration: 'none',
  color: 'var(--texte)',
  fontSize: 15,
  fontWeight: 600,
  background: 'none',
  border: 'none',
  width: '100%',
  textAlign: 'left',
} as const

const interrupteur = { display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.4, minHeight: 44 } as const
const caseACocher = { width: 24, height: 24, marginTop: 2, flexShrink: 0, accentColor: 'var(--bleu)' } as const

// Version simple du profil : la page complète (offres et prêts) viendra ensuite
export default function Profil() {
  const navigate = useNavigate()
  const installable = useInstallationPossible()
  const { utilisateur, mode, lancerVisite, deconnecter, communeAffichee, geoloc, activerGeoloc, statsPassage, choisirStatsPassage, simulerCompteEfface } = useAppState()

  const revoirVisite = () => {
    lancerVisite()
    navigate('/accueil')
  }

  return (
    <div className="ecran">
      <header style={{ padding: '20px 20px 8px' }}>
        <h1 style={{ fontSize: 30 }}>Mon profil</h1>
      </header>
      <main className="contenu">
        {utilisateur ? (
          <Link
            to="/profil/infos"
            className="carte"
            aria-label={`Mes informations : ${utilisateur.prenom || 'Mon compte'}, ${utilisateur.telephone}. Voir et modifier`}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, textDecoration: 'none', color: 'var(--texte)' }}
          >
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 18, fontWeight: 600 }}>{[utilisateur.prenom, utilisateur.nom].filter(Boolean).join(' ') || 'Mon compte'}</span>
              <span className="texte-doux">
                {utilisateur.telephone} · {utilisateur.commune || communeAffichee}
              </span>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu)', marginTop: 4 }}>Voir et modifier mes informations</span>
            </span>
            <Icone nom="chevron" taille={18} couleur="var(--texte-doux)" />
          </Link>
        ) : (
          <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
            <span style={{ fontSize: 15, lineHeight: 1.4 }}>
              Créez un compte pour aider vos voisins et pour que votre mairie puisse vous joindre en cas de crise.
            </span>
            <Link to="/inscription" className="bouton bouton--principal">
              Créer mon compte
            </Link>
            <Link to="/connexion" style={{ textAlign: 'center', fontWeight: 600, minHeight: 44 }}>
              J'ai déjà un compte
            </Link>
          </section>
        )}

        <section className="carte" style={{ padding: 0, borderRadius: 16 }}>
          <Link to="/aider" style={{ ...ligne, borderBottom: mode === 'veille' || relaisDisponible ? '1px solid var(--bleu-voile)' : 'none' }}>
            Ce que je peux offrir à mes voisins
            <Icone nom="chevron" taille={18} couleur="var(--texte-doux)" />
          </Link>
          {relaisDisponible && (
            <Link to="/relais" style={{ ...ligne, borderBottom: mode === 'veille' ? '1px solid var(--bleu-voile)' : 'none' }}>
              Relais sans réseau
              <Icone nom="chevron" taille={18} couleur="var(--texte-doux)" />
            </Link>
          )}
          {mode === 'veille' && (
            <button type="button" onClick={revoirVisite} style={ligne}>
              Revoir la visite guidée
              <Icone nom="chevron" taille={18} couleur="var(--texte-doux)" />
            </button>
          )}
        </section>

        <section className="carte" aria-labelledby="titre-localisation" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
          <h2 id="titre-localisation" style={{ fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' }}>
            Localisation
          </h2>
          <label style={interrupteur}>
            <input type="checkbox" checked={geoloc} onChange={(e) => activerGeoloc(e.target.checked)} style={caseACocher} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong>Services de la ville où je suis</strong>
              <span className="texte-doux">
                En visite, vigiPop affiche les lieux, risques et alertes de la ville si elle l'utilise. La position sert seulement à trouver
                la ville et n'est jamais enregistrée.
              </span>
            </span>
          </label>
          {/* Accord distinct, jamais coché d'office, sans effet sur le service : à valider avec la CNIL avant tout usage réel */}
          <label style={{ ...interrupteur, opacity: geoloc ? 1 : 0.6 }}>
            <input
              type="checkbox"
              checked={geoloc && statsPassage}
              disabled={!geoloc}
              onChange={(e) => choisirStatsPassage(e.target.checked)}
              style={caseACocher}
            />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong>Statistiques de fréquentation anonymes (facultatif)</strong>
              <span className="texte-doux">
                Aider les communes à connaître la fréquentation de certains lieux, par des chiffres regroupés : jamais votre identité ni
                votre trajet. Sans effet sur le service. Prototype : rien n'est collecté.
              </span>
            </span>
          </label>
        </section>

        {installable && (
          <section className="carte" aria-labelledby="titre-installer" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
            <h2 id="titre-installer" style={{ fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' }}>
              Installer vigiPop
            </h2>
            <span className="texte-doux">
              L'app s'ouvre dans sa propre fenêtre, avec son icône sur le bureau ou l'écran d'accueil, et reste utilisable sans réseau.
            </span>
            <BoutonInstallerApp className="bouton bouton--principal" />
          </section>
        )}

        {utilisateur && (
          <button type="button" onClick={deconnecter} className="bouton bouton--contour" style={{ minHeight: 48, fontSize: 15 }}>
            Se déconnecter
          </button>
        )}
        {/* Démo seulement : ce que voit un habitant dont le compte a été effacé après 3 ans sans ouverture */}
        {utilisateur && !serveur && (
          <button
            type="button"
            onClick={() => {
              simulerCompteEfface()
              navigate('/')
            }}
            style={{ alignSelf: 'center', minHeight: 44, padding: '0 16px', borderRadius: 22, border: '1px dashed var(--texte-doux)', background: 'transparent', color: 'var(--texte-doux)', fontSize: 13, fontWeight: 600 }}
          >
            Démo : compte effacé après 3 ans sans ouverture
          </button>
        )}
      </main>
      <BarreNav />
    </div>
  )
}
