import { Link } from 'react-router-dom'
import { activerRelais, useRelais } from '../relais/relais.ts'
import { relaisDisponible } from '../relais/transport.ts'

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

// Relais entre téléphones, là où il sert : ma demande qui ne part pas, ou l'aide à celles des voisins.
// Android seulement : ailleurs, rien ne s'affiche.
export default function CarteRelais({ pourMaDemande = false }: { pourMaDemande?: boolean }) {
  const { actif, voisins, mienne, erreur, cles } = useRelais()
  // Sans la clé de la commune, rien ne peut être chiffré : on ne promet rien
  if (!relaisDisponible || Object.keys(cles).length === 0) return null
  return (
    <section className="carte" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--bleu-nuit)' }}>
        {pourMaDemande ? 'Passer par les téléphones voisins' : actif ? 'Votre relais est en marche' : 'Internet peut tomber : activez le relais'}
      </span>
      <span className="texte-doux" style={{ lineHeight: 1.4 }} role="status">
        {!actif
          ? pourMaDemande
            ? 'Sans Internet, votre demande peut passer de téléphone en téléphone jusqu’à la mairie. Elle est chiffrée : vos voisins ne peuvent pas la lire.'
            : 'Votre téléphone transportera les demandes d’aide de vos voisins jusqu’à la mairie. Elles sont chiffrées : vous ne les voyez pas. Laissez vigiPop ouvert, même écran éteint.'
          : voisins.length === 0
            ? 'Aucun téléphone vigiPop à portée pour l’instant. La recherche continue, même en vous déplaçant.'
            : `${pluriel(voisins.length, 'téléphone vigiPop relié', 'téléphones vigiPop reliés')}.${
                pourMaDemande && mienne?.confiee ? ' Votre demande leur est confiée, sans garantie qu’elle arrive : essayez aussi le SMS.' : ''
              }`}
      </span>
      {erreur && (
        <span role="alert" style={{ fontSize: 14, lineHeight: 1.4 }}>
          {erreur}
        </span>
      )}
      {actif ? (
        <Link to="/relais" style={{ fontSize: 15, fontWeight: 600, minHeight: 44, display: 'flex', alignItems: 'center' }}>
          Voir le relais
        </Link>
      ) : (
        <button type="button" className="bouton bouton--clair" style={{ minHeight: 48, fontSize: 16 }} onClick={() => activerRelais(true)}>
          Activer le relais Bluetooth
        </button>
      )}
    </section>
  )
}
