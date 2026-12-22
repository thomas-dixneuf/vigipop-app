import { useState } from 'react'
import type { DemandeServeur } from '../services/serveur.ts'
import { bluetoothPossible, choisirTelephone, collerSms, oublierTelephone, useLien } from './lienTelephone.ts'
import { envoyer, phrase, useReseau } from './horsLigne.ts'

// Page « Sans réseau » : faire entrer des demandes sur cet ordinateur sans Internet (docs/RELAIS-BLUETOOTH.md)

export type Diffusion = { titre: string; consigne: string; ouverts: string[] }

export default function PanneauTelephone({
  communeId,
  numeroSms,
  demandes,
  aDiffuser,
  diffusee,
  onDiffuser,
  onRecue,
}: {
  communeId: string
  numeroSms: string | undefined
  demandes: DemandeServeur[]
  // Consigne et lieux tels que cet ordinateur les affiche ; null hors crise
  aDiffuser: Diffusion | null
  diffusee: boolean
  onDiffuser: () => void
  onRecue: () => void
}) {
  const { lien, telephone, erreur, cles } = useLien()
  const { horsLigne } = useReseau()
  return (
    <section className="mairie-panneau" aria-labelledby="titre-telephone">
      <h2 id="titre-telephone">Recevoir des demandes sans Internet</h2>
      {!cles && (
        <p className="mairie-retour mairie-retour--erreur">
          Pas encore prêt sur cet ordinateur : ouvrez l’espace mairie une première fois avec Internet.
        </p>
      )}
      <h3 className="mairie-intertitre">Par un téléphone de la mairie (facultatif)</h3>
      <p className="texte-doux" style={{ fontSize: 15, lineHeight: 1.5 }}>
        Utile si la mairie perd Internet. Posé près de l’ordinateur, il apporte seul les demandes passées de téléphone en téléphone et les SMS d’aide écrits par vigiPop. Sur ce téléphone Android,
        installez vigiPop version « passerelle », puis : Mon profil, « Relais sans réseau », « Relier à l’ordinateur de la mairie ».
      </p>
      {!bluetoothPossible ? (
        <p style={{ fontSize: 15 }}>Ce navigateur ne sait pas se relier à un téléphone. Ouvrez l’espace mairie avec Chrome ou Edge.</p>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {lien === 'aucun' || lien === 'connexion' ? (
            <button type="button" className="mairie-bouton mairie-bouton--principal" disabled={!cles || lien === 'connexion'} onClick={() => void choisirTelephone()}>
              {lien === 'connexion' ? 'Liaison en cours…' : 'Relier un téléphone'}
            </button>
          ) : (
            <button type="button" className="mairie-bouton" onClick={oublierTelephone}>
              Arrêter la liaison
            </button>
          )}
          <span role="status" style={{ fontSize: 15 }}>
            {lien === 'relie' && <strong>{telephone} est relié.</strong>}
            {lien === 'perdu' && `${telephone} est trop loin ou éteint. La liaison reprendra toute seule.`}
          </span>
        </div>
      )}
      {erreur && (
        <p role="alert" className="mairie-retour mairie-retour--erreur">
          {erreur}
        </p>
      )}
      {horsLigne && lien === 'relie' && aDiffuser && (
        <div className="mairie-geste">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
            <strong>Consigne à faire passer aux téléphones proches</strong>
            <span style={{ fontSize: 15, lineHeight: 1.5 }}>
              {aDiffuser.titre}. {aDiffuser.consigne}
            </span>
            <span className="texte-doux" style={{ fontSize: 14 }}>
              Avec {aDiffuser.ouverts.length} lieu{aDiffuser.ouverts.length > 1 ? 'x' : ''} ouvert{aDiffuser.ouverts.length > 1 ? 's' : ''}. Tous les habitants ne la
              recevront pas : seulement ceux qu’un téléphone vigiPop croise.
            </span>
          </div>
          <button type="button" className="mairie-bouton" disabled={diffusee} onClick={onDiffuser}>
            {diffusee ? 'Confiée au téléphone' : 'Faire passer'}
          </button>
        </div>
      )}
      {numeroSms !== undefined && <NumeroSms key={numeroSms} numero={numeroSms} communeId={communeId} />}
      <CollerSms demandes={demandes} pret={!!cles} onRecue={onRecue} />
    </section>
  )
}

