import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { abandonner, envoyerRelu, oublierEnvoyes, useReseau, type Geste, type TableMairie } from './horsLigne.ts'

// Ce que la mairie voit pendant une coupure : un bandeau, une marque sur chaque fiche pas encore envoyée,
// et une page qui dit ce qui marche, ce qui attend et ce qui est impossible.

// « 14:32 » aujourd'hui, « 20/12 à 14:32 » sinon : une copie de la veille ne passe pas pour récente
export function quand(iso: string) {
  const d = new Date(iso)
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date().toDateString() ? heure : `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${heure}`
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

export function BandeauReseau({ relie, copieDu, surPage, onReessayer }: { relie: boolean; copieDu: string | null; surPage: boolean; onReessayer: () => Promise<void> }) {
  const { horsLigne, depuis, file, envoyes } = useReseau()
  const [essai, setEssai] = useState(false)
  const aRelire = file.filter((g) => g.relire || g.probleme).length
  const lien = (texte: string) =>
    surPage ? null : (
      <Link to="/mairie/sans-reseau" className="mairie-bouton mairie-bouton--principal">
        {texte}
      </Link>
    )

  if (horsLigne)
    return (
      <div className="mairie-bandeau-reseau" role="status">
        <span>
          <strong>Sans réseau{depuis ? ` depuis ${quand(depuis)}` : ''}.</strong> Vous continuez à travailler sur cet ordinateur
          {copieDu ? `, avec les informations reçues à ${quand(copieDu)}` : ''}. {relie
            ? 'Le téléphone relié apporte les demandes de ses voisins et les SMS partagés ; celles envoyées par Internet attendent.'
            : 'Les nouvelles demandes n’arrivent pas ici : gardez le téléphone à portée de main.'}
          {file.length > 0 && <strong> {pluriel(file.length, 'geste attend', 'gestes attendent')} d’être {file.length > 1 ? 'envoyés' : 'envoyé'}.</strong>}
        </span>
        <span className="mairie-bandeau-reseau-gestes">
          {lien('Ce que je peux faire')}
          <button
            type="button"
            className="mairie-bouton"
            disabled={essai}
            onClick={() => {
              setEssai(true)
              void onReessayer().finally(() => setEssai(false))
            }}
          >
            {essai ? 'Essai en cours…' : 'Réessayer'}
          </button>
        </span>
      </div>
    )

  if (aRelire > 0)
    return (
      <div className="mairie-bandeau-reseau" role="status">
        <span>
          <strong>Réseau disponible.</strong> {envoyes > 0 ? `${pluriel(envoyes, 'geste envoyé', 'gestes envoyés')}. ` : ''}
          {pluriel(aRelire, 'envoi préparé pendant la coupure attend', 'envois préparés pendant la coupure attendent')} votre relecture.
        </span>
        <span className="mairie-bandeau-reseau-gestes">{lien('Relire et envoyer')}</span>
      </div>
    )

  if (envoyes > 0)
    return (
      <div className="mairie-bandeau-reseau" role="status">
        <span>
          <strong>Réseau revenu.</strong> {pluriel(envoyes, 'geste fait pendant la coupure est envoyé', 'gestes faits pendant la coupure sont envoyés')}.
        </span>
        <span className="mairie-bandeau-reseau-gestes">
          <button type="button" className="mairie-bouton" onClick={oublierEnvoyes}>
            OK
          </button>
        </span>
      </div>
    )
  return null
}

// Marque posée sur une fiche modifiée ici mais pas encore envoyée
export function EnAttente({ table, cible, texte }: { table: TableMairie; cible: string; texte?: (g: Geste) => string }) {
  const { file } = useReseau()
  const g = file.find((x) => x.table === table && x.cible === cible)
  if (!g) return null
  return (
    <span className="mairie-en-attente">
      <Sablier />
      {g.probleme ? (
        <>
          {g.probleme} <Link to="/mairie/sans-reseau">Vérifier</Link>
        </>
      ) : (
        (texte?.(g) ?? 'Pas encore envoyé : les habitants ne voient pas ce changement.')
      )}
    </span>
  )
}

function Sablier() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}
const Coche = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12 5 5 9-10" />
  </svg>
)
const Croix = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

