import { Link } from 'react-router-dom'
import { useAppState } from '../state/AppState.tsx'
import Icone from './Icone.tsx'
import Logo from './Logo.tsx'

export default function EnTete() {
  const { notifications, communeAffichee } = useAppState()
  const nonLues = notifications.filter((n) => !n.lue).length
  return (
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(18px + env(safe-area-inset-top)) 20px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Logo taille={40} />
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="texte-doux">Commune de</span>
          <span className="titre" style={{ fontSize: 19, lineHeight: 1.15 }}>{communeAffichee}</span>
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
          background: 'transparent',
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
              border: '2px solid var(--fond)',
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
}
