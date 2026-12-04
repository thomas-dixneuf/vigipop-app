// Logo officiel Vigipop, carré arrondi (public/logo.png = logos/vigipop-logo-arrondi.png ; public/logo-slogan.png)
export default function Logo({ taille = 48, slogan = false }: { taille?: number; slogan?: boolean }) {
  return (
    <img
      src={slogan ? './logo-slogan.png' : './logo.png'}
      alt={slogan ? "Vigipop, ensemble face à l'imprévu" : 'Vigipop'}
      width={taille}
      height={taille}
      style={{ display: 'block' }}
    />
  )
}
