import { useId, useState } from 'react'
import Icone from './Icone.tsx'
import { LONGUEUR_PRECISION, listesPrecisions, precisionsLibres, type TypePrecision } from '../data/precisions.ts'

type Props = {
  type: TypePrecision
  choisies: string[]
  onBasculer: (texte: string) => void
  // Texte tapé dans « Autre », à découper avec ajouterPrecisions()
  onAjouter: (saisie: string) => void
  question?: string
  aide: string
}

// « Quel matériel ? », « Quelles compétences ? » : des propositions à toucher, puis « Autre » pour en ajouter.
// Même liste pour celui qui prête et celui qui demande : c'est ce qui permet de les mettre en relation.
// Jamais obligatoire, ni pour se rendre disponible, ni pour demander de l'aide.
export default function ChoixPrecisions({ type, choisies, onBasculer, onAjouter, question, aide }: Props) {
  const [autre, setAutre] = useState('')
  const id = useId()
  const liste = listesPrecisions[type]
  const libres = precisionsLibres(type, choisies)

  const ajouter = () => {
    if (!autre.trim()) return
    onAjouter(autre)
    setAutre('')
  }

  const puce = (texte: string, retirer = false) => {
    const active = choisies.includes(texte)
    return (
      <button key={texte} type="button" className="puce" aria-pressed={active} onClick={() => onBasculer(texte)}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflowWrap: 'anywhere' }}>
          {active && <Icone nom="valide" taille={15} epaisseur={3} />}
          {texte}
          {retirer && <span className="sr-only"> (toucher pour retirer)</span>}
        </span>
      </button>
    )
  }

  return (
    <section aria-labelledby={`${id}-titre`} className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <h2 id={`${id}-titre`} style={{ fontSize: 18 }}>{question ?? liste.question}</h2>
        <span className="texte-doux" style={{ lineHeight: 1.4 }}>
          {aide}
        </span>
      </div>
      {liste.groupes.map((g, i) => (
        <div key={g.titre} role="group" aria-labelledby={`${id}-${i}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span id={`${id}-${i}`} style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu-nuit)' }}>{g.titre}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{g.choix.map((c) => puce(c))}</div>
        </div>
      ))}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label htmlFor={`${id}-autre`} style={{ fontSize: 14, fontWeight: 600, color: 'var(--bleu-nuit)' }}>Autre</label>
        {libres.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{libres.map((c) => puce(c, true))}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            id={`${id}-autre`}
            type="text"
            value={autre}
            maxLength={LONGUEUR_PRECISION}
            placeholder={liste.exemple}
            enterKeyHint="done"
            onChange={(e) => setAutre(e.target.value)}
            // Texte tapé sans toucher « Ajouter » : gardé quand même en quittant le champ
            onBlur={ajouter}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              ajouter()
            }}
            style={{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 12, border: '1.5px solid var(--bordure)', padding: '0 14px', fontSize: 16, background: 'var(--blanc)' }}
          />
          <button type="button" className="bouton bouton--clair" style={{ width: 'auto', minHeight: 48, padding: '0 16px', fontSize: 15 }} onClick={ajouter}>
            Ajouter
          </button>
        </div>
      </div>
    </section>
  )
}
