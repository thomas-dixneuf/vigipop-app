import Icone from './Icone.tsx'

// Le 112 reste visible sur tout le parcours sinistré : Vigipop complète les secours
export default function Bandeau112({ texte }: { texte?: string }) {
  return (
    <a
      href="tel:112"
      style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 12, color: 'var(--texte-doux)', fontSize: 14, lineHeight: 1.45, minHeight: 44, padding: '2px 2px' }}
    >
      <Icone nom="telephone" couleur="var(--danger)" epaisseur={1.8} />
      <span>
        <strong style={{ color: 'var(--texte)', fontWeight: 600 }}>Danger immédiat ? Appelez le <span style={{ color: 'var(--danger)', fontWeight: 700 }}>112</span>.</strong>{' '}
        {texte ?? 'Vigipop ne remplace pas les secours.'}
      </span>
    </a>
  )
}
