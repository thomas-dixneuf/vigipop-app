import { useState } from 'react'
import { serveur, type MessagePreparation } from '../services/serveur.ts'
import { avecReseau, useReseau } from './horsLigne.ts'

const MODELE = 'Fortes intempéries possibles dans les prochaines heures. Chargez votre téléphone, ouvrez vigiPop et laissez l’app ouverte.'

// Hors crise : prévenir tous les habitants tant qu'Internet marche (migration 0029)
export default function PrevenirHabitants({ message, communeId, onChange }: { message: MessagePreparation | null | undefined; communeId: string; onChange: () => void }) {
  const [texte, setTexte] = useState(MODELE)
  const [retour, setRetour] = useState<{ erreur: boolean; texte: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const { horsLigne } = useReseau()

  // Écriture directe, comme le déclenchement de la crise : ce message n'a de sens que s'il part tout de suite
  const ecrire = async (nouveau: string | null) => {
    if (nouveau && !window.confirm('Envoyer ce message à tous les habitants de la commune ?')) return
    setEnvoi(true)
    const r = await avecReseau(() =>
      serveur!
        .from('communes')
        .update({ message_preparation: nouveau, message_preparation_a: nouveau ? new Date().toISOString() : null })
        .eq('id', communeId)
        .select('id'),
    )
    setEnvoi(false)
    if (!r || r.error || !r.data?.length) return setRetour({ erreur: true, texte: 'Échec : le message n’a pas changé chez les habitants. Vérifiez la connexion.' })
    setRetour({ erreur: false, texte: nouveau ? 'Message envoyé. Il reste 3 jours sur l’accueil des habitants, ou jusqu’à ce que vous le retiriez.' : 'Message retiré de l’accueil des habitants.' })
    onChange()
  }

  return (
    <section className="mairie-panneau" aria-labelledby="titre-prevenir">
      <h2 id="titre-prevenir">Prévenir avant une crise</h2>
      {message === undefined ? (
        <p className="texte-doux">Disponible après la mise à jour du serveur (migration 0029).</p>
      ) : (
        <>
          <p className="texte-doux" style={{ fontSize: 15, lineHeight: 1.5 }}>
            Tempête ou crue annoncée : écrivez à tous les habitants tant qu’Internet marche. Sur Android, vigiPop leur propose aussi d’activer le relais sans réseau.
            Ce message ne déclenche pas le mode crise et ne remplace pas FR-Alert.
          </p>
          {message && (
            <div className="mairie-geste">
              <span style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 }}>
                <strong>Affiché chez les habitants depuis {new Date(message.a).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}</strong>
                <span style={{ fontSize: 15, lineHeight: 1.5 }}>{message.texte}</span>
              </span>
              <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne || envoi} onClick={() => void ecrire(null)}>
                Retirer
              </button>
            </div>
          )}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            {message ? 'Nouveau message' : 'Message'}
            <textarea className="mairie-champ" rows={4} maxLength={300} value={texte} onChange={(e) => setTexte(e.target.value)} />
          </label>
          <button
            type="button"
            className="mairie-bouton mairie-bouton--principal"
            style={{ alignSelf: 'flex-start' }}
            data-reseau="bloque"
            disabled={horsLigne || envoi || texte.trim().length < 3}
            onClick={() => void ecrire(texte.trim())}
          >
            Envoyer à tous les habitants
          </button>
        </>
      )}
      {retour && (
        <p role="status" className={`mairie-retour${retour.erreur ? ' mairie-retour--erreur' : ''}`}>
          {retour.texte}
        </p>
      )}
    </section>
  )
}
