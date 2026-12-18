import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

// Double authentification de l'espace mairie (docs/SECURITE.md) : après le mot de passe, un code à 6 chiffres
// donné par une application d'authentification (Google Authenticator, Microsoft Authenticator…).
// Le serveur l'exige aussi (migration 0025) : sans ce code, aucune action de coordinateur n'est acceptée.
export default function DoubleAuthentification({ serveur, onDeconnexion }: { serveur: SupabaseClient; onDeconnexion: () => void }) {
  const [facteur, setFacteur] = useState<string | null>(null)
  const [nouveau, setNouveau] = useState<{ qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    let annule = false
    void (async () => {
      const { data, error } = await serveur.auth.mfa.listFactors()
      if (annule) return
      if (error) return setErreur('Serveur injoignable. Réessayez dans un instant.')
      const verifie = data.totp.find((f) => f.status === 'verified')
      if (verifie) return setFacteur(verifie.id)
      // Première fois : on efface une inscription commencée puis abandonnée, et on en crée une neuve
      for (const f of data.all.filter((f) => f.status === 'unverified')) await serveur.auth.mfa.unenroll({ factorId: f.id })
      const inscription = await serveur.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Vigipop mairie' })
      if (annule) return
      if (inscription.error) return setErreur("Impossible de préparer la double authentification. Réessayez dans un instant.")
      setFacteur(inscription.data.id)
      setNouveau({ qr: inscription.data.totp.qr_code, secret: inscription.data.totp.secret })
    })()
    return () => {
      annule = true
    }
  }, [serveur])

  const verifier = async (e: FormEvent) => {
    e.preventDefault()
    if (!facteur) return
    setEnvoi(true)
    setErreur('')
    const { error } = await serveur.auth.mfa.challengeAndVerify({ factorId: facteur, code: code.trim() })
    setEnvoi(false)
    // Réussite : la session passe au niveau « double authentification » et l'espace mairie s'ouvre tout seul
    if (error) setErreur('Code incorrect ou expiré. Tapez le code affiché en ce moment dans votre application.')
  }

  return (
    <>
      <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--bleu-nuit)' }}>Double authentification</h1>
      {nouveau ? (
        <>
          <p style={{ lineHeight: 1.5 }}>
            Pour protéger votre commune, l'espace mairie demande un code en plus du mot de passe. Une seule fois :
            scannez ce QR code avec une application d'authentification (Google Authenticator, Microsoft Authenticator…).
          </p>
          <img src={nouveau.qr} alt="QR code à scanner avec l'application d'authentification" width={180} height={180} style={{ alignSelf: 'center', background: '#fff' }} />
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>
            Pas de caméra ? Saisissez cette clé dans l'application : <code style={{ wordBreak: 'break-all' }}>{nouveau.secret}</code>
          </p>
        </>
      ) : (
        <p style={{ lineHeight: 1.5 }}>Tapez le code à 6 chiffres affiché dans votre application d'authentification.</p>
      )}
      <form onSubmit={verifier} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700, fontSize: 14 }}>
          Code à 6 chiffres
          <input
            className="mairie-champ"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            required
          />
        </label>
        {erreur && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>
            {erreur}
          </p>
        )}
        <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={envoi || !facteur || code.length !== 6}>
          {envoi ? 'Vérification…' : 'Valider'}
        </button>
      </form>
      <p style={{ fontSize: 13, lineHeight: 1.5 }}>Téléphone perdu ? Contactez l'équipe Vigipop pour réinitialiser la double authentification.</p>
      <button type="button" className="mairie-bouton" onClick={onDeconnexion}>
        Se déconnecter
      </button>
    </>
  )
}
