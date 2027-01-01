import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from './Icone.tsx'
import Anneaux from './Ondes.tsx'
import { voisinsPretsDemo } from '../data/fictif.ts'
import { COMMUNE_ID, serveur } from '../services/serveur.ts'
import { useAppState } from '../state/AppState.tsx'

// Nombre de voisins prêts à aider dans la commune (migration 0023) : un chiffre agrégé, jamais de nom.
// null : moins de 10 inscrits (ou pas encore chargé), on n'affiche pas de chiffre.
function useVoisinsPrets() {
  const [nombre, setNombre] = useState<number | null>(serveur ? null : voisinsPretsDemo)
  useEffect(() => {
    if (!serveur) return
    let annule = false
    void serveur.rpc('voisins_prets', { p_commune: COMMUNE_ID }).then(({ data, error }) => {
      if (!annule && !error && typeof data === 'number') setNombre(data)
    })
    return () => {
      annule = true
    }
  }, [])
  return nombre
}

// Le réseau d'entraide de la commune, organisé par la mairie : visible tous les jours, pas seulement en crise
export default function ReseauEntraide({ lien = false }: { lien?: boolean }) {
  const { utilisateur, nomCommune, communeAffichee, communeNonPartenaire, offresEnregistrees, ressources } = useAppState()
  const nombre = useVoisinsPrets()
  const commune = utilisateur?.commune || nomCommune || communeAffichee
  const volontaire = offresEnregistrees && ressources.length > 0

  const titre = communeNonPartenaire
    ? 'Soyez parmi les premiers volontaires'
    : nombre !== null
      ? `${nombre.toLocaleString('fr-FR')} voisins prêts à aider`
      : volontaire
        ? 'Vous faites partie des premiers volontaires'
        : 'Le réseau d’entraide se forme'
  const texte = communeNonPartenaire
    ? 'Dites dès maintenant ce que vous pourriez offrir. Votre offre reste sur ce téléphone et n’est envoyée à aucune mairie. Si la vôtre rejoint VigiPop, elle la recevra.'
    : nombre !== null
      ? `À ${commune}${volontaire ? ', dont vous' : ''}. En cas de crise, VigiPop montre à la mairie qui peut héberger, conduire ou prêter du matériel.`
      : `À ${commune}, la mairie organise l’entraide entre habitants. Chaque volontaire compte.`

  const contenu = (
    <>
      <Anneaux x="100%" y="100%" rayon={130} nombre={4} couleurs={['rgba(255, 255, 255, 0.4)', 'rgba(255, 255, 255, 0.15)']} />
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--bleu)' }}>
        <Icone nom="entraide" taille={18} epaisseur={2.2} />
        Entraide · organisée par votre mairie
      </span>
      <span className="titre" style={{ fontSize: 24 }}>{titre}</span>
      <span style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--bleu-fonce)' }}>{texte}</span>
      {lien && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 600, color: 'var(--bleu-nuit)', marginTop: 4 }}>
          {volontaire ? 'Voir mon engagement' : 'Je veux en faire partie'} <Icone nom="chevron" taille={16} epaisseur={2.4} />
        </span>
      )}
    </>
  )

  return lien ? (
    <Link to="/entraide" className="bloc bloc--doux apparait" data-visite="reseau">
      {contenu}
    </Link>
  ) : (
    <section className="bloc bloc--doux apparait" aria-label="Réseau d’entraide de la commune">
      {contenu}
    </section>
  )
}
