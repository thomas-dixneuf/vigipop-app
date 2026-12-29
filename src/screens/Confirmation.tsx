import { Link, Navigate } from 'react-router-dom'
import HebergementTrouve from '../components/HebergementTrouve.tsx'
import AidantsTrouves from '../components/AidantsTrouves.tsx'
import CarteRelais from '../components/CarteRelais.tsx'
import Icone from '../components/Icone.tsx'
import { besoins, lieuxDemo, numeroSmsDemo, situations } from '../data/fictif.ts'
import { COMMUNE_ID, serveur, type BesoinEntraide } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

export default function Confirmation() {
  // L'envoi différé (sans réseau) et le suivi du statut sont gérés dans AppState
  const { demande, lieux, utilisateur, communeAffichee: commune, numeroSms: numeroCommune } = useAppState()

  if (!demande) return <Navigate to="/accueil" replace />

  const centre = (lieux ?? (serveur ? [] : lieuxDemo)).find((l) => l.type === 'accueil' && l.ouvert)
  const rang = { transmise: 1, prise_en_charge: 2, aide_organisee: 3, close: 3 }[demande.statut]
  // Étape faite si atteinte, « en cours » pour la suivante
  const etatEtape = (n: number) => {
    if (!demande.envoyee) return 'a-venir'
    if (n <= rang) return 'fait'
    return n === rang + 1 ? 'en-cours' : 'a-venir'
  }

  const situation = situations.find((s) => s.id === demande.situation)?.label
  const listeBesoins = besoins.filter((b) => demande.besoins.includes(b.id)).map((b) => b.label)

  // Repli SMS : un SMS passe souvent quand Internet ne passe plus. Téléphone de la mairie si elle
  // en a un (espace mairie, « Sans réseau »), sinon numéro commun de vigiPop (VITE_SMS_CELLULE) ; sans numéro, l'habitant choisit.
  const numeroSms = numeroCommune || (import.meta.env.VITE_SMS_CELLULE as string | undefined) || (serveur ? '' : numeroSmsDemo)
  const texteSms = [
    // Le code dit au numéro commun à quelle mairie remettre la demande (migration 0030)
    `VIGIPOP ${commune} réf. ${demande.reference} code ${(demande.communeId ?? COMMUNE_ID).slice(-8)}`,
    situation ? `Situation : ${situation}` : '',
    `${demande.personnes} personne${demande.personnes > 1 ? 's' : ''}${demande.personneVulnerable ? ' dont une vulnérable' : ''}`,
    listeBesoins.length ? `Besoins : ${listeBesoins.join(', ')}` : '',
    // Relu par src/relais/sms.ts et la migration 0032 : point-virgule, car « Pelles, pioches, seaux » est un seul choix
    demande.materiels?.length ? `Matériel : ${demande.materiels.join(' ; ')}` : '',
    demande.position ? `Lieu : ${demande.position}` : '',
    demande.prenom ? `Prénom : ${demande.prenom}` : '',
    demande.telephone ? `Tél. : ${demande.telephone}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  const lienSms = `sms:${numeroSms.replace(/\s/g, '')}?&body=${encodeURIComponent(texteSms)}`

  const partager = async () => {
    const texte = `Je suis en contact avec la cellule de crise de ${commune} via vigiPop (réf. ${demande.reference}). Situation : ${situation}.`
    try {
      if (navigator.share) await navigator.share({ title: 'vigiPop', text: texte })
      else window.location.href = `sms:?&body=${encodeURIComponent(texte)}`
    } catch {
      // Partage annulé par l'utilisateur
    }
  }

  return (
    <div className="ecran">
      <header style={{ background: demande.envoyee || demande.recueParRelais ? 'var(--bleu)' : 'var(--bleu-nuit)', color: 'var(--blanc)', padding: '28px 20px 22px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ width: 52, height: 52, borderRadius: 26, background: 'var(--bleu-nuit)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--bleu-clair)' }}>
          <Icone nom={demande.envoyee || demande.recueParRelais ? 'valide' : 'alerte'} taille={28} epaisseur={2.8} />
        </span>
        <h1 style={{ fontSize: 25, fontWeight: 600, lineHeight: 1.15, color: 'inherit' }} aria-live="polite">
          {demande.envoyee || demande.recueParRelais ? 'Demande transmise' : 'Demande enregistrée'}
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--bleu-voile)' }}>
          {demande.envoyee
            ? `Reçue par la cellule de crise de ${commune} à ${demande.envoyeeA}.${utilisateur ? ' Restez joignable sur ce téléphone.' : ''}`
            : demande.recueParRelais
              ? `Reçue par la cellule de crise de ${commune}, grâce aux téléphones de vos voisins. La suite s'affichera ici au retour du réseau.`
              : "Pas de réseau pour l'instant. Elle partira automatiquement dès que le téléphone en retrouve."}
        </p>
      </header>

      <main className="contenu" style={{ paddingTop: 18 }}>
        <section aria-label="Suivi de la demande" className="carte" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="texte-doux" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Suivi de ma demande</span>
            <span>Réf. {demande.reference}</span>
          </div>
          <Etape etat={demande.envoyee || demande.recueParRelais ? 'fait' : 'en-cours'} titre="Transmise" detail={demande.envoyee ? demande.envoyeeA : demande.recueParRelais ? 'par vos voisins' : 'en attente de réseau'} />
          <Etape etat={etatEtape(2)} titre="Prise en charge" detail={demande.envoyee && rang === 1 ? 'en cours' : undefined} />
          <Etape etat={etatEtape(3)} titre="Aide organisée" />
          {demande.reponseMairie && (
            <p role="status" style={{ background: 'var(--bleu-voile)', color: 'var(--bleu-nuit)', borderRadius: 12, padding: '10px 12px', fontSize: 15, lineHeight: 1.45 }}>
              <strong>Message de la mairie :</strong> {demande.reponseMairie}
            </p>
          )}
          <p className="texte-doux" style={{ borderTop: '1px solid var(--bordure)', paddingTop: 10, lineHeight: 1.4 }}>
            {situation} · {demande.personnes} personne{demande.personnes > 1 ? 's' : ''}
            {demande.personneVulnerable ? ' dont une vulnérable' : ''}
            {listeBesoins.length ? ` · ${listeBesoins.join(', ')}` : ''}
            {demande.materiels?.length ? ` · Matériel demandé : ${demande.materiels.join(', ')}` : ''}
          </p>
        </section>

        {!demande.envoyee && !demande.recueParRelais && (
          <section className="carte" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Internet ne passe pas ? Essayez par SMS</span>
            <span className="texte-doux" style={{ lineHeight: 1.4 }}>
              Un SMS passe souvent quand Internet est coupé. Le message est déjà rédigé, il suffit de l'envoyer.
              {numeroSms ? '' : ' Choisissez la personne à qui l\'envoyer.'}
            </span>
            <a href={lienSms} className="bouton bouton--urgence" style={{ minHeight: 48, fontSize: 16 }}>
              <Icone nom="message" taille={20} />
              {numeroSms ? 'Envoyer par SMS à la mairie' : 'Envoyer ma demande par SMS'}
            </a>
          </section>
        )}

        {!demande.envoyee && !demande.recueParRelais && <CarteRelais pourMaDemande />}

        {demande.envoyee && <HebergementTrouve demande={demande.id} recherche={demande.besoins.includes('heb') && demande.statut !== 'close'} />}
        {demande.envoyee && demande.statut !== 'close' && (
          <AidantsTrouves demande={demande.id} materiels={demande.materiels ?? []} besoins={demande.besoins.filter((b): b is BesoinEntraide => b === 'transport' || b === 'materiel')} />
        )}

        {centre && (
          <section className="carte" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className="texte-doux">Centre d'accueil ouvert le plus proche</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 17, fontWeight: 600, color: 'var(--bleu-nuit)' }}>{centre.nom}</span>
                <span style={{ fontSize: 14, color: 'var(--texte-doux)' }}>
                  {centre.distance} · {centre.details}
                </span>
              </div>
              {centre.places !== null && (
                <span style={{ background: 'var(--bleu-voile)', color: 'var(--bleu-nuit)', borderRadius: 8, padding: '4px 8px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {centre.places} places
                </span>
              )}
            </div>
            <Link to="/carte" className="bouton bouton--clair" style={{ minHeight: 48, fontSize: 16 }}>
              Itinéraire
            </Link>
          </section>
        )}

        {!utilisateur && (
          <section className="carte" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Pour que les autorités puissent vous recontacter</span>
            <span className="texte-doux" style={{ lineHeight: 1.4 }}>
              Créez votre compte en une étape : vos informations sont déjà remplies.
            </span>
            <Link to="/inscription" state={{ suite: '/demande' }} className="bouton bouton--clair" style={{ minHeight: 48, fontSize: 16 }}>
              Créer mon compte
            </Link>
          </section>
        )}

        <button type="button" className="bouton bouton--principal" onClick={partager}>
          <Icone nom="message" taille={20} couleur="var(--bleu-clair)" />
          Prévenir mes proches
        </button>

        <Link to="/signaler" style={{ textAlign: 'center', fontSize: 15, fontWeight: 600, padding: 12, minHeight: 44 }}>
          Mettez à jour votre situation et vos besoins en cas d'évolution
        </Link>
        <Link to="/accueil" style={{ textAlign: 'center', fontSize: 15, fontWeight: 600, padding: 4, minHeight: 44 }}>
          Retour à l'accueil
        </Link>
      </main>

      <footer style={{ padding: '0 20px calc(24px + env(safe-area-inset-bottom))' }}>
        <a href="tel:112" className="carte" style={{ textDecoration: 'none', display: 'block', textAlign: 'center', fontSize: 14, color: 'var(--texte)' }}>
          Si la situation s'aggrave : <strong style={{ color: 'var(--danger)' }}>appelez le 112</strong>
        </a>
      </footer>
    </div>
  )
}

function Etape({ etat, titre, detail }: { etat: 'fait' | 'en-cours' | 'a-venir'; titre: string; detail?: string }) {
  const rond =
    etat === 'fait'
      ? { background: 'var(--bleu)', color: 'var(--blanc)' }
      : etat === 'en-cours'
        ? { border: '3px solid var(--bleu)', background: 'var(--bleu-clair)' }
        : { border: '2px dashed #8da3ae' }
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', color: etat === 'a-venir' ? 'var(--texte-doux)' : undefined }}>
      <span style={{ width: 26, height: 26, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...rond }}>
        {etat === 'fait' && <Icone nom="valide" taille={14} epaisseur={3} />}
      </span>
      <span style={{ fontSize: 15 }}>
        {etat === 'a-venir' ? titre : <strong>{titre}</strong>}
        {detail ? ` · ${detail}` : ''}
      </span>
    </div>
  )
}
