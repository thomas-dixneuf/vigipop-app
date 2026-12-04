// Motif de la marque : les anneaux du point du « i » de Vigipop, une alerte qui se propage.
// Grands anneaux pleins ton sur ton, fixes ; une onde fine part du centre et s'efface.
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
  // Rayon de départ de l'onde (bord du logo), en px
  depart?: number
}

const pos = (v: number | string) => (typeof v === 'number' ? `${v}%` : v)
const mouvementReduit = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Anneaux fixes, nets et réguliers ; seule une onde fine part du centre et s'efface (animation SVG,
// identique sur tous les navigateurs et dans les applis Android / iOS)
export default function Anneaux({
  x = 50,
  y = 50,
  rayon = 420,
  nombre = 7,
  couleurs = ['#d3ecf3', '#e8f5f9'],
  emission = 'var(--bleu-clair)',
  depart = 0,
}: Props) {
  const pas = rayon / nombre
  const animer = emission && !mouvementReduit()
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="anneaux"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <svg x={pos(x)} y={pos(y)} overflow="visible">
        {Array.from({ length: nombre }, (_, i) => (
          <circle key={i} r={rayon - i * pas} fill={couleurs[i % couleurs.length]} />
        ))}
        {animer &&
          [0, 2].map((retard) => (
            <circle key={retard} r={depart} fill="none" stroke={emission} strokeWidth={2.5} opacity={0}>
              <animate attributeName="r" from={depart} to={rayon} dur="4s" begin={`${retard}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines="0.2 0.6 0.3 1" />
              <animate attributeName="opacity" values="0.9;0" dur="4s" begin={`${retard}s`} repeatCount="indefinite" />
            </circle>
          ))}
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
