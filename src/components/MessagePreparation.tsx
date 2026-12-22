import { useState } from 'react'
import { Link } from 'react-router-dom'
import { COMMUNE_ID, messageValable } from '../services/serveur.ts'
import { useRelais } from '../relais/relais.ts'
import { relaisDisponible } from '../relais/transport.ts'
import { useAppState } from '../state/AppState.tsx'

// Message de la mairie avant une crise annoncée (migration 0029) : se préparer tant qu'Internet marche
export default function MessagePreparation() {
  const { messagePreparation } = useAppState()
  const { actif, cles } = useRelais()
  const [ouverture] = useState(() => Date.now())
  if (!messagePreparation || !messageValable(messagePreparation, ouverture)) return null
  const relaisPret = relaisDisponible && !!cles[COMMUNE_ID]
  return (
    <section role="status" className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--bleu)', borderWidth: 2 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--bleu)' }}>
        Message de votre mairie ·{' '}
        {new Date(messagePreparation.a).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}
      </span>
      <strong style={{ fontSize: 17, lineHeight: 1.4, color: 'var(--bleu-nuit)', whiteSpace: 'pre-line' }}>{messagePreparation.texte}</strong>
      {relaisPret &&
        (actif ? (
          <span className="texte-doux" style={{ lineHeight: 1.4 }}>
            Votre relais sans réseau est activé. Laissez vigiPop ouvert, même écran éteint.
          </span>
        ) : (
          <>
            <span className="texte-doux" style={{ lineHeight: 1.4 }}>
              Si Internet tombe, votre téléphone pourra transporter les demandes d'aide de vos voisins. Activez le relais maintenant.
            </span>
            <Link to="/relais" className="bouton bouton--principal">
              Activer le relais
            </Link>
          </>
        ))}
    </section>
  )
}
