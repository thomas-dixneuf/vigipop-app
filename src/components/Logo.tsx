// Logos officiels vigiPop (règles : docs/LOGO.md)
// Un seul logo partout (choix de Thomas, 19/12/2026) : le symbole « Deux voisins », seul ou complété par le nom
// écrit avec les lettres du logo (LogoEnLigne, LogoVertical). L'ancien logo empilé (public/logo.png) n'est plus affiché.
// Symbole seul : public/logo-symbole.svg, version épaissie sous 32 px.
export default function Logo({ taille = 48 }: { taille?: number }) {
  const src = taille < 32 ? './logo-symbole-petit.svg' : './logo-symbole.svg'
  return (
    <img
      src={src}
      alt="vigiPop"
      width={taille}
      height={taille}
      style={{ display: 'block' }}
    />
  )
}

// Symbole + nom sur une ligne (bandeaux étroits : en-tête de l'espace mairie). Le nom garde les lettres du logo :
// jamais « vigiPop » retapé dans une police. « fonce » : pour un fond bleu.
export function LogoEnLigne({ hauteur = 32, fond = 'clair' }: { hauteur?: number; fond?: 'clair' | 'fonce' }) {
  return (
    <img
      src={fond === 'fonce' ? './logo-en-ligne-fonce.svg' : './logo-en-ligne.svg'}
      alt="vigiPop"
      height={hauteur}
      width={Math.round((hauteur * 875) / 256)}
      style={{ display: 'block' }}
    />
  )
}

// Symbole au-dessus du nom (écran de lancement, demande de Thomas 19/12/2026) : le nom garde les lettres du logo.
// « fonce » : pour un fond sombre (accès d'urgence). Proportions 600 × 545, le symbole fait la moitié de la largeur.
export function LogoVertical({ largeur = 240, fond = 'clair' }: { largeur?: number; fond?: 'clair' | 'fonce' }) {
  return (
    <img
      src={fond === 'fonce' ? './logo-vertical-fonce.svg' : './logo-vertical.svg'}
      alt="vigiPop"
      width={largeur}
      height={Math.round((largeur * 545) / 600)}
      style={{ display: 'block' }}
    />
  )
}
