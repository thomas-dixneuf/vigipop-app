import { Link, useNavigate } from 'react-router-dom'
import BarreNav from '../components/BarreNav.tsx'
import BandeauVille from '../components/BandeauVille.tsx'
import BoutonDemo from '../components/BoutonDemo.tsx'
import VisiteGuidee from '../components/VisiteGuidee.tsx'
import { useAppState } from '../state/AppState.tsx'
import EnTete from '../components/EnTete.tsx'
import Icone from '../components/Icone.tsx'
import { lieuxDemo, risques as risquesDemo } from '../data/fictif.ts'
import { etatAlertes } from '../outils/alertes.ts'
import { serveur } from '../services/serveur.ts'

export default function AccueilVeille() {
  const navigate = useNavigate()
  const { visiteAFaire, lieux, risques, utilisateur, ressources, offresEnregistrees, apresCrise, repondreApresCrise, communeVisitee, communeNonPartenaire } = useAppState()
  // Seulement ce que la mairie a renseigné (les exemples fictifs restent pour le mode démo)
  const lieuxAccueil = (lieux ?? (serveur ? [] : lieuxDemo)).filter((l) => l.type === 'accueil').slice(0, 2)
  const risquesCommune = risques ?? (serveur ? [] : risquesDemo)

  // Préparation : chaque étape vaut autant ; la prochaine non faite est proposée
  const etapes = [
    { faite: !!utilisateur, texte: 'Créez votre compte', lien: '/inscription' },
    { faite: offresEnregistrees && ressources.length > 0, texte: 'Indiquez ce que vous pourriez offrir ou prêter', lien: '/aider' },
    { faite: etatAlertes() === 'granted', texte: 'Activez les alertes sur ce téléphone', lien: '/notifications' },
  ]
  const faites = etapes.filter((e) => e.faite).length
  const prochaine = etapes.find((e) => !e.faite)

  return (
    <div className="ecran">
      {visiteAFaire && <VisiteGuidee />}
      <EnTete />
      <main className="contenu">
        {apresCrise && (
          <section role="alert" className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--bleu)', borderWidth: 2 }}>
            <strong style={{ fontSize: 17, color: 'var(--bleu-nuit)' }}>La crise est terminée. Avez-vous encore besoin d'aide ?</strong>
            <span className="texte-doux" style={{ lineHeight: 1.4 }}>
              Votre demande a été close avec la fin de la crise. Si votre situation n'est pas réglée, dites-le à la mairie.
            </span>
            <button
              type="button"
              className="bouton bouton--principal"
              onClick={() => navigate('/signaler')}
            >
              Oui, mettre à jour ma situation
            </button>
            <button type="button" className="bouton bouton--contour" onClick={() => repondreApresCrise(false)}>
              Non, tout va bien
            </button>
          </section>
        )}

        <BandeauVille proposer />

        {communeNonPartenaire ? (
          <section data-visite="alerte" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: 'var(--bleu-nuit)' }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--texte-doux)' }} />
              {communeNonPartenaire} n'utilise pas encore Vigipop
            </span>
            <span className="texte-doux" style={{ lineHeight: 1.5, paddingLeft: 16 }}>
              Vous pouvez déjà préparer votre foyer et dire ce que vous pourriez offrir. Les lieux d'accueil s'afficheront ici dès que votre mairie
              rejoindra Vigipop.
            </span>
          </section>
        ) : (
          <section data-visite="alerte" role="status" style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, flexShrink: 0, borderRadius: 4, background: '#2f9e6e', transform: 'translateY(-1px)' }} />
            <span className="texte-doux" style={{ fontSize: 14, lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--bleu-nuit)', fontWeight: 600 }}>Aucune alerte en cours.</strong>{' '}
              {communeVisitee ? `La mairie de ${communeVisitee.nom} vous préviendra ici en cas de crise.` : 'Votre mairie vous préviendra ici en cas de crise.'}
            </span>
          </section>
        )}

        {/* Préparation : trois gestes simples, cochés au fur et à mesure (pas de jauge en pourcentage) */}
        <section data-visite="preparation" aria-labelledby="titre-preparation" className="carte" style={{ padding: '18px 16px 8px', boxShadow: 'var(--ombre)' }}>
          <h2 id="titre-preparation" style={{ fontSize: 20, margin: '0 0 6px' }}>
            {prochaine ? 'Se préparer, en trois gestes' : 'Vous êtes prêt(e)'}
          </h2>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label={`${faites} sur ${etapes.length} faits`}>
            {etapes.map((e, i) => {
              const suivante = e === prochaine
              const contenu = (
                <>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 26,
                      height: 26,
                      flexShrink: 0,
                      borderRadius: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                      fontWeight: 600,
                      background: e.faite ? 'var(--bleu-nuit)' : suivante ? 'var(--cyan)' : 'transparent',
                      border: e.faite || suivante ? 'none' : '1px solid var(--bordure)',
                      color: e.faite ? 'var(--blanc)' : 'var(--bleu-nuit)',
                    }}
                  >
                    {e.faite ? <Icone nom="valide" taille={14} epaisseur={3} /> : i + 1}
                  </span>
                  <span style={{ flex: 1, fontSize: 15, lineHeight: 1.4, color: e.faite ? 'var(--texte-doux)' : 'var(--texte)', fontWeight: suivante ? 600 : 400 }}>
                    {e.texte}
                    {e.faite && <span className="sr-only"> (fait)</span>}
                  </span>
                  {!e.faite && <Icone nom="chevron" taille={18} couleur="var(--texte-doux)" />}
                </>
              )
              return (
                <li key={e.lien} style={{ borderTop: i ? '1px solid var(--filet)' : 'none' }}>
                  {e.faite ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52 }}>{contenu}</span>
                  ) : (
                    <Link to={e.lien} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, textDecoration: 'none' }}>
                      {contenu}
                    </Link>
                  )}
                </li>
              )
            })}
          </ol>
          {!prochaine && (
            <Link to="/aider" className="texte-doux" style={{ display: 'flex', alignItems: 'center', minHeight: 44 }}>
              Modifier ce que je peux offrir
            </Link>
          )}
        </section>

        {risquesCommune.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h2 className="titre-section">{communeVisitee ? `Les risques à ${communeVisitee.nom}` : 'Les risques de ma commune'}</h2>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--texte)' }}>{risquesCommune.join(' · ')}</p>
          </section>
        )}

        {lieuxAccueil.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 className="titre-section">Lieux d'accueil prévus</h2>
            <div className="liste">
              {lieuxAccueil.map((l) => (
                <Link key={l.id} to="/carte" className="ligne">
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <strong>{l.nom}</strong>
                    <span className="texte-doux">{l.adresse || l.distance}</span>
                  </span>
                  <span className="chevron"><Icone nom="chevron" taille={18} /></span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Hors crise, pas de signalement : le 112 reste le bon réflexe */}
        <a
          href="tel:112"
          data-visite="signaler"
          style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 12, color: 'var(--texte-doux)', fontSize: 14, lineHeight: 1.45, minHeight: 44, padding: '4px 2px' }}
        >
          <Icone nom="telephone" couleur="var(--danger)" epaisseur={1.8} />
          <span>
            {communeNonPartenaire ? 'Vigipop ne couvre pas encore votre commune.' : `Pas de crise en cours ${communeVisitee ? 'ici' : 'sur votre commune'}.`} En cas d'urgence, appelez le{' '}
            <strong style={{ color: 'var(--danger)', fontWeight: 700 }}>112</strong>.
          </span>
        </a>

        <BoutonDemo />
      </main>
      <BarreNav />
    </div>
  )
}
