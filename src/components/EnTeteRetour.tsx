import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Icone from './Icone.tsx'

// En-tête des écrans secondaires : bouton retour + titre
export default function EnTeteRetour({ retour, children }: { retour: string; children: ReactNode }) {
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'calc(16px + env(safe-area-inset-top)) 20px 8px' }}>
      <Link
        to={retour}
        aria-label="Retour"
        style={{ width: 44, height: 44, marginLeft: -10, borderRadius: 22, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--bleu-nuit)', flexShrink: 0 }}
      >
        <Icone nom="retour" taille={24} epaisseur={1.8} />
      </Link>
      <div style={{ display: 'flex', flexDirection: 'column' }}>{children}</div>
    </header>
  )
}
