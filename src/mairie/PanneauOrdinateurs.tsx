import { useState } from 'react'
import { serveurMairie as serveur } from '../services/serveur.ts'
import { useReseau } from './horsLigne.ts'

// Ordinateur perdu ou volé : « Se déconnecter » ne ferme que cet ordinateur, ce bouton ferme tous les autres
export default function PanneauOrdinateurs() {
  const { horsLigne } = useReseau()
  const [envoi, setEnvoi] = useState(false)
  const [resultat, setResultat] = useState<'fait' | 'erreur' | null>(null)

  const deconnecterAutres = async () => {
    if (!window.confirm('Déconnecter tous les autres ordinateurs de ce compte ? Ils devront se reconnecter avec le mot de passe et la double authentification. Celui-ci reste connecté.')) return
    setEnvoi(true)
    setResultat(null)
    const { error } = await serveur!.auth.signOut({ scope: 'others' })
    setEnvoi(false)
    setResultat(error ? 'erreur' : 'fait')
  }

  return (
    <section className="mairie-panneau" aria-labelledby="titre-ordinateurs">
      <h2 id="titre-ordinateurs">Ordinateur perdu ou volé</h2>
      <p className="texte-doux" style={{ margin: 0 }}>
        « Se déconnecter » ne ferme que l’ordinateur utilisé. Si un autre a été perdu ou volé, fermez ici tous les autres d’un coup, puis changez
        le mot de passe avec « Mot de passe oublié ? ».
      </p>
      <button type="button" className="mairie-bouton" style={{ alignSelf: 'flex-start' }} disabled={horsLigne || envoi} onClick={() => void deconnecterAutres()}>
        {envoi ? 'Déconnexion…' : 'Déconnecter les autres ordinateurs'}
      </button>
      {horsLigne && <p className="texte-doux" style={{ margin: 0 }}>Impossible sans réseau.</p>}
      {resultat && (
        <p role={resultat === 'erreur' ? 'alert' : 'status'} style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: resultat === 'erreur' ? 'var(--danger)' : undefined }}>
          {resultat === 'erreur'
            ? 'Les autres ordinateurs n’ont pas pu être déconnectés. Réessayez dans un instant.'
            : 'C’est fait. Un ordinateur encore ouvert peut garder l’accès jusqu’à une heure, et la copie des informations déjà enregistrée dessus n’est pas effacée à distance.'}
        </p>
      )}
    </section>
  )
}
