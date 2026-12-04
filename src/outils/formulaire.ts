import type { TypeCode } from '../services/codeConnexion.ts'
// Styles et validations partagés par l'inscription et la connexion

export const champ = {
  height: 52,
  border: '1px solid var(--bordure)',
  borderRadius: 10,
  padding: '0 14px',
  fontSize: 16,
  background: 'var(--blanc)',
} as const

export const libelle = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600, color: 'var(--bleu-nuit)' } as const

// Numéro mobile français : 06 / 07, ou +33 6 / +33 7
// Mobile français (06, 07 ou +33) ; dans un autre pays, un numéro de 6 à 15 chiffres, avec ou sans indicatif
export function numeroValide(numero: string, pays = 'FR') {
  const chiffres = numero.replace(/[\s.()-]/g, '')
  return pays === 'FR' ? /^(?:0|\+33)[67]\d{8}$/.test(chiffres) : /^\+?\d{6,15}$/.test(chiffres)
}

// Ce que l'écran du code reçoit de l'inscription ou de la connexion
export type EtatCode = {
  prenom: string
  nom?: string
  // Adresse qui reçoit le code de connexion
  email: string
  // Numéro pour être rappelé par la mairie (non vérifié)
  telephone: string
  commune: string
  // Code du pays (FR par défaut)
  pays?: string
  nouveauCompte: boolean
  // Changement d'adresse e-mail depuis le profil : le code confirme la nouvelle adresse
  modification?: boolean
  // Écran où revenir une fois le compte créé (par défaut selon le mode)
  suite?: string
  // Type de code envoyé par le serveur (connexion réelle par e-mail ou SMS)
  typeCode?: TypeCode
}
