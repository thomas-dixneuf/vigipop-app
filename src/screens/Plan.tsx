import { useState } from 'react'
import Bandeau112 from '../components/Bandeau112.tsx'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import { champ, libelle } from '../outils/formulaire.ts'
import { kitUrgence, litresEau, usePreparation } from '../outils/preparation.ts'

// « Mon plan en 10 minutes » : enregistré au fur et à mesure sur le téléphone, jamais envoyé
export default function Plan() {
  const { preparation: p, modifier, effacer } = usePreparation()
  const [aConfirmer, setAConfirmer] = useState(false)
  const numero = p.contactTelephone.replace(/[^\d+]/g, '')

  const basculer = (id: string) => modifier({ kit: p.kit.includes(id) ? p.kit.filter((k) => k !== id) : [...p.kit, id] })

  return (
    <div className="ecran">
      <EnTeteRetour retour="/preparer">
        <h1 style={{ fontSize: 26 }}>Mon plan</h1>
      </EnTeteRetour>
      <main className="contenu">
        <p className="texte-doux" style={{ fontSize: 14, lineHeight: 1.45 }}>
          Tout s’enregistre au fur et à mesure, seulement sur ce téléphone. Rien n’est envoyé à VigiPop ni à votre mairie.
        </p>

        <section className="bloc bloc--voile" aria-labelledby="titre-retrouver" style={{ gap: 14 }}>
          <h2 id="titre-retrouver" className="titre">1. Se retrouver</h2>
          <label style={libelle}>
            Si nous sommes séparés, on se retrouve…
            <input style={champ} value={p.rendezVous} maxLength={120} placeholder="Devant l’école, chez un voisin…" onChange={(e) => modifier({ rendezVous: e.target.value })} />
          </label>
          <label style={libelle}>
            Si nous devons partir, on va chez…
            <input style={champ} value={p.refuge} maxLength={120} placeholder="Un proche qui habite ailleurs" onChange={(e) => modifier({ refuge: e.target.value })} />
          </label>
        </section>

        <section className="bloc bloc--voile" aria-labelledby="titre-prevenir" style={{ gap: 14 }}>
          <h2 id="titre-prevenir" className="titre">2. Prévenir un proche</h2>
          <span style={{ fontSize: 14, lineHeight: 1.45 }}>Une seule personne, qui donnera des nouvelles aux autres.</span>
          <label style={libelle}>
            Son prénom
            <input style={champ} value={p.contactNom} maxLength={60} autoComplete="off" onChange={(e) => modifier({ contactNom: e.target.value })} />
          </label>
          <label style={libelle}>
            Son numéro
            <input style={champ} type="tel" inputMode="tel" value={p.contactTelephone} maxLength={20} autoComplete="off" onChange={(e) => modifier({ contactTelephone: e.target.value })} />
          </label>
          {numero.length >= 6 && (
            <a href={`tel:${numero}`} className="bouton bouton--clair">
              Appeler {p.contactNom.trim() || 'ce proche'}
            </a>
          )}
        </section>

        <section className="bloc bloc--voile" aria-labelledby="titre-kit" style={{ gap: 14 }}>
          <h2 id="titre-kit" className="titre">3. Préparer un sac pour 3 jours</h2>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span id="libelle-personnes" style={{ fontSize: 15 }}>Personnes chez moi</span>
            <div role="group" aria-labelledby="libelle-personnes" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button type="button" className="bouton bouton--contour" aria-label="Retirer une personne" style={{ minHeight: 44, width: 44, padding: 0 }} disabled={p.personnes <= 1} onClick={() => modifier({ personnes: p.personnes - 1 })}>
                −
              </button>
              <span aria-live="polite" style={{ width: 32, textAlign: 'center', fontSize: 18, fontWeight: 600 }}>{p.personnes}</span>
              <button type="button" className="bouton bouton--contour" aria-label="Ajouter une personne" style={{ minHeight: 44, width: 44, padding: 0 }} disabled={p.personnes >= 20} onClick={() => modifier({ personnes: p.personnes + 1 })}>
                +
              </button>
            </div>
          </div>
          <span role="status" style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu)' }}>
            {p.kit.length} sur {kitUrgence.length} prêts
          </span>
          <ul className="liste-bloc" style={{ margin: 0 }}>
            {kitUrgence.map((o) => (
              <li key={o.id} style={{ padding: 0 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, padding: '6px 0' }}>
                  <input type="checkbox" checked={p.kit.includes(o.id)} onChange={() => basculer(o.id)} style={{ width: 24, height: 24, flexShrink: 0, accentColor: 'var(--bleu)' }} />
                  {o.id === 'eau' ? `${o.nom} : ${litresEau(p.personnes)} litres` : o.nom}
                </label>
              </li>
            ))}
          </ul>
          <span className="texte-doux" style={{ lineHeight: 1.45 }}>
            Rangez-le dans un endroit facile d’accès, au sec, pas à la cave. Vérifiez-le une fois par an. Source :{' '}
            <a href="https://www.ecologie.gouv.fr/dossiers/comprendre-risques-naturels-sen-proteger/preparer-son-kit-durgence-72-h" target="_blank" rel="noreferrer">
              ministère de la Transition écologique
            </a>
            .
          </span>
        </section>

        {aConfirmer ? (
          <section role="alert" className="bloc bloc--blanc" style={{ gap: 10 }}>
            <strong style={{ fontWeight: 600 }}>Effacer votre plan et votre commune de ce téléphone ?</strong>
            <button
              type="button"
              className="bouton bouton--principal"
              onClick={() => {
                effacer()
                setAConfirmer(false)
              }}
            >
              Oui, tout effacer
            </button>
            <button type="button" className="bouton bouton--contour" onClick={() => setAConfirmer(false)}>
              Non, garder mon plan
            </button>
          </section>
        ) : (
          <button type="button" className="lien-bloc" style={{ marginBottom: 0 }} onClick={() => setAConfirmer(true)}>
            Effacer mon plan
          </button>
        )}

        <Bandeau112 />
      </main>
    </div>
  )
}
