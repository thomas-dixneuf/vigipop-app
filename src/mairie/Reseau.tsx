import { useState, type FormEvent } from 'react'
import { ressources as listeRessources } from '../data/fictif.ts'
import { distanceMetres } from '../outils/carte.ts'
import { heure } from '../services/serveur.ts'
import { correspond, libelleRessource, offreLisible, precisionsDe } from './aidants.ts'
import { chargerReseau, cleReseau, type Inscrit, type MessageVolontaires as Message } from './copies.ts'
import { envoyer as envoyerGeste, useLecture, useReseau } from './horsLigne.ts'
import type { Benevole, Entreprise } from './Partenaires.tsx'

// Réseau d'entraide de la commune (18/12/2026) : la mairie fait vivre ses volontaires toute l'année,
// voit où il en manque, et leur écrit. C'est ici qu'elle prépare la crise, pas pendant.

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

// Ce qui manque le plus souvent en crise : un véhicule et un toit dans chaque secteur
const essentiels = ['vehicule', 'heb'] as const

type Props = { communeId: string; centre: [number, number]; enCrise: boolean; benevoles: Benevole[]; entreprises: Entreprise[] }

export default function PageReseau({ communeId, centre, enCrise, benevoles, entreprises }: Props) {
  // Relu après chaque message envoyé
  const [version, setVersion] = useState(0)
  const [recherche, setRecherche] = useState('')
  const { copie, manque } = useLecture(cleReseau(communeId), () => chargerReseau(communeId), version)
  if (!copie)
    return <p className="texte-doux">{manque ? 'Cet ordinateur n’a pas encore de copie du réseau d’entraide. Il s’affichera au retour du réseau.' : 'Chargement du réseau…'}</p>
  const { inscrits, messages } = copie.valeur

  const parType = listeRessources.map((r) => ({ ...r, n: inscrits.filter((v) => v.ressources.includes(r.id)).length }))
  // Combien de volontaires ont déclaré chaque matériel ou compétence, les plus courants d'abord
  const detail = (['materiel', 'competences'] as const).map((type) => {
    const n = new Map<string, number>()
    for (const v of inscrits) for (const p of precisionsDe(v, type)) n.set(p, (n.get(p) ?? 0) + 1)
    return { type, lignes: [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')) }
  })
  const trouves = inscrits.filter((v) => correspond(recherche, [v.prenom, v.nom ?? '', ...v.ressources.flatMap((r) => [libelleRessource(r), ...precisionsDe(v, r)])]))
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
    <div className="mairie-pile" style={{ padding: 0 }}>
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
            {detail.map(
              ({ type, lignes }) =>
                lignes.length > 0 && (
                  <div key={type} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>{type === 'materiel' ? 'Matériel déclaré' : 'Compétences déclarées, non vérifiées'}</strong>
                    <span className="mairie-aidant-etiquettes">
                      {lignes.map(([p, n]) => (
                        <span key={p} className="mairie-etiquette">
                          {p} · {n}
                        </span>
                      ))}
                    </span>
                  </div>
                ),
            )}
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
              Matériel et compétences sont déclarés par l’habitant, non vérifiés.
            </p>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
              Matériel ou compétence recherché
              <input type="search" className="mairie-champ" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Ex. : pompe, infirmier, arabe" />
            </label>
            {recherche.trim() && trouves.length === 0 && <p style={{ margin: 0 }}>Personne n’a déclaré cela.</p>}
            <details open={recherche.trim() ? true : undefined}>
              <summary className="mairie-bouton" style={{ display: 'inline-flex', alignItems: 'center' }}>
                {recherche.trim() ? `${trouves.length} volontaire${trouves.length > 1 ? 's' : ''} sur ${inscrits.length}` : `Voir les ${inscrits.length} volontaires`}
              </summary>
              <ul className="mairie-liste-simple">
                {trouves.map((v) => (
                  <li key={v.auteur}>
                    <strong>
                      {v.prenom} {v.nom ?? ''}
                    </strong>
                    <span className="texte-doux">
                      {secteurDe(v, centre)} · {v.ressources.map((r) => offreLisible(v, r)).join(' · ')}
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--filet)', paddingTop: 12 }}>
      <strong>Faire grandir le réseau</strong>
      <span className="texte-doux">
        Bulletin municipal, site de la mairie, réunion de quartier : les habitants s’inscrivent dans l’app, onglet « Entraide ».
      </span>
      <button
        type="button"
        className="mairie-bouton mairie-bouton--principal"
        style={{ alignSelf: 'flex-start' }}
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
  const { horsLigne } = useReseau()
  const destinataires = inscrits.filter((v) => categorie === '' || v.ressources.includes(categorie)).length

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    if (!horsLigne && !window.confirm(`Envoyer ce message à ${destinataires} volontaire${destinataires > 1 ? 's' : ''} ?`)) return
    const r = await envoyerGeste({
      table: 'messages_volontaires',
      type: 'insert',
      valeur: { commune_id: communeId, texte: texte.trim(), categorie },
      libelle: `Message aux volontaires (${categorie ? libelleRessource(categorie) : 'tous'})`,
      relire: true,
    })
    if (r.erreur) return setRetour('Échec : le message n’est pas parti. Vérifiez que la migration 0027 est lancée.')
    setTexte('')
    if (r.differe) return setRetour('Message préparé, pas encore envoyé. Vous le relirez avant l’envoi, au retour du réseau.')
    setRetour(`Message envoyé à ${destinataires} volontaire${destinataires > 1 ? 's' : ''} : ils le reçoivent sur leur téléphone et dans l’onglet Entraide.`)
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
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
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
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Message
            <textarea className="mairie-champ" value={texte} maxLength={500} rows={4} onChange={(e) => setTexte(e.target.value)} />
          </label>
          <button type="submit" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start' }} disabled={texte.trim().length < 3 || destinataires === 0}>
            {horsLigne ? 'Préparer le message' : `Envoyer à ${destinataires} volontaire${destinataires > 1 ? 's' : ''}`}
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
