// Logos officiels vigiPop (règles : docs/LOGO.md)
// - petit (moins de 64 px : en-têtes, barres) : symbole « Deux voisins » (public/logo-symbole.svg, version épaissie sous 32 px)
// - grand : logo empilé vigi / Pop (public/logo.png), avec slogan au lancement (public/logo-slogan.png)
export default function Logo({ taille = 48, slogan = false }: { taille?: number; slogan?: boolean }) {
  const src = slogan ? './logo-slogan.png' : taille < 32 ? './logo-symbole-petit.svg' : taille < 64 ? './logo-symbole.svg' : './logo.png'
  return (
    <img
      src={src}
      alt={slogan ? "vigiPop, ensemble face à l'imprévu" : 'vigiPop'}
      width={taille}
      height={taille}
      style={{ display: 'block' }}
    />
  )
}
