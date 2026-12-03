import type { ReactNode } from 'react'
// Identité « Ondes » : le point du « i » de Vigipop qui émet, comme une alerte qui se propage.
// Décoratif seulement (aria-hidden). Règles : trait fin, opacité faible, jamais derrière un paragraphe,
// aucun motif en crise sauf la pulsation « en direct ».

type Centre = { x?: number | string; y?: number | string }
const pos = (v: number | string) => (typeof v === 'number' ? `${v}%` : v)

function Calque({ x = 50, y = 50, children }: Centre & { children: ReactNode }) {
  return (
    <svg aria-hidden="true" focusable="false" className="ondes" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      <svg x={pos(x)} y={pos(y)} overflow="visible">
        {children}
      </svg>
    </svg>
  )
}

// Le signe complet (lancement, moments de marque)
export default function Ondes({ x, y, nombre = 14, ecart = 30, couleur = 'var(--cyan)', opacite = 0.3 }: Centre & { nombre?: number; ecart?: number; couleur?: string; opacite?: number }) {
  return (
    <Calque x={x} y={y}>
      {Array.from({ length: nombre }, (_, i) => (
        <circle key={i} r={(i + 2) * ecart} fill="none" stroke={couleur} strokeWidth={1} opacity={+(opacite * (1 - i / (nombre + 1))).toFixed(3)} />
      ))}
    </Calque>
  )
}

// Arc de coin : trois arcs recadrés dans un angle (en-têtes du quotidien)
export function ArcDeCoin({ x = '100%', y = 0, rayon = 110, couleur = 'var(--bleu)', opacite = 0.3 }: Centre & { rayon?: number; couleur?: string; opacite?: number }) {
  return (
    <Calque x={x} y={y}>
      {[1, 1.4, 1.8].map((k, i) => (
        <circle key={k} r={rayon * k} fill="none" stroke={couleur} strokeWidth={1} opacity={+(opacite * (1 - i * 0.25)).toFixed(2)} />
      ))}
    </Calque>
  )
}

// Pulsation : un point et deux ondes, seul motif gardé en crise (« en direct »)
export function Pulsation({ couleur = 'currentColor', taille = 22 }: { couleur?: string; taille?: number }) {
  const c = taille / 2
  return (
    <svg aria-hidden="true" focusable="false" width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} className="pulsation" style={{ flexShrink: 0 }}>
      <circle cx={c} cy={c} r={taille * 0.16} fill={couleur} />
      <circle cx={c} cy={c} r={taille * 0.32} fill="none" stroke={couleur} strokeWidth={1.3} opacity={0.6} />
      <circle cx={c} cy={c} r={taille * 0.47} fill="none" stroke={couleur} strokeWidth={1.1} opacity={0.3} />
    </svg>
  )
}
