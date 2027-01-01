import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Bandeau112 from '../components/Bandeau112.tsx'
import ChampAdresse from '../components/ChampAdresse.tsx'
import EnTeteRetour from '../components/EnTeteRetour.tsx'
import Icone from '../components/Icone.tsx'
import { chercherAdresse } from '../outils/carte.ts'
import { nomDeCommune } from '../outils/commune.ts'
import { etapesPlan, usePreparation } from '../outils/preparation.ts'
import { historiqueCommune, nomsEvenements, type Historique } from '../outils/risques.ts'
import { useAppState } from '../state/AppState.tsx'

const fois = (n: number) => `${n} fois`

// « Se préparer » : ouvert à tous, sans compte et dans toute la France (choix de Thomas, 01/01/2027)
export default function Preparer() {
  const { utilisateur, mode } = useAppState()
  const { preparation, modifier } = usePreparation()
  const { commune } = preparation
  const [edition, setEdition] = useState(false)
  const [lecture, setLecture] = useState<{ code: string; historique: Historique | null } | null>(null)
  const [partage, setPartage] = useState('')
  const plan = etapesPlan(preparation)
  const communeDuCompte = utilisateur && (utilisateur.pays ?? 'FR') === 'FR' ? utilisateur.commune : ''

  // Avec un compte, sa commune est déjà connue : pas besoin de la redemander
  const aTrouver = !commune && !edition ? communeDuCompte : ''
  useEffect(() => {
    if (!aTrouver) return
    let annule = false
    void chercherAdresse(nomDeCommune(aTrouver), 'municipality').then((liste) => {
      const trouvee = liste.find((c) => c.libelle === aTrouver)
      if (!annule && trouvee?.code) modifier({ commune: { code: trouvee.code, nom: nomDeCommune(trouvee.libelle) } })
    })
    return () => {
      annule = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aTrouver])

  const code = commune?.code
  useEffect(() => {
    if (!code) return
    let annule = false
    historiqueCommune(code)
      .then((historique) => !annule && setLecture({ code, historique }))
      .catch(() => !annule && setLecture({ code, historique: null }))
    return () => {
      annule = true
    }
  }, [code])

  const lu = lecture && lecture.code === code ? lecture : null
  const historique = lu?.historique

  const partager = async () => {
    if (!commune || !historique) return
    const texte = `${historique.total > 0 ? `${commune.nom} a été reconnue ${fois(historique.total)} en état de catastrophe naturelle depuis 1982. ` : ''}Et chez vous, on risque quoi ? https://vigipop.eu`
    try {
      if (navigator.share) await navigator.share({ title: 'VigiPop', text: texte })
      else {
        await navigator.clipboard.writeText(texte)
        setPartage('Message copié : collez-le où vous voulez.')
      }
    } catch {
      // Partage annulé
    }
  }

  return (
    <div className="ecran">
      <EnTeteRetour retour={utilisateur ? '/accueil' : '/'}>
        <h1 style={{ fontSize: 26 }}>Se préparer</h1>
      </EnTeteRetour>
      <main className="contenu">
        {mode === 'crise' && (
          <Link to="/accueil" className="bouton bouton--urgence">
            Crise en cours : voir les consignes
          </Link>
        )}

        <section className="bloc bloc--doux" aria-labelledby="titre-historique">
          <h2 id="titre-historique" className="titre">
            {commune ? `Ce qui est déjà arrivé à ${commune.nom}` : 'Et chez vous, on risque quoi ?'}
          </h2>

          {(!commune || edition) && (
            <>
              <span style={{ fontSize: 14, lineHeight: 1.45 }}>
                Choisissez votre commune. VigiPop vous montre les catastrophes naturelles que l’État y a reconnues.
              </span>
              <ChampAdresse
                key={commune?.code ?? 'vide'}
                commune
                variante="app"
                libelleChamp="Votre commune"
                obligatoire
                onChoix={(r) => {
                  if (!r?.code) return
                  modifier({ commune: { code: r.code, nom: nomDeCommune(r.libelle) } })
                  setEdition(false)
                }}
              />
            </>
          )}

          {commune && !edition && (
            <>
              <div role="status">
                {!lu && <p style={{ fontSize: 15 }}>Recherche en cours…</p>}
                {lu && !historique && <p style={{ fontSize: 15, lineHeight: 1.45 }}>L’historique n’a pas pu s’ouvrir. Réessayez avec une connexion Internet.</p>}
                {historique && historique.total > 0 && (
                  <p style={{ fontSize: 15, lineHeight: 1.45 }}>
                    <strong className="titre" style={{ display: 'block', fontSize: 40, color: 'var(--bleu)' }}>{fois(historique.total)}</strong>
                    reconnue en état de catastrophe naturelle depuis 1982.
                  </p>
                )}
                {historique && historique.total === 0 && (
                  <p style={{ fontSize: 15, lineHeight: 1.45 }}>
                    Aucune catastrophe naturelle reconnue depuis 1982. Cela ne veut pas dire qu’il n’y a aucun risque.
                  </p>
                )}
              </div>
              {historique && historique.types.length > 0 && (
                <ul className="liste-bloc">
                  {historique.types.map((t) => (
                    <li key={t.type} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <span>
                        {nomsEvenements[t.type]}
                        <span className="texte-doux" style={{ display: 'block' }}>{t.nombre > 1 ? `dernière en ${t.derniere}` : `en ${t.derniere}`}</span>
                      </span>
                      <strong style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fois(t.nombre)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {historique && (
                <span className="texte-doux" style={{ lineHeight: 1.45 }}>
                  {historique.types.length > 1 && 'Un même événement peut compter dans plusieurs lignes. '}
                  Arrêtés publiés jusqu’en {new Date(historique.jusqu).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}. Source :{' '}
                  <a href="https://www.data.gouv.fr/datasets/arretes-de-catastrophe-naturelle-par-commune" target="_blank" rel="noreferrer">
                    data.gouv.fr (GASPAR, TACCT)
                  </a>
                  . Pour les risques à votre adresse :{' '}
                  <a href="https://www.georisques.gouv.fr" target="_blank" rel="noreferrer">
                    georisques.gouv.fr
                  </a>
                  .
                </span>
              )}
              {historique && (
                <button type="button" className="bouton bouton--principal" style={{ marginTop: 8 }} onClick={() => void partager()}>
                  Partager : « Et chez vous ? »
                </button>
              )}
              {partage && <span role="status" style={{ fontSize: 14 }}>{partage}</span>}
              <button type="button" className="lien-bloc" onClick={() => setEdition(true)}>
                Changer de commune
              </button>
            </>
          )}
        </section>

        <Link to="/preparer/plan" className="bloc bloc--nuit">
          <h2 className="titre">Mon plan en 10 minutes</h2>
          <span style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--bleu-voile)' }}>
            Où se retrouver, qui prévenir, quoi emporter. Il reste sur ce téléphone et se lit sans réseau.
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 15, fontWeight: 600, minHeight: 32 }}>
            {plan.faites === 0 ? 'Commencer' : plan.faites === plan.total ? 'Plan terminé, le relire' : `Continuer : ${plan.faites} sur ${plan.total}`}
            <Icone nom="chevron" taille={18} epaisseur={2.2} />
          </span>
        </Link>

        {!utilisateur && (
          <section className="bloc bloc--blanc" aria-labelledby="titre-aider">
            <h2 id="titre-aider" className="titre">Et si vous pouviez aider ?</h2>
            <span style={{ fontSize: 14, lineHeight: 1.45 }}>
              Un véhicule, une chambre, deux bras : avec un compte, dites ce que vous pourriez offrir à vos voisins. C’est votre mairie qui organise,
              si elle utilise VigiPop.
            </span>
            <Link to="/inscription" className="bouton bouton--clair" style={{ marginTop: 8 }}>
              Créer mon compte
            </Link>
          </section>
        )}

        <Bandeau112 texte="En cas d’alerte, suivez FR-Alert et les consignes officielles." />
      </main>
    </div>
  )
}
