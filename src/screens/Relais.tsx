import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import BarreNav from '../components/BarreNav.tsx'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import { champ } from '../outils/formulaire.ts'
import { activerRelais, forcerRelais, fermerMairie, oublierSms, ouvrirMairie, transmettreSms, useRelais } from '../relais/relais.ts'
import { relaisDisponible } from '../relais/transport.ts'
import { useAppState } from '../state/AppState.tsx'

const carte = { padding: 16, display: 'flex', flexDirection: 'column', gap: 12 } as const
const titre = { fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' } as const

// Relais entre téléphones sans Internet (docs/RELAIS-BLUETOOTH.md), application Android seulement
export default function Relais() {
  const { communeActiveId, communeAffichee } = useAppState()
  const { actif, enMarche, voisins, paquets, mienne, remises, mairie, sms, smsAuto, smsTransmis, erreur, cles } = useRelais()

  // Écran ouvert : le relais tourne aussi hors crise, pour l'essayer
  useEffect(() => {
    forcerRelais(true)
    return () => forcerRelais(false)
  }, [])

  if (!relaisDisponible) return <Navigate to="/profil" replace />
  const transportees = paquets.filter((p) => p.p !== mienne?.p).length

  return (
    <div className="ecran">
      <EnTeteRetour retour="/profil">
        <h1 style={{ fontSize: 26 }}>Relais sans réseau</h1>
      </EnTeteRetour>
      <main className="contenu">
        {sms !== null && <SmsPartage key={sms} texte={sms} commune={communeActiveId} relie={mairie === 'relie'} />}

        <section className="carte" style={carte}>
          <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.4, minHeight: 44 }}>
            <input
              type="checkbox"
              checked={actif}
              onChange={(e) => activerRelais(e.target.checked)}
              style={{ width: 24, height: 24, marginTop: 2, flexShrink: 0, accentColor: 'var(--bleu)' }}
            />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong>Faire relais quand Internet manque</strong>
              <span className="texte-doux">
                Pendant une crise ou une coupure, votre téléphone passe les demandes d'aide chiffrées à ceux qu'il croise, par Bluetooth et Wi-Fi, jusqu'à la mairie.
                Vous ne pouvez pas les lire. Il utilise un peu plus de batterie. Laissez vigiPop ouvert, même écran éteint.
              </span>
            </span>
          </label>
          {!cles[communeActiveId] && (
            <span className="texte-doux">
              {communeAffichee} n'a pas encore préparé le relais, ou ce téléphone n'a pas eu Internet depuis. Ouvrez vigiPop une fois avec Internet.
            </span>
          )}
          {actif && enMarche && (
            <strong style={{ fontSize: 15 }}>C'est prêt. Hors crise et avec Internet, le relais s'arrête quand vous quittez cette page, puis repart seul au besoin.</strong>
          )}
          {erreur && <span role="alert">{erreur}</span>}
        </section>

        {actif && (
          <section className="carte" style={carte} aria-labelledby="titre-etat">
            <h2 id="titre-etat" style={titre}>
              En ce moment
            </h2>
            <ul role="status" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 15, lineHeight: 1.4 }}>
              <li>
                <strong>{voisins.length}</strong> {voisins.length > 1 ? 'téléphones vigiPop reliés' : 'téléphone vigiPop relié'}
                {!enMarche && ' (démarrage…)'}
              </li>
              <li>
                <strong>{transportees}</strong> {transportees > 1 ? 'demandes de voisins transportées' : 'demande de voisin transportée'}
              </li>
              <li>
                <strong>{remises}</strong> {remises > 1 ? 'demandes remises à la mairie' : 'demande remise à la mairie'} par ce téléphone
              </li>
            </ul>
          </section>
        )}

        <section className="carte" style={carte} aria-labelledby="titre-mairie">
          <h2 id="titre-mairie" style={titre}>
            Pour les agents de la mairie
          </h2>
          <span className="texte-doux" style={{ lineHeight: 1.4 }}>
            Ce téléphone apporte les demandes à l'ordinateur de la mairie, même sans Internet. Sur l'ordinateur : espace mairie, page « Sans réseau », « Relier un
            téléphone ».
          </span>
          {mairie === 'ferme' ? (
            <button type="button" className="bouton bouton--clair" style={{ minHeight: 48, fontSize: 16 }} onClick={() => void ouvrirMairie()}>
              Relier à l'ordinateur de la mairie
            </button>
          ) : (
            <>
              <strong role="status" style={{ fontSize: 15 }}>
                {mairie === 'relie' ? 'Relié à l’ordinateur.' : 'Visible depuis l’ordinateur. En attente de liaison…'}
              </strong>
              <span style={{ fontSize: 15, lineHeight: 1.45 }}>
                {smsAuto === 'oui' ? (
                  <>
                    <strong>SMS d'aide lus automatiquement : {smsTransmis}.</strong> Laissez ce téléphone branché, vigiPop ouvert, près de l'ordinateur.
                  </>
                ) : smsAuto === 'refusee' ? (
                  'SMS : autorisation refusée. Accordez-la dans les réglages Android de vigiPop, puis rouvrez la liaison.'
                ) : (
                  'SMS : partagez-les vers vigiPop. Pour une lecture automatique, installez la version « passerelle » sur le téléphone de la mairie.'
                )}
              </span>
              <button type="button" className="bouton bouton--contour" style={{ minHeight: 48, fontSize: 16 }} onClick={() => void fermerMairie()}>
                Arrêter la liaison
              </button>
            </>
          )}
        </section>

        <p className="texte-doux" style={{ lineHeight: 1.4 }}>
          Le relais dépend des téléphones présents autour de vous : il ne remplace ni le SMS, ni le <a href="tel:112">112</a>.
        </p>
      </main>
      <BarreNav />
    </div>
  )
}

// « Partager » ne donne pas le numéro de l'expéditeur : l'agent le recopie si le message ne le contient pas
function SmsPartage({ texte, commune, relie }: { texte: string; commune: string; relie: boolean }) {
  const [telephone, setTelephone] = useState(texte.match(/tél\. :\s*(.+)/i)?.[1].trim() ?? '')
  const [echec, setEchec] = useState(false)
  return (
    <section className="carte" style={{ ...carte, borderColor: 'var(--bleu)', borderWidth: 2 }} aria-labelledby="titre-sms">
      <h2 id="titre-sms" style={titre}>
        SMS à transmettre à la mairie
      </h2>
      <p style={{ background: 'var(--bleu-voile)', borderRadius: 12, padding: '10px 12px', fontSize: 15, lineHeight: 1.45, whiteSpace: 'pre-line' }}>{texte}</p>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 15, fontWeight: 600 }}>
        Numéro de l'expéditeur
        <input style={champ} type="tel" maxLength={20} value={telephone} onChange={(e) => setTelephone(e.target.value)} />
      </label>
      {echec && <span role="alert">Impossible : ce téléphone n'a pas encore la clé de la commune. Ouvrez vigiPop une fois avec Internet.</span>}
      <button type="button" className="bouton bouton--principal" onClick={() => void transmettreSms(texte, telephone, commune).then((ok) => setEchec(!ok))}>
        Transmettre
      </button>
      {!relie && <span className="texte-doux">L'ordinateur n'est pas relié : le message partira dès qu'il le sera.</span>}
      <button type="button" onClick={oublierSms} style={{ background: 'none', border: 'none', minHeight: 44, fontSize: 15, fontWeight: 600, color: 'var(--bleu)' }}>
        Annuler
      </button>
    </section>
  )
}
