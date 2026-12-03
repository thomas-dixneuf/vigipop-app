// Motif de la marque : les anneaux du point du « i » de Vigipop, une alerte qui se propage.
// Grands anneaux pleins ton sur ton, recadrés ; ils respirent et une onde fine part du centre.
// Décoratif seulement (aria-hidden). Jamais derrière un paragraphe, jamais en mode crise.

type Props = {
  // Centre : nombre = % de la largeur / hauteur, ou valeur CSS (« 236px »)
  x?: number | string
  y?: number | string
  // Rayon de l'anneau extérieur, en px
  rayon?: number
  nombre?: number
  // Couleurs alternées, de l'extérieur vers le centre
  couleurs?: string[]
  // Onde fine qui part du centre (couleur du trait), ou rien
  emission?: string | false
}

const pos = (v: number | string) => (typeof v === 'number' ? `${v}%` : v)

export default function Anneaux({
  x = 50,
  y = 50,
  rayon = 420,
  nombre = 7,
  couleurs = ['#d3ecf3', '#e8f5f9'],
  emission = 'var(--bleu-clair)',
}: Props) {
  const pas = rayon / nombre
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="anneaux"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <svg x={pos(x)} y={pos(y)} overflow="visible">
        {Array.from({ length: nombre }, (_, i) => (
          <circle
            key={i}
            className="anneau"
            r={rayon - i * pas}
            fill={couleurs[i % couleurs.length]}
            style={{ animationDelay: `${-i * 0.35}s` }}
          />
        ))}
        {emission && (
          <>
            <circle className="emission" r={rayon} fill="none" stroke={emission} strokeWidth={2} opacity={0} />
            <circle className="emission" r={rayon} fill="none" stroke={emission} strokeWidth={2} opacity={0} />
          </>
        )}
      </svg>
    </svg>
  )
}

// Pulsation : un point et deux ondes (statut « en direct », seul motif gardé en crise)
export function Pulsation({ couleur = 'currentColor', taille = 22 }: { couleur?: string; taille?: number }) {
  const c = taille / 2
  return (
    <svg aria-hidden="true" focusable="false" width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} className="pulsation" style={{ flexShrink: 0, overflow: 'visible' }}>
      <circle cx={c} cy={c} r={taille * 0.18} fill={couleur} />
      <circle cx={c} cy={c} r={taille * 0.42} fill="none" stroke={couleur} strokeWidth={1.6} />
      <circle cx={c} cy={c} r={taille * 0.42} fill="none" stroke={couleur} strokeWidth={1.6} />
    </svg>
  )
}
