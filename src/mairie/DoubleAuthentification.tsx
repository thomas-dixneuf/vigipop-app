import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { panneConnexion } from '../services/panneConnexion.ts'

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
      const inscription = await serveur.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'vigiPop mairie' })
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
    const panne = panneConnexion(error)
    if (panne === 'serveur') setErreur('Le serveur vigiPop a un problème, votre code n’est pas en cause. Réessayez dans quelques minutes.')
    else if (panne) setErreur('Pas de réseau : le code ne peut pas être vérifié. Réessayez au retour du réseau.')
    else if (error) setErreur('Code incorrect ou expiré. Tapez le code affiché en ce moment dans votre application.')
  }

  return (
    <>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Double authentification</h1>
      {nouveau ? (
        <>
          <p style={{ lineHeight: 1.5, margin: 0 }}>
            Pour protéger votre commune, l'espace mairie demande un code en plus du mot de passe. À faire une seule fois :
          </p>
          <ol style={{ lineHeight: 1.5, margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>
              Sur votre téléphone, installez une application d'authentification : <strong>Google Authenticator</strong> ou{' '}
              <strong>Microsoft Authenticator</strong> (gratuites).
            </li>
            <li>Dans l'application, touchez « + » puis scannez ce QR code.</li>
            <li>
              <strong>Imprimez la clé de secours</strong> et rangez-la dans le coffre de la mairie : si le téléphone est perdu, elle
              permet d'installer le code sur un autre téléphone, même la nuit.
            </li>
            <li>Tapez le code à 6 chiffres affiché par l'application.</li>
          </ol>
          <img src={nouveau.qr} alt="QR code à scanner avec l'application d'authentification" width={180} height={180} style={{ alignSelf: 'center', background: '#fff' }} />
          <button type="button" className="mairie-bouton" onClick={() => imprimerCleDeSecours(nouveau)}>
            Imprimer la clé de secours
          </button>
          <p style={{ fontSize: 13, lineHeight: 1.5, margin: 0 }}>
            Conseil : scannez aussi ce QR code avec le téléphone d'un second agent de la cellule de crise. Pas de caméra ? Saisissez
            cette clé dans l'application : <code style={{ wordBreak: 'break-all' }}>{nouveau.secret}</code>
          </p>
        </>
      ) : (
        <p style={{ lineHeight: 1.5 }}>Tapez le code à 6 chiffres affiché dans votre application d'authentification.</p>
      )}
      <form onSubmit={verifier} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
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
      <p style={{ fontSize: 13, lineHeight: 1.5 }}>
        Téléphone perdu ? Installez le code sur un autre téléphone avec la clé de secours imprimée, ou demandez le code à un
        autre agent qui l'a sur son téléphone. Sans clé de secours : contactez l'équipe vigiPop.
      </p>
      <button type="button" className="mairie-bouton" onClick={onDeconnexion}>
        Se déconnecter
      </button>
    </>
  )
}

// Feuille à imprimer et à ranger au coffre : QR code et clé, pour réinstaller le code sur un nouveau téléphone
function imprimerCleDeSecours({ qr, secret }: { qr: string; secret: string }) {
  const fenetre = window.open('', '_blank', 'width=700,height=800')
  if (!fenetre) return
  const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  fenetre.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Clé de secours vigiPop mairie</title>
<style>body{font-family:system-ui,sans-serif;max-width:560px;margin:32px auto;line-height:1.5;color:#12384a}h1{font-size:22px}
code{font-size:18px;letter-spacing:2px;word-break:break-all;display:block;padding:12px;border:2px solid #12384a;border-radius:8px}
.alerte{border-left:4px solid #b42318;padding-left:12px}</style></head><body>
<h1>Clé de secours · Espace mairie vigiPop</h1>
<p>Imprimée le ${new Date().toLocaleDateString('fr-FR')}. <strong>À ranger dans le coffre de la mairie.</strong></p>
<p class="alerte">Cette feuille donne accès au code de l'espace mairie : ne la photographiez pas, ne l'envoyez pas par e-mail.
Si elle est perdue, demandez à l'équipe vigiPop de réinitialiser la double authentification.</p>
<h2>Si le téléphone est perdu</h2>
<ol><li>Installez Google Authenticator ou Microsoft Authenticator sur un autre téléphone.</li>
<li>Touchez « + », puis scannez ce QR code (ou saisissez la clé ci-dessous).</li>
<li>Connectez-vous à l'espace mairie avec le code affiché.</li></ol>
<img src="${echapper(qr)}" alt="QR code" width="220" height="220">
<p>Clé :</p><code>${echapper(secret)}</code>
<script>window.onload=function(){window.print()}</script></body></html>`)
  fenetre.document.close()
}
