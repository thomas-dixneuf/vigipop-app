import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { LogoEnLigne } from '../components/Logo.tsx'
import { serveurLocal, serveurMairie as serveur } from '../services/serveur.ts'
import { comptesDemo } from '../services/serveurLocal.ts'
import BoutonInstaller from './BoutonInstaller.tsx'
import DoubleAuthentification from './DoubleAuthentification.tsx'
import TableauDeBord, { type Coordinateur } from './TableauDeBord.tsx'
import { panneConnexion } from '../services/panneConnexion.ts'
import { ecrireCache, lireCache } from './cache.ts'
import { avecReseau, etatReseau, niveauSession, seDeconnecter, sessionGardee, signalerCoupure } from './horsLigne.ts'
import './mairie.css'

// Point d'entrée de l'espace mairie (#/mairie) : connexion coordinateur, puis tableau de bord
export default function MairieApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [coordinateur, setCoordinateur] = useState<Coordinateur | null | 'refuse' | 'injoignable'>(null)
  const [pret, setPret] = useState(false)
  // Relit le drapeau « nouveau mot de passe » une fois celui-ci choisi
  const [, setMotDePasseChange] = useState(0)

  useEffect(() => {
    if (!serveur) return
    const client = serveur
    let annule = false
    // Sans réseau, une session de plus d'une heure ne peut pas être renouvelée : l'espace mairie s'ouvre quand même,
    // sur la copie de cet ordinateur. Le serveur redemandera une session valide avant tout envoi.
    const ouvrirSansReseau = () => {
      if (annule) return
      const gardee = sessionGardee()
      if (gardee) {
        signalerCoupure()
        setSession((s) => s ?? gardee)
      }
      setPret(true)
    }
    const minuteur = window.setTimeout(ouvrirSansReseau, navigator.onLine ? 5000 : 0)
    void client.auth.getSession().then(({ data }) => {
      window.clearTimeout(minuteur)
      if (annule) return
      if (!data.session) return ouvrirSansReseau()
      setSession(data.session)
      setPret(true)
    })
    const { data } = client.auth.onAuthStateChange((e, s) => {
      // Démarrage sans réseau : « pas de session » veut dire « pas encore vérifiée »
      if (e === 'INITIAL_SESSION' && !s) return
      setSession(s)
    })
    return () => {
      annule = true
      window.clearTimeout(minuteur)
      data.subscription.unsubscribe()
    }
  }, [])

  // Un compte n'est coordinateur que s'il figure dans la table coordinateurs
  useEffect(() => {
    if (!serveur || !session || session.user.is_anonymous) return
    let annule = false
    const cle = `coordinateur-${session.user.id}`
    // Serveur injoignable : on reprend le rattachement connu, pour ouvrir la dernière liste reçue
    const reprendre = () => setCoordinateur(lireCache<Coordinateur>(cle)?.valeur ?? 'injoignable')
    // eslint-disable-next-line react/set-state-in-effect
    if (etatReseau().horsLigne) reprendre()
    void avecReseau(() => serveur!.from('coordinateurs').select('nom, commune_id, communes(nom)').eq('user_id', session.user.id).maybeSingle())
      .then((r) => {
        if (annule) return
        if (!r || r.error) return reprendre()
        const { data } = r
        if (!data) return setCoordinateur('refuse')
        const commune = data.communes as unknown as { nom: string } | null
        const lu = { nom: data.nom, communeId: data.commune_id, communeNom: commune?.nom ?? '' }
        ecrireCache(cle, lu)
        setCoordinateur(lu)
      })
    return () => {
      annule = true
    }
  }, [session])

  if (!serveur) {
    return (
      <Cadre>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Serveur non configuré</h1>
        <p style={{ lineHeight: 1.5 }}>
          L'espace mairie a besoin du serveur Supabase. Renseignez <code>VITE_SUPABASE_URL</code> et{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> (voir <code>.env.example</code>).
        </p>
      </Cadre>
    )
  }

  if (!pret) return null
  if (!session || session.user.is_anonymous) return <ConnexionMairie />

  if (coordinateur === 'refuse') {
    return (
      <Cadre>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Accès réservé aux coordinateurs</h1>
        <p style={{ lineHeight: 1.5 }}>Ce compte n'est rattaché à aucune commune. Demandez à l'équipe vigiPop de l'ajouter.</p>
        <button
          type="button"
          className="mairie-bouton"
          onClick={() => void seDeconnecter()}
        >
          Se déconnecter
        </button>
      </Cadre>
    )
  }
  if (coordinateur === 'injoignable') {
    return (
      <Cadre>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Pas de réseau</h1>
        <p style={{ lineHeight: 1.5 }}>
          Cet ordinateur n’a pas encore de copie des informations de votre commune. Ouvrez l’espace mairie une première fois avec du réseau :
          il s’ouvrira ensuite même pendant une coupure.
        </p>
        <button type="button" className="mairie-bouton mairie-bouton--principal" onClick={() => window.location.reload()}>
          Réessayer
        </button>
      </Cadre>
    )
  }
  // Démonstration hors ligne (données fictives) : pas de double authentification
  // 'aal2' une fois le code validé : lu dans le jeton, sans réseau
  const niveau = serveurLocal ? 'aal2' : niveauSession(session)
  if (!coordinateur) return null

  if (niveau !== 'aal2') {
    return (
      <Cadre>
        <DoubleAuthentification
          serveur={serveur}
          onDeconnexion={() => void seDeconnecter()}
        />
      </Cadre>
    )
  }

  // Mot de passe oublié : connecté par un code reçu par e-mail, la personne choisit un nouveau mot de passe
  if (nouveauMotDePasseDemande()) return <Cadre><NouveauMotDePasse onTermine={() => setMotDePasseChange((n) => n + 1)} /></Cadre>

  return <TableauDeBord coordinateur={coordinateur} />
}