const marche = [
  'Lire toutes les demandes reçues avant la coupure, avec les adresses et les numéros',
  'Recevoir des demandes par le téléphone d’un agent relié en Bluetooth, ou en collant un SMS',
  'Appeler un habitant, un volontaire, un bénévole ou une entreprise (par la ligne téléphonique)',
  'Voir qui peut aider, le réseau d’entraide, les lieux et la carte de la commune',
  'Imprimer la liste des demandes ou l’exporter vers un tableur',
  'Relire le journal et le bilan, tels qu’ils étaient avant la coupure',
]
const attend: { texte: string; detail: string }[] = [
  { texte: 'Suivre une demande : en cours, close, rouverte', detail: 'Part tout seul' },
  { texte: 'Ouvrir, fermer ou supprimer un lieu', detail: 'Part tout seul' },
  { texte: 'Mobiliser un bénévole, noter le matériel d’une entreprise, modifier leurs fiches', detail: 'Part tout seul' },
  { texte: 'Tracer ou retirer une zone, modifier les risques, clore une mission', detail: 'Part tout seul' },
  { texte: 'Écrire à un habitant ou aux volontaires, proposer une mission, changer la consigne', detail: 'À relire avant l’envoi' },
]
const impossible: { texte: string; faire: string }[] = [
  { texte: 'Recevoir les demandes envoyées par Internet', faire: 'Elles arriveront au retour du réseau. Notez celles faites par téléphone ou à l’accueil.' },
  { texte: 'Déclencher ou terminer le mode crise', faire: 'Sirène, porte-à-porte, haut-parleur ; préfecture pour FR-Alert.' },
  { texte: 'Proposer un foyer, un transport ou du matériel dans l’app d’un volontaire', faire: 'Appelez-le : son numéro s’affiche à la place du bouton.' },
  { texte: 'Ajouter un lieu ou importer une carte de zone', faire: 'L’adresse et le fichier se vérifient en ligne.' },
  { texte: 'Se connecter sur un autre ordinateur', faire: 'Restez connecté sur celui-ci.' },
]

