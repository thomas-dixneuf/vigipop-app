// Dessine le plan de Rivebelle, la commune fictive de la démonstration : public/carte-rivebelle.svg
// Aucune vraie ville : une mairie qui joue l'exercice ne voit pas les rues d'une autre commune.
// Usage : node scripts/carte-rivebelle.mjs  (le résultat est toujours le même)
import { writeFileSync } from 'node:fs'

// Mêmes limites que src/data/rivebelle.ts
const SUD = 47.0345, NORD = 47.0825, OUEST = -0.92, EST = -0.84
const L = 6080, H = 5340 // 1 unité ≈ 1 m
const x = (lng) => ((lng - OUEST) / (EST - OUEST)) * L
const y = (lat) => ((NORD - lat) / (NORD - SUD)) * H

let graine = 20270102
const alea = () => ((graine = (graine * 48271) % 2147483647) / 2147483647)
const entre = (a, b) => a + alea() * (b - a)
const r = (n) => Math.round(n)

// La Rive : d'ouest en est, au milieu de la zone inondable de la démonstration
const riviere = [[-0.921, 47.0478], [-0.908, 47.0503], [-0.897, 47.0537], [-0.8862, 47.0569], [-0.879, 47.0576], [-0.8735, 47.0584], [-0.865, 47.0592], [-0.852, 47.0572], [-0.839, 47.0578]].map(([a, b]) => [x(a), y(b)])
const courbe = (p) => {
  let d = `M${r(p[0][0])} ${r(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c
    d += `C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (e[0] - b[0]) / 6)} ${r(c[1] - (e[1] - b[1]) / 6)} ${r(c[0])} ${r(c[1])}`
  }
  return d
}
const distSegment = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
const distRiviere = (p) => Math.min(...riviere.slice(1).map((b, i) => distSegment(p, riviere[i], b)))
const mi = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// Campagne : parcelles et bois
const campagne = []
const C = 16, R = 14
const noeuds = Array.from({ length: R + 1 }, (_, j) => Array.from({ length: C + 1 }, (_, i) => [(i * L) / C + (i % C ? entre(-110, 110) : 0), (j * H) / R + (j % R ? entre(-110, 110) : 0)]))
const verts = ['#eef3ea', '#e8f0e4', '#f3f4ea', '#edf1e6', '#f1f3ec']
for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
  const p = [noeuds[j][i], noeuds[j][i + 1], noeuds[j + 1][i + 1], noeuds[j + 1][i]]
  const bois = alea() < 0.11
  campagne.push(`<path fill="${bois ? '#cfe2cc' : verts[Math.floor(alea() * 5)]}" d="M${p.map((q) => q.map(r).join(' ')).join('L')}Z"/>`)
}

// Le bourg : rues en anneaux et en rayons autour de la place, déformées au hasard
const centre = [x(-0.88), y(47.0603)]
const rayons = [95, 230, 380, 540, 710, 890, 1080, 1280]
const N = 24
const anneaux = rayons.map((d, k) => Array.from({ length: N }, (_, i) => {
  const a = (i / N) * 2 * Math.PI + entre(-0.05, 0.05)
  const dd = d * entre(0.93, 1.07) * (1 + 0.12 * Math.cos(2 * a) + 0.05 * Math.sin(3 * a))
  return [centre[0] + dd * Math.cos(a) * 1.12, centre[1] + dd * Math.sin(a) * 0.95 + (k > 3 ? 40 : 0)]
}))
const pas = [6, 3, 3, 2, 2, 1, 1, 1] // moins de rayons près de la place
const principal = (i) => i % 6 === 0
const rues = [], grandes = [], ilots = [], batiments = []
const loin = (a, b, m) => [0, 0.25, 0.5, 0.75, 1].every((t) => distRiviere(mi(a, b, t)) > m)
const trait = (a, b) => `M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}`
anneaux.forEach((an, k) => {
  const p = pas[k]
  for (let i = 0; i < N; i += p) {
    const a = an[i], b = an[(i + p) % N]
    if (k === 7 && alea() < 0.45) continue
    if (loin(a, b, 45)) (k === 3 ? grandes : rues).push(trait(a, b))
  }
  if (k === 0) return
  for (let i = 0; i < N; i += p) {
    const a = anneaux[k - 1][i - (i % pas[k - 1])], b = an[i]
    if (i % pas[k - 1] !== 0 && !loin(a, b, 45)) continue
    if (principal(i)) grandes.push(trait(anneaux[k - 1][i], b))
    else if (loin(a, b, 45)) rues.push(trait(i % pas[k - 1] === 0 ? anneaux[k - 1][i] : mi(anneaux[k - 1][i - (i % pas[k - 1])], anneaux[k - 1][(i - (i % pas[k - 1]) + pas[k - 1]) % N], (i % pas[k - 1]) / pas[k - 1]), b))
  }
  // Maisons : en bordure de chaque îlot
  for (let i = 0; i < N; i += p) {
    const q = [anneaux[k - 1][i], anneaux[k - 1][(i + p) % N], an[(i + p) % N], an[i]]
    if (k === 7 && alea() < 0.4) continue
    const g = [0, 1].map((n) => q.reduce((s, v) => s + v[n], 0) / 4)
    const parc = k > 1 && k < 7 && alea() < 0.07
    if (distRiviere(g) > 70) ilots.push(`<path fill="${parc ? '#cfe5cf' : '#f4f2ee'}" d="M${q.map((v) => v.map(r).join(' ')).join('L')}Z"/>`)
    if (parc) continue
    for (let c = 0; c < 4; c++) {
      const a = mi(q[c], g, 0.24), b = mi(q[(c + 1) % 4], g, 0.24)
      const lg = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(lg / (k < 3 ? 24 : 34))
      const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      for (let m = 0; m < n; m++) {
        if (alea() < (k < 3 ? 0.06 : 0.2)) continue
        const o = mi(a, b, (m + 0.5) / n)
        if (distRiviere(o) < 75) continue
        const w = k < 3 ? entre(18, 23) : entre(13, 22), h = entre(11, 17)
        batiments.push(`<rect x="${r(-w / 2)}" y="${r(-h / 2)}" width="${r(w)}" height="${r(h)}" transform="translate(${r(o[0])} ${r(o[1])})rotate(${r(ang)})"/>`)
      }
    }
  }
})
// Routes vers les communes voisines
const routes = [0, 6, 12, 18].map((i) => {
  const a = anneaux[7][i], v = [a[0] - centre[0], a[1] - centre[1]], n = Math.hypot(...v)
  const b = [a[0] + (v[0] / n) * 1300 + entre(-200, 200), a[1] + (v[1] / n) * 1100 + entre(-150, 150)]
  const c = [centre[0] + (v[0] / n) * 4600, centre[1] + (v[1] / n) * 4000]
  return courbe([anneaux[6][i], a, b, c])
})
const nom = (t, lng, lat, taille, c, plus = '') => `<text x="${r(x(lng))}" y="${r(y(lat))}" font-size="${taille}" fill="${c}" ${plus}>${t}</text>`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" font-family="Plus Jakarta Sans Variable,Plus Jakarta Sans,Arial,sans-serif" text-anchor="middle">
<rect width="${L}" height="${H}" fill="#eef3ea"/><g stroke="#e2e9dd" stroke-width="5">${campagne.join('')}</g>
<g>${ilots.join('')}</g>
<path d="${courbe(riviere)}" fill="none" stroke="#dcebdd" stroke-width="130"/><path d="${courbe(riviere)}" fill="none" stroke="#a9d3e3" stroke-width="66" stroke-linecap="round"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#d9dcdc" stroke-width="17" d="${rues.join('')}"/><path stroke="#ccd3d5" stroke-width="30" d="${grandes.join('')}${routes.join('')}"/><path stroke="#fff" stroke-width="12" d="${rues.join('')}"/><path stroke="#fff" stroke-width="23" d="${grandes.join('')}${routes.join('')}"/></g>
<g fill="#dcd9d3" stroke="#cbc7bf" stroke-width="1">${batiments.join('')}</g>
<g stroke="#fff" stroke-width="9" paint-order="stroke" stroke-linejoin="round" font-weight="600">
${nom('Rivebelle', -0.88, 47.0612, 74, '#12384a')}
${nom('Les Prés', -0.8712, 47.0655, 46, '#5b6b72')}${nom('La Gare', -0.8905, 47.0648, 46, '#5b6b72')}${nom('Bord de Rive', -0.8768, 47.0592, 40, '#5b6b72')}${nom('Saint-Jean', -0.8862, 47.0519, 46, '#5b6b72')}${nom('Le Moulin', -0.8716, 47.053, 46, '#5b6b72')}
</g>
<g font-style="italic" font-size="44" fill="#3f7f9a"><text transform="translate(${r(x(-0.9))} ${r(y(47.0517))})rotate(-24)">La Rive</text><text transform="translate(${r(x(-0.8585))} ${r(y(47.0578))})rotate(8)">La Rive</text></g>
</svg>`
writeFileSync(new URL('../public/carte-rivebelle.svg', import.meta.url), svg)
console.log(`carte-rivebelle.svg : ${Math.round(svg.length / 1024)} Ko`)