// Drapeau posé quand la connexion vient du code « mot de passe oublié » (onglet en cours seulement)
const CLE_NOUVEAU = 'vigipop-mairie-nouveau-mot-de-passe'
const nouveauMotDePasseDemande = () => sessionStorage.getItem(CLE_NOUVEAU) === '1'

function NouveauMotDePasse({ onTermine }: { onTermine: () => void }) {
  const [motDePasse, setMotDePasse] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const terminer = () => {
    sessionStorage.removeItem(CLE_NOUVEAU)
    onTermine()
  }
  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (motDePasse.length < 10) return setErreur('Au moins 10 caractères.')
    if (motDePasse !== confirmation) return setErreur('Les deux mots de passe ne sont pas identiques.')
    setEnvoi(true)
    setErreur('')
    const { error } = await serveur!.auth.updateUser({ password: motDePasse })
    setEnvoi(false)
    if (error) return setErreur('Le mot de passe n’a pas pu être changé. Réessayez dans un instant.')
    terminer()
  }
  return (
    <>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Choisissez un nouveau mot de passe</h1>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
          Nouveau mot de passe (10 caractères ou plus)
          <input className="mairie-champ" type="password" autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
          Le même, une deuxième fois
          <input className="mairie-champ" type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
        </label>
        {erreur && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>
            {erreur}
          </p>
        )}
        <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={envoi}>
          {envoi ? 'Enregistrement…' : 'Enregistrer et ouvrir l’espace mairie'}
        </button>
      </form>
      <button type="button" className="mairie-bouton" onClick={terminer}>
        Plus tard
      </button>
    </>
  )
}

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <div className="mairie" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="mairie-panneau" style={{ width: 'min(440px, 100%)', gap: 16, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LogoEnLigne hauteur={40} />
          <span style={{ fontWeight: 600, color: 'var(--bleu-nuit)', borderLeft: '1px solid var(--bordure)', paddingLeft: 12 }}>Espace mairie</span>
        </div>
        {children}
        <BoutonInstaller aide />
      </div>
    </div>
  )
}

// L'écran s'ouvre même sans réseau : dire que c'est la connexion Internet qui manque, pas le compte
const SERVEUR_INJOIGNABLE =
  'Pas d’accès au serveur vigiPop : se connecter demande Internet. Vérifiez le Wi-Fi, un VPN ou un antivirus, ou utilisez un ordinateur où l’espace mairie est déjà ouvert.'
const SERVEUR_EN_PANNE = 'Le serveur vigiPop a un problème, votre connexion Internet n’est pas en cause. Réessayez dans quelques minutes.'
const ENVOI_EN_PANNE =
  'L’envoi des e-mails vigiPop est en panne : votre connexion Internet et votre adresse ne sont pas en cause. Connectez-vous avec votre mot de passe si vous l’avez, ou réessayez plus tard.'

function ConnexionMairie() {
  const [oubli, setOubli] = useState(false)
  if (oubli) return <MotDePasseOublie onRetour={() => setOubli(false)} />
  return <ConnexionParMotDePasse onOubli={() => setOubli(true)} />
}

