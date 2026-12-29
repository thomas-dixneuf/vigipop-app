import { useState } from 'react'
import { Link } from 'react-router-dom'
import Bandeau112 from '../components/Bandeau112.tsx'
import BarreNav from '../components/BarreNav.tsx'
import BoutonDemo from '../components/BoutonDemo.tsx'
import CarteRelais from '../components/CarteRelais.tsx'
import EnTete from '../components/EnTete.tsx'
import HebergementTrouve from '../components/HebergementTrouve.tsx'
import Icone from '../components/Icone.tsx'
import { Pulsation } from '../components/Ondes.tsx'
import PropositionHebergement from '../components/PropositionHebergement.tsx'
import SollicitationEntraide from '../components/SollicitationEntraide.tsx'
import AidantsTrouves from '../components/AidantsTrouves.tsx'
import { libelleLieu, lieuxDemo } from '../data/fictif.ts'
import BandeauVille from '../components/BandeauVille.tsx'
import { serveur, type BesoinEntraide } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

const libelleStatut = {
  transmise: 'Transmise · en attente de prise en charge',
  prise_en_charge: 'Prise en charge par la mairie',
  aide_organisee: 'Aide organisée',
  close: 'Demande close',
} as const

const grosBouton = {
  textDecoration: 'none',
  borderRadius: 22,
  padding: '20px 20px',
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 14,
  minHeight: 92,
} as const