// Numéro commun de vigiPop, réglé à la construction de l'app (docs/SMS.md)
const numeroCommun = !!import.meta.env.VITE_SMS_CELLULE

// Facultatif : sans ce numéro, les SMS passent par le numéro commun, s'il existe
function NumeroSms({ numero, communeId }: { numero: string; communeId: string }) {
  const [valeur, setValeur] = useState(numero)
  const [retour, setRetour] = useState('')
  const valide = /^(\+?[0-9 .]{4,20})?$/.test(valeur.trim())
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault()
        void envoyer({ table: 'communes', type: 'update', cible: communeId, valeur: { numero_sms: valeur.trim() }, libelle: `Numéro des SMS d’aide : ${valeur.trim() || 'aucun'}` }).then((r) =>
          setRetour(phrase(r, 'Échec : le numéro n’est pas enregistré.', valeur.trim() ? 'Numéro enregistré : l’app des habitants y enverra les SMS d’aide.' : 'Numéro retiré.')),
        )
      }}
    >
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15, maxWidth: 380 }}>
        Numéro du téléphone de la mairie qui reçoit les SMS d’aide
        <input className="mairie-champ" type="tel" maxLength={20} value={valeur} onChange={(e) => setValeur(e.target.value)} />
        <span className="texte-doux" style={{ fontSize: 14, lineHeight: 1.45 }}>
          {numeroCommun
            ? 'Sans numéro ici, les SMS passent par le numéro commun de vigiPop et s’affichent quand cet ordinateur a Internet.'
            : 'Sans numéro ici, l’habitant choisit lui-même à qui envoyer son SMS.'}
        </span>
      </label>
      <button type="submit" className="mairie-bouton" data-reseau="differe" style={{ alignSelf: 'flex-start' }} disabled={!valide || valeur.trim() === numero}>
        Enregistrer le numéro
      </button>
      {retour && (
        <p role="status" className="mairie-retour">
          {retour}
        </p>
      )}
    </form>
  )
}

function CollerSms({ demandes, pret, onRecue }: { demandes: DemandeServeur[]; pret: boolean; onRecue: () => void }) {
  const [texte, setTexte] = useState('')
  const [telephone, setTelephone] = useState('')
  const [retour, setRetour] = useState<{ erreur: boolean; texte: string } | null>(null)
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      onSubmit={(e) => {
        e.preventDefault()
        void collerSms(texte, telephone, demandes).then((r) => {
          if (r === 'ajoutee') {
            setTexte('')
            setTelephone('')
            onRecue()
          }
          setRetour({
            erreur: r === 'sans-cle',
            texte: { ajoutee: 'Demande ajoutée, en tête des nouvelles demandes.', deja: 'Cette demande est déjà dans la liste.', 'sans-cle': 'Impossible pour l’instant.' }[r],
          })
        })
      }}
    >
      <h3 className="mairie-intertitre">En dépannage, en collant un SMS</h3>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15 }}>
        Texte du SMS
        <textarea className="mairie-champ" rows={5} maxLength={1600} value={texte} onChange={(e) => setTexte(e.target.value)} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15, maxWidth: 280 }}>
        Numéro de l’expéditeur
        <input className="mairie-champ" type="tel" maxLength={20} value={telephone} onChange={(e) => setTelephone(e.target.value)} />
      </label>
      <button type="submit" className="mairie-bouton" style={{ alignSelf: 'flex-start' }} disabled={!pret || !texte.trim()}>
        Ajouter la demande
      </button>
      {retour && (
        <p role="status" className={`mairie-retour${retour.erreur ? ' mairie-retour--erreur' : ''}`}>
          {retour.texte}
        </p>
      )}
    </form>
  )
}
