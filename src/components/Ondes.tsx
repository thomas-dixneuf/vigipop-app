// Motif de la marque : les anneaux du point du « i » de Vigipop, une alerte qui se propage.
// Grands anneaux pleins ton sur ton, fixes. Ils n'animent qu'à l'ouverture de l'app (rideau, puis anneaux qui jaillissent).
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
  // Ouverture de l'app : les anneaux jaillissent du centre l'un après l'autre, puis restent immobiles
  entree?: { debut: number; rayonDepart?: number }
}

const pos = (v: number | string) => (typeof v === 'number' ? `${v}%` : v)
export const mouvementReduit = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Anneaux fixes, nets et réguliers. Seule animation : leur arrivée à l'ouverture (animation SVG native,
// identique sur ordinateur et dans les applis Android / iOS ; rien si l'utilisateur limite les animations)
export default function Anneaux({ x = 50, y = 50, rayon = 420, nombre = 7, couleurs = ['#d3ecf3', '#e8f5f9'], entree }: Props) {
  const pas = rayon / nombre
  const animer = entree && !mouvementReduit()
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="anneaux"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <svg x={pos(x)} y={pos(y)} overflow="visible">
        {Array.from({ length: nombre }, (_, i) => {
          const r = rayon - i * pas
          // Le plus petit part en premier : l'onde se propage du centre vers l'extérieur
          const ordre = nombre - 1 - i
          const r0 = entree?.rayonDepart ?? 0
          return (
            <circle key={i} r={animer ? r0 : r} fill={couleurs[i % couleurs.length]}>
              {animer && (
                <animate
                  attributeName="r"
                  values={`${r0};${(r * 1.12).toFixed(1)};${(r * 0.97).toFixed(1)};${r}`}
                  keyTimes="0;0.55;0.8;1"
                  dur="0.9s"
                  begin={`${(entree.debut + ordre * 0.12).toFixed(2)}s`}
                  fill="freeze"
                  calcMode="spline"
                  keySplines="0.2 0.7 0.3 1;0.4 0 0.6 1;0.4 0 0.6 1"
                />
              )}
            </circle>
          )
        })}
      </svg>
    </svg>
  )
}

// Rideau d'ouverture : un aplat Bleu Vigipop couvre l'écran puis se resserre dans le logo
export function Rideau({ x, y, rayonFinal }: { x: number | string; y: number | string; rayonFinal: number }) {
  if (mouvementReduit()) return null
  return (
    <svg aria-hidden="true" focusable="false" className="anneaux rideau" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}>
      <svg x={pos(x)} y={pos(y)} overflow="visible">
        <circle r={1400} fill="var(--bleu)">
          <animate attributeName="r" values={`1400;${rayonFinal}`} dur="0.75s" begin="0.15s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.7 0 0.3 1" />
          <animate attributeName="opacity" values="1;0" dur="0.2s" begin="0.85s" fill="freeze" />
        </circle>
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