export function PageSansReseau({ copieDu, stockagePlein, children }: { copieDu: string | null; stockagePlein: boolean; children: ReactNode }) {
  const { horsLigne, file } = useReseau()
  return (
    <div className="mairie-pile">
      {file.length > 0 && <GestesEnAttente file={file} horsLigne={horsLigne} />}
      {stockagePlein && (
        <p role="alert" className="mairie-retour mairie-retour--erreur">
          La copie de cet ordinateur est incomplète : son espace de stockage est plein. Imprimez la liste des demandes par précaution.
        </p>
      )}
      {children}
      <div className="mairie-reseau-colonnes">
        <section className="mairie-panneau" aria-labelledby="titre-marche">
          <h2 id="titre-marche" className="mairie-reseau-titre">
            <span className="mairie-reseau-pastille mairie-reseau-pastille--oui">
              <Coche />
            </span>
            Possible tout de suite
          </h2>
          <ul className="mairie-reseau-liste">
            {marche.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
        <section className="mairie-panneau" aria-labelledby="titre-attend">
          <h2 id="titre-attend" className="mairie-reseau-titre">
            <span className="mairie-reseau-pastille mairie-reseau-pastille--attente">
              <Sablier />
            </span>
            Enregistré ici, envoyé plus tard
          </h2>
          <ul className="mairie-reseau-liste">
            {attend.map((t) => (
              <li key={t.texte}>
                {t.texte}
                <span className="texte-doux">{t.detail}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="mairie-panneau" aria-labelledby="titre-impossible">
          <h2 id="titre-impossible" className="mairie-reseau-titre">
            <span className="mairie-reseau-pastille mairie-reseau-pastille--non">
              <Croix />
            </span>
            Impossible sans réseau
          </h2>
          <ul className="mairie-reseau-liste">
            {impossible.map((t) => (
              <li key={t.texte}>
                {t.texte}
                <span className="texte-doux">{t.faire}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="texte-doux" style={{ fontSize: 14, lineHeight: 1.5 }}>
        {copieDu ? `Copie de cet ordinateur : ${horsLigne ? 'informations reçues à' : 'à jour,'} ${quand(copieDu)}. ` : ''}
        Elle contient des noms et des numéros : verrouillez la session de l’ordinateur quand vous le quittez. Elle s’efface quand vous vous déconnectez, ou après 30 jours
        sans réseau. Laissez l’espace mairie ouvert : les envois partent quand il est ouvert et que le réseau revient.
      </p>
    </div>
  )
}

// Le texte exact qui partirait : c'est lui qu'on relit
function contenu(g: Geste): string[] {
  const v = g.valeur as Record<string, string | undefined>
  if (g.table === 'demandes') return v.reponse_mairie ? [v.reponse_mairie] : []
  if (g.table === 'crises') return [v.consigne ?? '']
  if (g.table === 'messages_volontaires') return [v.texte ?? '']
  if (g.table === 'missions' && g.type === 'insert') return [[v.rendez_vous, v.lieu, v.duree].filter(Boolean).join(' · '), v.consignes ?? '']
  return []
}

function GestesEnAttente({ file, horsLigne }: { file: Geste[]; horsLigne: boolean }) {
  const aRelire = file.filter((g) => g.relire || g.probleme)
  const seuls = file.filter((g) => !g.relire && !g.probleme)
  return (
    <section className="mairie-panneau mairie-panneau--fort" aria-labelledby="titre-attente">
      <h2 id="titre-attente">En attente d’envoi</h2>
      {aRelire.length > 0 && (
        <>
          <h3 className="mairie-intertitre">À relire par vous</h3>
          <p className="texte-doux" style={{ fontSize: 14 }}>
            {horsLigne
              ? 'Au retour du réseau, vérifiez que chaque texte est encore juste, puis envoyez-le.'
              : 'Du temps a passé : vérifiez que chaque texte est encore juste avant de l’envoyer.'}
          </p>
          {aRelire.map((g) => (
            <LigneGeste key={g.table + g.cible} g={g} horsLigne={horsLigne} />
          ))}
        </>
      )}
      {seuls.length > 0 && (
        <>
          <h3 className="mairie-intertitre">{horsLigne ? 'Partiront tout seuls' : 'Envoi en cours'}</h3>
          {seuls.map((g) => (
            <LigneGeste key={g.table + g.cible} g={g} horsLigne={horsLigne} />
          ))}
        </>
      )}
    </section>
  )
}

function LigneGeste({ g, horsLigne }: { g: Geste; horsLigne: boolean }) {
  const [envoi, setEnvoi] = useState(false)
  const manuel = g.relire || g.probleme
  return (
    <div className="mairie-geste">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
        <strong>{g.libelle}</strong>
        {contenu(g)
          .filter(Boolean)
          .map((t) => (
            <span key={t} style={{ fontSize: 15, lineHeight: 1.5 }}>
              {t}
            </span>
          ))}
        <span className="texte-doux" style={{ fontSize: 14 }}>
          Fait à {quand(g.a)}
        </span>
        {g.probleme && <span className="mairie-en-attente">{g.probleme}</span>}
      </div>
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {manuel && (
          <button
            type="button"
            className="mairie-bouton mairie-bouton--principal"
            disabled={horsLigne || envoi}
            data-reseau="bloque"
            onClick={() => {
              setEnvoi(true)
              void envoyerRelu(g).finally(() => setEnvoi(false))
            }}
          >
            {envoi ? 'Envoi…' : g.probleme ? 'Envoyer quand même' : 'Envoyer'}
          </button>
        )}
        <button type="button" className="mairie-bouton" disabled={envoi} onClick={() => window.confirm(`Abandonner « ${g.libelle} » ? Rien ne sera envoyé.`) && abandonner(g)}>
          Abandonner
        </button>
      </span>
    </div>
  )
}
