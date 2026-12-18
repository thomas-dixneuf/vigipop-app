import { useEffect, useState } from 'react'
import { COMMUNE_ID, serveur } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

type Message = { id: string; texte: string; categorie: string; created_at: string }

// Messages de la mairie à ses volontaires (migration 0027) : un merci, une réunion, un appel avant la tempête.
// Seulement pour les habitants qui ont proposé leur aide, et seulement ceux qui concernent ce qu'ils offrent.
export default function MessagesMairie() {
  const { utilisateur, offresEnregistrees, ressources } = useAppState()
  const volontaire = !!utilisateur && offresEnregistrees && ressources.length > 0
  const [messages, setMessages] = useState<Message[]>([])

  useEffect(() => {
    if (!serveur || !volontaire) return
    let annule = false
    void serveur
      .from('messages_volontaires')
      .select('id, texte, categorie, created_at')
      .eq('commune_id', COMMUNE_ID)
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data, error }) => {
        // Table absente avant la migration 0027 : rien à afficher
        if (annule || error || !data) return
        setMessages((data as Message[]).filter((m) => m.categorie === '' || (ressources as string[]).includes(m.categorie)))
      })
    return () => {
      annule = true
    }
  }, [volontaire, ressources])

  if (!volontaire || messages.length === 0) return null
  return (
    <section aria-labelledby="titre-messages-mairie" className="bloc" style={{ background: 'var(--bleu-voile)', gap: 10 }}>
      <h2 id="titre-messages-mairie" className="titre-section" style={{ margin: 0 }}>
        Message de votre mairie
      </h2>
      {messages.map((m) => (
        <p key={m.id} style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
          <span className="texte-doux" style={{ fontSize: 13, display: 'block' }}>
            {new Date(m.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
          </span>
          {m.texte}
        </p>
      ))}
    </section>
  )
}
