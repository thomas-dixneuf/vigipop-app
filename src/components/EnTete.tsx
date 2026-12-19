import { Link } from 'react-router-dom'
import { useAppState } from '../state/AppState.tsx'
import Icone from './Icone.tsx'
import Logo from './Logo.tsx'
import Anneaux from './Ondes.tsx'
import type { ReactNode } from 'react'

// marque : bandeau Bleu Vigipop avec les anneaux (accueil en veille) ; anneaux={false} en crise (pas de motif) ;
// children : ligne sous le nom de la commune
export default function EnTete({ marque = false, anneaux = true, children }: { marque?: boolean; anneaux?: boolean; children?: ReactNode }) {
  const { notifications, communeAffichee } = useAppState()
  const nonLues = notifications.filter((n) => !n.lue).length
  const entete = (
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(18px + env(safe-area-inset-top)) 20px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className={marque ? 'logo-sur-bleu' : undefined} style={{ display: 'flex' }}>
          <Logo taille={40} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="texte-doux">Commune de</span>
          <span className="titre" style={{ fontSize: marque ? 32 : 20, lineHeight: 1.05 }}>{communeAffichee}</span>
        </div>
      </div>
      <Link
        to="/notifications"
        aria-label={nonLues ? `Notifications, ${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Notifications'}
        style={{
          position: 'relative',
          width: 44,
          height: 44,
          borderRadius: 22,
          border: 'none',
          background: marque ? 'var(--blanc)' : 'transparent',
          boxShadow: marque ? 'var(--ombre)' : 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--bleu-nuit)',
        }}
      >
        <Icone nom="cloche" taille={22} epaisseur={1.7} />
        {nonLues > 0 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              background: 'var(--urgence)',
              border: `2px solid ${marque ? 'var(--blanc)' : 'var(--fond)'}`,
              color: 'var(--blanc)',
              fontSize: 11,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {nonLues}
          </span>
        )}
      </Link>
    </header>
  )
  if (!marque) return entete
  return (
    <div className={anneaux ? 'bandeau-marque' : 'bandeau-marque bandeau-marque--degrade'}>
      {anneaux && <Anneaux x="92%" y={-10} rayon={230} nombre={6} couleurs={['rgba(255, 255, 255, 0.07)', 'rgba(255, 255, 255, 0.03)']} />}
      {entete}
      {children && <div style={{ padding: '0 20px' }}>{children}</div>}
    </div>
  )
}
