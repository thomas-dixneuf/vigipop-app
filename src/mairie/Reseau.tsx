import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ressources as listeRessources } from '../data/fictif.ts'
import { distanceMetres } from '../outils/carte.ts'
import { heure, serveurMairie as serveur } from '../services/serveur.ts'
import { libelleRessource, type Volontaire } from './aidants.ts'
import type { Benevole, Entreprise } from './Partenaires.tsx'

// Réseau d'entraide de la commune (18/12/2026) : la mairie fait vivre ses volontaires toute l'année,
// voit où il en manque, et leur écrit. C'est ici qu'elle prépare la crise, pas le jour J.

type Inscrit = Volontaire & { disponible?: boolean }
type Message = { id: string; texte: string; categorie: string; created_at: string }

// Secteurs simples autour du centre de la commune : parlants pour un agent, sans découpage officiel
const secteurs = ['Centre', 'Nord', 'Est', 'Sud', 'Ouest'] as const
type Secteur = (typeof secteurs)[number] | 'Non placé'
function secteurDe(v: Inscrit, centre: [number, number]): Secteur {
  if (v.lat == null || v.lng == null) return 'Non placé'
  if (distanceMetres({ lat: centre[0], lng: centre[1] }, { lat: v.lat, lng: v.lng }) < 700) return 'Centre'
  const dy = v.lat - centre[0]
  const dx = (v.lng - centre[1]) * Math.cos((centre[0] * Math.PI) / 180)
  if (Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'Nord' : 'Sud'
  return dx > 0 ? 'Est' : 'Ouest'
}

// Ce qui manque le plus souvent le jour J : un véhicule et un toit dans chaque secteur
const essentiels = ['vehicule', 'heb'] as const

type Props = { communeId: string; centre: [number, number]; enCrise: boolean; benevoles: Benevole[]; entreprises: Entreprise[] }

export default function PageReseau({ communeId, centre, enCrise, benevoles, entreprises }: Props) {
  const [inscrits, setInscrits] = useState<Inscrit[] | null>(null)
  const [messages, setMessages] = useState<Message[] | null>(null)

  // Relu après chaque message envoyé
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let annule = false
    void Promise.all([
      serveur!.from('volontaires').select('*').eq('commune_id', communeId),
      serveur!.from('messages_volontaires').select('*').eq('commune_id', communeId).order('created_at', { ascending: false }).limit(10),
    ]).then(([v, m]) => {
      if (annule) return
      setInscrits(((v.data as Inscrit[] | null) ?? []).filter((x) => x.ressources.length > 0))
      // Table absente tant que la migration 0027 n'est pas lancée
      setMessages(m.error ? null : ((m.data as Message[] | null) ?? []))
    })
    return () => {
      annule = true
    }
  }, [communeId, version])

  if (!inscrits) return <p className="texte-doux">Chargement du réseau…</p>

  const parType = listeRessources.map((r) => ({ ...r, n: inscrits.filter((v) => v.ressources.includes(r.id)).length }))
  const max = Math.max(1, ...parType.map((t) => t.n))
  const places = inscrits.reduce((s, v) => s + (v.ressources.includes('heb') ? v.places_hebergement || 0 : 0), 0)
  const disponibles = inscrits.filter((v) => v.disponible).length
  const pc = benevoles.filter((b) => b.statut !== 'indisponible').length

  const parSecteur = (s: Secteur) => inscrits.filter((v) => secteurDe(v, centre) === s)
  // Les manques, en phrases : ce que la mairie peut chercher à combler avant la crise
  const manques: string[] = []
  if (inscrits.length < 10)
    manques.push(
      `${inscrits.length} volontaire${inscrits.length > 1 ? 's' : ''} seulement : sous 10, l’app n’affiche pas encore « voisins prêts à aider » aux habitants.`,
    )
  for (const t of parType) if (t.id !== 'temps' && t.n < 2) manques.push(`${t.n === 0 ? 'Aucun volontaire' : 'Un seul volontaire'} pour : ${t.label.toLowerCase()}.`)
  for (const s of secteurs) {
    const ici = parSecteur(s)
    const absents = essentiels.filter((e) => !ici.some((v) => v.ressources.includes(e)))
    if (ici.length === 0) manques.push(`Secteur ${s} : aucun volontaire.`)
    else if (absents.length) manques.push(`Secteur ${s} : ${absents.map((e) => (e === 'vehicule' ? 'aucun véhicule' : 'personne pour héberger')).join(', ')}.`)
  }

  return (
    <div className="mairie-pile">
      <div className="mairie-compteurs mairie-compteurs--auto" aria-label="Le réseau en chiffres">
        <div className="mairie-compteur">
          <strong>{inscrits.length}</strong>
          <span>volontaires inscrits</span>
        </div>
        {enCrise && (
          <div className="mairie-compteur">
            <strong>{disponibles}</strong>
            <span>disponibles maintenant</span>
          </div>
        )}
        <div className="mairie-compteur">
          <strong>{places}</strong>
          <span>places d’hébergement chez l’habitant</span>
        </div>
        <div className="mairie-compteur">
          <strong>{pc}</strong>
          <span>bénévoles Protection civile</span>
        </div>
        <div className="mairie-compteur">
          <strong>{entreprises.length}</strong>
          <span>entreprises sous convention</span>
        </div>
      </div>

      <div className="mairie-contenu mairie-contenu--moitie" style={{ padding: 0, maxWidth: 'none' }}>
        <div className="mairie-colonne">
          <section className="mairie-panneau mairie-panneau--fort" aria-labelledby="titre-manques">
            <h2 id="titre-manques">À renforcer</h2>
            {manques.length === 0 ? (
              <p style={{ margin: 0 }}>Chaque type d’aide et chaque secteur a ses volontaires. Gardez le contact : un message de temps en temps suffit.</p>
            ) : (
              <ul className="mairie-manques">
                {manques.slice(0, 8).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            <InviterHabitants />
          </section>

          <section className="mairie-panneau" aria-labelledby="titre-par-type">
            <h2 id="titre-par-type">Ce que vos volontaires proposent</h2>
            <ul className="mairie-barres">
              {parType.map((t) => (
                <li key={t.id}>
                  <span>{t.label}</span>
                  <span className="mairie-niveau" aria-hidden="true">
                    <span style={{ width: `${(t.n / max) * 100}%` }} />
                  </span>
                  <strong>{t.n}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="mairie-panneau" aria-labelledby="titre-secteurs">
            <h2 id="titre-secteurs">Par secteur</h2>
            <p className="texte-doux" style={{ margin: 0 }}>
              Autour du centre de la commune, d’après l’adresse donnée par chaque volontaire.
            </p>
            <table className="mairie-tableau">
              <thead>
                <tr>
                  <th scope="col">Secteur</th>
                  <th scope="col">Volontaires</th>
                  <th scope="col">Véhicule</th>
                  <th scope="col">Hébergement</th>
                </tr>
              </thead>
              <tbody>
                {[...secteurs, 'Non placé' as const].map((s) => {
                  const ici = parSecteur(s)
                  if (s === 'Non placé' && ici.length === 0) return null
                  const n = (e: string) => ici.filter((v) => v.ressources.includes(e)).length
                  return (
                    <tr key={s}>
                      <th scope="row">{s}</th>
                      <td>{ici.length}</td>
                      <td className={n('vehicule') === 0 ? 'mairie-manque-case' : ''}>{n('vehicule')}</td>
                      <td className={n('heb') === 0 ? 'mairie-manque-case' : ''}>{n('heb')}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        </div>

        <div className="mairie-colonne">
          <EcrireAuxVolontaires communeId={communeId} inscrits={inscrits} messages={messages} onEnvoye={() => setVersion((n) => n + 1)} />
          <section className="mairie-panneau" aria-labelledby="titre-liste-volontaires">
            <h2 id="titre-liste-volontaires">Liste des volontaires</h2>
            <p className="texte-doux" style={{ margin: 0 }}>
              Pour les appeler avant ou pendant une crise. Ces coordonnées servent seulement à organiser l’entraide de la commune.
            </p>
            <details>
              <summary className="mairie-bouton" style={{ display: 'inline-flex', alignItems: 'center' }}>
                Voir les {inscrits.length} volontaires
              </summary>
              <ul className="mairie-liste-simple">
                {inscrits.map((v) => (
                  <li key={v.auteur}>
                    <strong>
                      {v.prenom} {v.nom ?? ''}
                    </strong>
                    <span className="texte-doux">
                      {secteurDe(v, centre)} · {v.ressources.map(libelleRessource).join(', ')}
                      {enCrise && v.disponible ? ' · disponible' : ''}
                    </span>
                    {v.telephone && (
                      <a href={`tel:${v.telephone.replace(/\s/g, '')}`} className="mairie-lien-tel">
                        {v.telephone}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </section>
          <p className="texte-doux" style={{ margin: 0, fontSize: 14 }}>
            Protection civile et entreprises : <Link to="/mairie/renforts/protection-civile">fiches des bénévoles</Link> ·{' '}
            <Link to="/mairie/renforts/entreprises">fiches des entreprises</Link>
          </p>
        </div>
      </div>
    </div>
  )
}

// Le lien de l'app, à mettre dans le bulletin municipal, sur le site ou une affiche
function InviterHabitants() {
  const [copie, setCopie] = useState(false)
  // L'espace mairie est publié dans un sous-dossier de l'app (mairie/ ou demo-mairie/)
  const lien = new URL(/\/(demo-)?mairie\/?$/.test(location.pathname) ? '../' : './', location.href.split('#')[0]).href
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid rgba(255,255,255,0.18)', paddingTop: 12 }}>
      <strong>Faire grandir le réseau</strong>
      <span className="texte-doux">
        Bulletin municipal, site de la mairie, réunion de quartier : les habitants s’inscrivent dans l’app, onglet « Entraide ».
      </span>
      <button
        type="button"
        className="mairie-bouton mairie-bouton--principal"
        style={{ alignSelf: 'flex-start', background: 'var(--blanc)', color: 'var(--bleu-nuit)', borderColor: 'var(--blanc)' }}
        onClick={() => {
          void navigator.clipboard?.writeText(lien).then(() => setCopie(true))
        }}
      >
        {copie ? 'Lien copié' : 'Copier le lien de l’app'}
      </button>
    </div>
  )
}

function EcrireAuxVolontaires({ communeId, inscrits, messages, onEnvoye }: { communeId: string; inscrits: Inscrit[]; messages: Message[] | null; onEnvoye: () => void }) {
  const [texte, setTexte] = useState('')
  const [categorie, setCategorie] = useState('')
  const [retour, setRetour] = useState('')
  const destinataires = inscrits.filter((v) => categorie === '' || v.ressources.includes(categorie)).length

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    if (!window.confirm(`Envoyer ce message à ${destinataires} volontaire${destinataires > 1 ? 's' : ''} ?`)) return
    const { error } = await serveur!.from('messages_volontaires').insert({ commune_id: communeId, texte: texte.trim(), categorie })
    if (error) return setRetour('Échec : le message n’est pas parti. Vérifiez que la migration 0027 est lancée.')
    setRetour(`Message envoyé à ${destinataires} volontaire${destinataires > 1 ? 's' : ''} : ils le reçoivent sur leur téléphone et dans l’onglet Entraide.`)
    setTexte('')
    onEnvoye()
  }

  return (
    <section className="mairie-panneau" aria-labelledby="titre-ecrire">
      <h2 id="titre-ecrire">Écrire aux volontaires</h2>
      <p className="texte-doux" style={{ margin: 0 }}>
        Un merci, une réunion d’information, un exercice, un appel avant la tempête. Il arrive sur leur téléphone et dans l’onglet
        Entraide de l’app.
      </p>
      {messages === null ? (
        <p className="texte-doux" style={{ margin: 0 }}>
          Disponible après la mise à jour du serveur (migration 0027).
        </p>
      ) : (
        <form onSubmit={envoyer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 700 }}>
            À qui ?
            <select className="mairie-champ" value={categorie} onChange={(e) => setCategorie(e.target.value)}>
              <option value="">Tous les volontaires</option>
              {listeRessources.map((r) => (
                <option key={r.id} value={r.id}>
                  Ceux qui proposent : {r.label.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 700 }}>
            Message
            <textarea className="mairie-champ" value={texte} maxLength={500} rows={4} onChange={(e) => setTexte(e.target.value)} />
          </label>
          <button type="submit" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start' }} disabled={texte.trim().length < 3 || destinataires === 0}>
            Envoyer à {destinataires} volontaire{destinataires > 1 ? 's' : ''}
          </button>
          {retour && (
            <p role="status" className="mairie-retour" style={{ margin: 0 }}>
              {retour}
            </p>
          )}
        </form>
      )}
      {messages && messages.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong style={{ fontSize: 14 }}>Derniers messages</strong>
          {messages.map((m) => (
            <p key={m.id} style={{ margin: 0, fontSize: 14 }}>
              <span className="texte-doux">
                {new Date(m.created_at).toLocaleDateString('fr-FR')} {heure(m.created_at)} · {m.categorie ? libelleRessource(m.categorie) : 'tous'}
              </span>
              <br />
              {m.texte}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}
