import { Capacitor } from '@capacitor/core'
import { serveurLocal } from '../services/serveur.ts'
import { estInstallee, installerApp, useInstallationPossible } from '../outils/installation.ts'

// Version dédiée de l'espace mairie (dossier mairie/ ou demo-mairie/), avec son propre manifeste « Vigipop Mairie »
const versionDediee = import.meta.env.VITE_VUE === 'mairie'
// Depuis l'app habitant (#/mairie) : on renvoie vers la version dédiée, seule installable comme « Vigipop Mairie ».
// Pas dans les applications Android/iOS, ni dans les maquettes de démonstration (pas de dossier mairie/ à côté).
const lienVersionDediee = !versionDediee && !serveurLocal && typeof window !== 'undefined' && !Capacitor.isNativePlatform()

// « Installer sur cet ordinateur ». L'invitation du navigateur est gardée dès le démarrage (outils/installation.ts) :
// avant, le bouton ratait l'invitation quand elle arrivait avant l'affichage du tableau de bord.
// aide : sur l'écran de connexion, explique comment installer quand le navigateur ne propose pas le bouton.
export default function BoutonInstaller({ aide = false }: { aide?: boolean }) {
  const possible = useInstallationPossible()
  if (estInstallee()) return null

  if (lienVersionDediee) {
    return (
      <a className="mairie-bouton" href="./mairie/#/mairie" style={{ textDecoration: 'none', textAlign: 'center' }}>
        Installer l'espace mairie sur cet ordinateur
      </a>
    )
  }
  if (!versionDediee) return null
  if (possible) {
    return (
      <button type="button" className="mairie-bouton" onClick={() => void installerApp()}>
        Installer sur cet ordinateur
      </button>
    )
  }
  if (!aide) return null
  return (
    <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--texte-doux)', margin: 0 }}>
      Pour l'installer : dans Chrome ou Edge, cliquez sur l'icône d'installation à droite de la barre d'adresse (ou menu ⋮ →
      « Installer Vigipop Mairie »). Sur iPad ou Mac avec Safari : Partager → « Sur l'écran d'accueil » ou « Ajouter au Dock ».
    </p>
  )
}