// Rond qui porte la flèche des gros boutons
const pastille = { width: 40, height: 40, borderRadius: 20, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' } as const

export default function AccueilCrise() {
  const { demande, enSecurite, declarerEnSecurite, annulerEnSecurite, disponible, mission, missionServeur, alerte, lieux } = useAppState()
  const demandeOuverte = !!demande && demande.statut !== 'close'
  const ouverts = (lieux ?? (serveur ? [] : lieuxDemo)).filter((l) => l.ouvert)

  return (
    <div className="ecran">
      <EnTete marque anneaux={false}>
        {/* Repère d'urgence : rouge danger, comme le 112, avec la pulsation */}
        <span className="pastille-crise">
          <Pulsation couleur="var(--blanc)" taille={16} />
          Crise en cours
        </span>
      </EnTete>
      <main className="contenu" style={{ gap: 12 }}>
        <section role="alert" className="apparait" style={{ background: 'var(--bleu-nuit)', color: 'var(--blanc)', borderRadius: 24, padding: 8, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: 'var(--ombre)' }}>
          <div style={{ padding: '12px 12px 4px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--bleu-clair)' }}>
                <Pulsation couleur="var(--bleu-clair)" taille={20} />
                Message de votre mairie
              </span>
              <span style={{ fontSize: 13, color: 'var(--bleu-clair)' }}>{alerte?.heure}</span>
            </div>
            <div className="titre" style={{ fontSize: 28, color: 'var(--blanc)' }}>{alerte?.titre}</div>
          </div>
          {alerte?.consigne && (
            <div style={{ background: 'var(--bleu-clair)', color: 'var(--bleu-nuit)', borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Consigne</span>
              <span style={{ fontSize: 15.5, lineHeight: 1.45, fontWeight: 600 }}>{alerte.consigne}</span>
            </div>
          )}
        </section>

        <BandeauVille proposer />

        <PropositionHebergement />
        <SollicitationEntraide />

        {demande && (
          <Link to="/demande" className="carte" style={{ textDecoration: 'none', color: 'var(--texte)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderColor: 'var(--bleu)', borderWidth: 2 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong style={{ color: 'var(--bleu-nuit)' }}>Ma demande {demande.reference}</strong>
              <span className="texte-doux">{demande.envoyee ? libelleStatut[demande.statut] : demande.recueParRelais ? 'Reçue par la mairie' : 'En attente de réseau'}</span>
            </span>
            <Icone nom="chevron" taille={20} couleur="var(--texte-doux)" />
          </Link>
        )}
        {demande?.envoyee && <HebergementTrouve demande={demande.id} recherche={demande.besoins.includes('heb') && demande.statut !== 'close'} />}
        {demande?.envoyee && demande.statut !== 'close' && (
          <AidantsTrouves demande={demande.id} materiels={demande.materiels ?? []} besoins={demande.besoins.filter((b): b is BesoinEntraide => b === 'transport' || b === 'materiel')} />
        )}
        {!demande && (
          <h1 style={{ margin: '8px 4px 2px', fontSize: 30 }}>
            {enSecurite ? 'Merci, vous êtes en sécurité.' : 'Êtes-vous en sécurité ?'}
          </h1>
        )}

        <Link to="/signaler" className="bloc apparait" style={{ ...grosBouton, background: 'var(--urgence)', color: 'var(--blanc)' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span className="titre" style={{ fontSize: 26, color: 'inherit' }}>{demandeOuverte ? 'Mettre à jour ma situation' : "J'ai besoin d'aide"}</span>
            <span style={{ fontSize: 14, color: 'var(--blanc)', fontWeight: 600 }}>
              {demandeOuverte ? 'Situation ou besoins qui évoluent' : 'Signaler ma situation en 30 secondes'}
            </span>
          </span>
          <span style={{ ...pastille, background: 'rgba(255,255,255,0.2)' }}><Icone nom="chevron" taille={22} /></span>
        </Link>

        <Link to={disponible ? '/mission' : '/aider'} className="bloc apparait" style={{ ...grosBouton, background: 'var(--bleu-clair)', color: 'var(--bleu-nuit)' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span className="titre" style={{ fontSize: 26, color: 'inherit' }}>{mission === 'acceptee' ? 'Ma mission' : 'Je veux aider'}</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu-fonce)' }}>
              {mission === 'acceptee'
                ? 'Acceptée · voir le rendez-vous'
                : disponible
                  ? missionServeur
                    ? 'Une mission vous est proposée'
                    : 'Disponible · la mairie vous proposera une mission'
                  : 'Aider mes voisins avec la mairie'}
            </span>
          </span>
          <span style={{ ...pastille, background: 'var(--blanc)', color: 'var(--bleu)' }}><Icone nom="chevron" taille={22} /></span>
        </Link>

        {!demande && (
          <button
            type="button"
            className="bouton bouton--contour apparait"
            style={{ minHeight: 56, fontSize: 16, borderWidth: 2, borderColor: 'var(--bleu)' }}
            onClick={declarerEnSecurite}
            disabled={enSecurite}
          >
            <Icone nom="valide" taille={20} epaisseur={2.6} />
            {enSecurite ? 'Signalé à la mairie' : 'Je suis en sécurité'}
          </button>
        )}
        {!demande && enSecurite && <AnnulerSecurite onAnnuler={annulerEnSecurite} />}

        <Bandeau112 />

        <CarteRelais />

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 className="titre-section">Ouvert maintenant</h2>
          {ouverts.length === 0 ? (
            <p className="texte-doux">Aucun lieu ouvert pour l'instant.</p>
          ) : (
            <div className="liste">
              {ouverts.slice(0, 3).map((o) => (
                <Link key={o.id} to="/carte" className="ligne">
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <strong>{libelleLieu[o.type]}</strong>
                    <span className="texte-doux">{o.nom} · {o.distance}</span>
                  </span>
                  <span className="chevron"><Icone nom="chevron" taille={18} /></span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <BoutonDemo />
      </main>
      <BarreNav />
    </div>
  )
}

// « Je suis en sécurité » cliqué par erreur : on peut revenir en arrière, après confirmation
function AnnulerSecurite({ onAnnuler }: { onAnnuler: () => void }) {
  const [confirmer, setConfirmer] = useState(false)
  if (!confirmer)
    return (
      <button type="button" className="bouton bouton--contour" style={{ minHeight: 44, fontSize: 14, borderStyle: 'dashed' }} onClick={() => setConfirmer(true)}>
        Je me suis trompé(e), annuler
      </button>
    )
  return (
    <div role="alertdialog" aria-labelledby="titre-annuler-securite" className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--urgence)', borderWidth: 2 }}>
      <strong id="titre-annuler-securite" style={{ color: 'var(--bleu-nuit)' }}>
        Vous n’êtes pas en sécurité ?
      </strong>
      <span style={{ fontSize: 14, lineHeight: 1.4 }}>Votre réponse « Je suis en sécurité » sera retirée. Si vous avez besoin d’aide, utilisez « J’ai besoin d’aide » juste au-dessus.</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="bouton bouton--principal" style={{ minHeight: 44, flex: 1 }} onClick={onAnnuler}>
          Oui, annuler
        </button>
        <button type="button" className="bouton bouton--contour" style={{ minHeight: 44, flex: 1 }} onClick={() => setConfirmer(false)}>
          Non, je suis en sécurité
        </button>
      </div>
    </div>
  )
}
