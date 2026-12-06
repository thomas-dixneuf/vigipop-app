import { useEffect, useState } from 'react'
import Icone from './Icone.tsx'
import { bilanCriseDemo } from '../data/fictif.ts'
import { COMMUNE_ID, serveur } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

type Bilan = { titre: string; demandes_aidees: number | null; aidants: number | null }

// Après la crise, un merci de la mairie à ceux qui se sont rendus disponibles, avec le bilan de
// l'entraide (migration 0023) : des nombres pour toute la commune, jamais de nom.
export default function MerciAidant() {
  const { merciAidant, oublierMerci, nomCommune, utilisateur, communeAffichee } = useAppState()
  const [bilan, setBilan] = useState<Bilan | null>(serveur ? null : bilanCriseDemo)

  useEffect(() => {
    if (!serveur || !merciAidant) return
    let annule = false
    void serveur.rpc('bilan_derniere_crise', { p_commune: COMMUNE_ID }).then(({ data, error }) => {
      const ligne = Array.isArray(data) ? (data[0] as Bilan | undefined) : undefined
      if (!annule && !error && ligne) setBilan(ligne)
    })
    return () => {
      annule = true
    }
  }, [merciAidant])

  if (!merciAidant) return null
  const commune = utilisateur?.commune || nomCommune || communeAffichee
  const chiffres = bilan && bilan.aidants !== null && bilan.demandes_aidees !== null

  return (
    <section role="status" aria-labelledby="titre-merci" className="bloc bloc--nuit apparait" style={{ gap: 10 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--bleu-clair)' }}>
        <Icone nom="entraide" taille={18} epaisseur={2.2} />
        La mairie de {commune} vous remercie
      </span>
      <h2 id="titre-merci" className="titre" style={{ fontSize: 26 }}>
        Merci d’avoir aidé
      </h2>
      {chiffres ? (
        <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--blanc)' }}>
          Pendant « {merciAidant.titre || bilan.titre} », <strong>{bilan.aidants} voisins</strong> ont apporté leur aide à{' '}
          <strong>{bilan.demandes_aidees} foyers</strong>. Vous en faisiez partie.
        </p>
      ) : (
        <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--blanc)' }}>
          Vous vous êtes rendu(e) disponible pendant {merciAidant.titre ? `« ${merciAidant.titre} »` : 'la crise'}. C’est grâce à des voisins
          comme vous que l’aide arrive vite.
        </p>
      )}
      <span style={{ fontSize: 13.5, lineHeight: 1.45, color: 'var(--bleu-clair)' }}>
        Vos offres restent enregistrées : la mairie pourra compter sur vous la prochaine fois.
      </span>
      <button type="button" className="bouton bouton--clair" onClick={oublierMerci}>
        Fermer
      </button>
    </section>
  )
}
