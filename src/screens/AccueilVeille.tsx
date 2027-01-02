import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BarreNav from '../components/BarreNav.tsx'
import BandeauVille from '../components/BandeauVille.tsx'
import BoutonDemo from '../components/BoutonDemo.tsx'
import MessagePreparation from '../components/MessagePreparation.tsx'
import MerciAidant from '../components/MerciAidant.tsx'
import ReseauEntraide from '../components/ReseauEntraide.tsx'
import VisiteGuidee from '../components/VisiteGuidee.tsx'
import { etapesPlan, usePreparation } from '../outils/preparation.ts'
import { useAppState } from '../state/AppState.tsx'
import EnTete from '../components/EnTete.tsx'
import Icone from '../components/Icone.tsx'
import { Pulsation } from '../components/Ondes.tsx'
import { lieuxDemo, risques as risquesDemo } from '../data/fictif.ts'
import { etatAlertes } from '../outils/alertes.ts'
import { COMMUNE_ID, serveur } from '../services/serveur.ts'
import { useRelais } from '../relais/relais.ts'
import { relaisDisponible } from '../relais/transport.ts'

// Au-delà, la liste des risques se déplie : l'accueil reste court même quand le DICRIM en compte dix
const RISQUES_VISIBLES = 4

export default function AccueilVeille() {
  const navigate = useNavigate()
  const relais = useRelais()
  const { visiteAFaire, lieux, risques, utilisateur, ressources, offresEnregistrees, apresCrise, repondreApresCrise, communeVisitee, communeNonPartenaire, nomCommune } = useAppState()
  // Seulement ce que la mairie a renseigné (les exemples fictifs restent pour le mode démo)
  const lieuxAccueil = (lieux ?? (serveur ? [] : lieuxDemo)).filter((l) => l.type === 'accueil')
  const risquesCommune = risques ?? (serveur ? [] : risquesDemo)
  // Ces cartes suivent la commune de l'habitant (ou la ville visitée), pas forcément l'endroit où se trouve le téléphone : on la nomme
  const nomAffiche = communeVisitee?.nom ?? nomCommune
  const plan = etapesPlan(usePreparation().preparation)
  const [tousLesRisques, setTousLesRisques] = useState(false)
  // Jamais un bouton pour un seul risque caché
  const depliable = risquesCommune.length > RISQUES_VISIBLES + 1
  const risquesVisibles = depliable && !tousLesRisques ? risquesCommune.slice(0, RISQUES_VISIBLES) : risquesCommune

  // Préparation : chaque étape vaut autant ; la prochaine non faite est proposée
  const etapes = [
    { faite: !!utilisateur, texte: 'Créez votre compte', lien: '/inscription' },
    { faite: plan.faites === plan.total, texte: 'Préparez votre plan en 10 minutes', lien: '/preparer' },
    { faite: offresEnregistrees && ressources.length > 0, texte: 'Dites comment vous pourriez aider vos voisins', lien: '/aider' },
    { faite: etatAlertes() === 'granted', texte: 'Activez les alertes sur ce téléphone', lien: '/notifications' },
    // Android, et seulement si la commune a préparé le relais : à activer avant une crise, les autorisations se donnent au calme
    ...(relaisDisponible && relais.cles[COMMUNE_ID] ? [{ faite: relais.actif, texte: 'Aidez vos voisins même sans Internet', lien: '/relais' }] : []),
  ]
  const faites = etapes.filter((e) => e.faite).length
  const prochaine = etapes.find((e) => !e.faite)

  return (
    <div className="ecran">
      {visiteAFaire && <VisiteGuidee />}
      <EnTete marque>
        {communeNonPartenaire ? (
          <section data-visite="alerte" role="status" className="bloc bloc--blanc apparait" style={{ gap: 4, marginTop: 6 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: 'var(--bleu-nuit)' }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--bleu-clair)' }} />
              {communeNonPartenaire} n'utilise pas encore VigiPop
            </span>
            <span className="texte-doux" style={{ lineHeight: 1.5, paddingLeft: 16 }}>
              Vous pouvez déjà préparer votre foyer et dire ce que vous pourriez offrir. Les lieux d'accueil s'afficheront ici dès que votre mairie
              rejoindra VigiPop.
            </span>
          </section>
        ) : (
          <section data-visite="alerte" role="status" className="bloc bloc--blanc apparait" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: '14px 16px', marginTop: 6 }}>
            <span style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 20, background: 'var(--bleu-voile)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Pulsation couleur="var(--bleu)" taille={18} />
            </span>
            <span className="texte-doux" style={{ fontSize: 13.5, lineHeight: 1.45 }}>
              <strong style={{ display: 'block', color: 'var(--bleu-nuit)', fontWeight: 600, fontSize: 15 }}>Aucune alerte en cours</strong>
              {communeVisitee ? `La mairie de ${communeVisitee.nom} vous préviendra ici.` : 'Votre mairie vous préviendra ici.'}
            </span>
          </section>
        )}
      </EnTete>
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

        <MessagePreparation />

        <MerciAidant />

        {/* Préparation : quatre ou cinq gestes, cochés au fur et à mesure */}
        <section data-visite="preparation" aria-labelledby="titre-preparation" className="bloc bloc--nuit apparait" style={{ padding: '20px 20px 12px', background: 'var(--bleu-fonce)' }}>
          {/* Aplat uni, un ton plus profond que l'en-tête : pas d'anneaux ici, ils restent à l'en-tête (sinon le bloc semble
              prolonger le même dégradé, remarque de Thomas 20/12) */}
          <h2 id="titre-preparation" className="titre" style={{ fontSize: 26 }}>
            {prochaine ? 'Se préparer' : 'Vous êtes prêt(e)'}
          </h2>
          <span aria-hidden="true" style={{ display: 'flex', gap: 6, margin: '8px 0 4px' }}>
            {etapes.map((e) => (
              <span key={e.lien} style={{ flex: 1, height: 6, borderRadius: 3, background: e.faite ? 'var(--bleu-clair)' : 'rgba(255, 255, 255, 0.18)' }} />
            ))}
          </span>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label={`${faites} sur ${etapes.length} faits`}>
            {etapes.map((e, i) => {
              const suivante = e === prochaine
              const contenu = (
                <>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 28,
                      height: 28,
                      flexShrink: 0,
                      borderRadius: 14,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 13,
                      fontWeight: 600,
                      background: e.faite || suivante ? 'var(--bleu-clair)' : 'transparent',
                      border: e.faite || suivante ? 'none' : '1.5px solid rgba(255, 255, 255, 0.3)',
                      color: 'var(--bleu-nuit)',
                    }}
                  >
                    {e.faite ? <Icone nom="valide" taille={15} epaisseur={3} /> : <span style={{ color: suivante ? 'var(--bleu-nuit)' : 'var(--blanc)' }}>{i + 1}</span>}
                  </span>
                  <span style={{ flex: 1, fontSize: 15, lineHeight: 1.35, color: e.faite ? 'var(--bleu-clair)' : 'var(--blanc)', fontWeight: suivante ? 700 : 500, textDecoration: e.faite ? 'line-through' : 'none', textDecorationColor: 'rgba(178, 216, 222, 0.5)' }}>
                    {e.texte}
                    {e.faite && <span className="sr-only"> (fait)</span>}
                  </span>
                  {!e.faite && (
                    <span style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', background: suivante ? 'var(--bleu-clair)' : 'transparent', color: suivante ? 'var(--bleu-nuit)' : 'var(--bleu-clair)' }}>
                      <Icone nom="chevron" taille={18} epaisseur={2.2} />
                    </span>
                  )}
                </>
              )
              return (
                <li key={e.lien} style={{ borderTop: i ? '1px solid rgba(255, 255, 255, 0.1)' : 'none' }}>
                  {e.faite ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 54 }}>{contenu}</span>
                  ) : (
                    <Link to={e.lien} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 54, textDecoration: 'none' }}>
                      {contenu}
                    </Link>
                  )}
                </li>
              )
            })}
          </ol>
          {!prochaine && (
            <Link to="/preparer" style={{ display: 'flex', alignItems: 'center', minHeight: 44, color: 'var(--bleu-clair)', fontWeight: 600 }}>
              Revoir mon plan
            </Link>
          )}
          {!prochaine && (
            <Link to="/aider" style={{ display: 'flex', alignItems: 'center', minHeight: 44, color: 'var(--bleu-clair)', fontWeight: 600 }}>
              Modifier ce que je peux offrir
            </Link>
          )}
        </section>

        {/* L'entraide de la commune, visible tous les jours (pas seulement en crise) */}
        <ReseauEntraide lien />

        <BandeauVille proposer />

        {risquesCommune.length > 0 && (
          <section className="bloc bloc--doux apparait" aria-labelledby="titre-risques">
            <h2 id="titre-risques" className="titre">{nomAffiche ? `Risques à ${nomAffiche}` : 'Risques de ma commune'}</h2>
            <ul id="liste-risques" className="liste-bloc">
              {risquesVisibles.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {depliable && (
              <button type="button" className="lien-bloc" aria-expanded={tousLesRisques} aria-controls="liste-risques" onClick={() => setTousLesRisques((v) => !v)}>
                {tousLesRisques ? 'Réduire la liste' : `Voir les ${risquesCommune.length} risques`}
              </button>
            )}
          </section>
        )}

        {lieuxAccueil.length > 0 && (
          <section className="bloc bloc--blanc apparait" aria-labelledby="titre-lieux-accueil">
            <h2 id="titre-lieux-accueil" className="titre">
              {lieuxAccueil.length > 1 ? `${lieuxAccueil.length} lieux d'accueil prévus` : "1 lieu d'accueil prévu"}
              {nomAffiche ? ` à ${nomAffiche}` : ''}
            </h2>
            <ul className="liste-bloc">
              {lieuxAccueil.slice(0, 3).map((l) => (
                <li key={l.id}>{l.nom}</li>
              ))}
            </ul>
            <Link to="/carte" className="lien-bloc">
              {lieuxAccueil.length > 3 ? `Voir les ${lieuxAccueil.length} lieux sur la carte` : 'Voir sur la carte'} <Icone nom="chevron" taille={16} epaisseur={2.4} />
            </Link>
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
            {communeNonPartenaire ? 'VigiPop ne couvre pas encore votre commune.' : `Pas de crise en cours ${communeVisitee ? 'ici' : 'sur votre commune'}.`} En cas d'urgence, appelez le{' '}
            <strong style={{ color: 'var(--danger)', fontWeight: 600 }}>112</strong>.
          </span>
        </a>

        <BoutonDemo />
      </main>
      <BarreNav />
    </div>
  )
}