// Mot de passe oublié : un code à 6 chiffres par e-mail (comme pour les habitants), puis la double authentification,
// puis un nouveau mot de passe. Aucune intervention de l'équipe vigiPop, même la nuit.
function MotDePasseOublie({ onRetour }: { onRetour: () => void }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeEnvoye, setCodeEnvoye] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    if (serveurLocal) return setErreur('En démonstration, le mot de passe est « demo ».')
    setEnvoi(true)
    setErreur('')
    const { error } = await serveur!.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } })
    setEnvoi(false)
    const panne = panneConnexion(error)
    if (panne) return setErreur(panne === 'reseau' ? SERVEUR_INJOIGNABLE : ENVOI_EN_PANNE)
    if (error) return setErreur('Le code n’a pas pu être envoyé. Vérifiez l’adresse e-mail de la mairie, ou réessayez dans une minute.')
    setCodeEnvoye(true)
  }
  const verifier = async (e: FormEvent) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    sessionStorage.setItem(CLE_NOUVEAU, '1')
    const { error } = await serveur!.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
    setEnvoi(false)
    if (error) {
      sessionStorage.removeItem(CLE_NOUVEAU)
      setErreur(
        panneConnexion(error) === 'reseau'
          ? SERVEUR_INJOIGNABLE
          : panneConnexion(error) === 'serveur'
            ? SERVEUR_EN_PANNE
            : 'Code incorrect ou expiré. Vérifiez l’e-mail (et les courriers indésirables), ou demandez un nouveau code.',
      )
    }
  }

  return (
    <Cadre>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Mot de passe oublié</h1>
      {!codeEnvoye ? (
        <form onSubmit={envoyer} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ lineHeight: 1.5, margin: 0 }}>Nous envoyons un code à 6 chiffres à l’adresse e-mail de votre compte.</p>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
            E-mail
            <input className="mairie-champ" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          {erreur && (
            <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>
              {erreur}
            </p>
          )}
          <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={envoi}>
            {envoi ? 'Envoi…' : 'Recevoir un code'}
          </button>
        </form>
      ) : (
        <form onSubmit={verifier} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ lineHeight: 1.5, margin: 0 }}>
            Code envoyé à <strong>{email}</strong>. Ensuite, le code de votre application d’authentification vous sera demandé, puis un nouveau mot de passe.
          </p>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
            Code reçu par e-mail
            <input
              className="mairie-champ"
              inputMode="numeric"
              autoComplete="one-time-code"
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
          <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={envoi || code.length !== 6}>
            {envoi ? 'Vérification…' : 'Valider'}
          </button>
          <button type="button" className="mairie-bouton" onClick={() => setCodeEnvoye(false)}>
            Renvoyer un code
          </button>
        </form>
      )}
      <button type="button" className="mairie-bouton mairie-bouton--discret" onClick={onRetour}>
        Retour à la connexion
      </button>
    </Cadre>
  )
}

function ConnexionParMotDePasse({ onOubli }: { onOubli: () => void }) {
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const connecter = async (e: FormEvent) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    const { error } = await serveur!.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
    setEnvoi(false)
    if (error)
      setErreur(
        panneConnexion(error) === 'reseau'
          ? SERVEUR_INJOIGNABLE
          : panneConnexion(error) === 'serveur'
            ? SERVEUR_EN_PANNE
            : 'E-mail ou mot de passe incorrect.',
      )
  }

  return (
    <Cadre>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Connexion à l’espace de votre mairie</h1>
      <form onSubmit={connecter} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
          E-mail
          <input className="mairie-champ" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 600, fontSize: 14 }}>
          Mot de passe
          <input className="mairie-champ" type="password" autoComplete="current-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required />
        </label>
        {erreur && (
          <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>
            {erreur}
          </p>
        )}
        <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={envoi}>
          {envoi ? 'Connexion…' : 'Se connecter'}
        </button>
        <button type="button" className="mairie-bouton mairie-bouton--discret" onClick={onOubli}>
          Mot de passe oublié ?
        </button>
      </form>
      {serveurLocal && (
        <div style={{ background: 'var(--bleu-voile)', borderRadius: 8, padding: '10px 12px', fontSize: 13, lineHeight: 1.5 }}>
          <strong>Compte de démonstration</strong>
          {comptesDemo.map((c) => (
            <div key={c.email}>
              {c.libelle} : <code>{c.email}</code> · mot de passe <code>{c.motDePasse}</code>
            </div>
          ))}
        </div>
      )}
      {/* Application mairie installée : pas de passage vers l'app habitants */}
      {import.meta.env.VITE_VUE !== 'mairie' && (
        <Link to="/" style={{ fontSize: 14 }}>
          Retour à l'app habitants
        </Link>
      )}
    </Cadre>
  )
}
