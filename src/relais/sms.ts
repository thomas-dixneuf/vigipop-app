import { besoins, situations } from '../data/fictif.ts'
import type { DemandeRelayee } from './paquets.ts'

// SMS de secours rédigé par l'app (src/screens/Confirmation.tsx), relu pour remplir la fiche tout seul.
// Un SMS écrit librement est gardé tel quel : la mairie lit le message et rappelle la personne.
export function demandeDepuisSms(texte: string, telephone: string): DemandeRelayee {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim())
  const apres = (debut: string) => {
    const l = lignes.find((x) => x.toLowerCase().startsWith(debut))
    return l ? l.slice(debut.length).trim() : ''
  }
  const maintenant = Date.now()
  const demandes = apres('besoins :').toLowerCase().split(',').map((b) => b.trim())
  return {
    id: crypto.randomUUID(),
    jeton: crypto.randomUUID(),
    maj: maintenant,
    cree: maintenant,
    reference: texte.match(/réf\.?\s*(VG-\d+)/i)?.[1].toUpperCase() ?? `SMS-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`,
    situation: situations.find((s) => s.label.toLowerCase() === apres('situation :').toLowerCase())?.id ?? 'sinistre',
    besoins: besoins.filter((b) => demandes.includes(b.label.toLowerCase())).map((b) => b.id),
    materiels: apres('matériel :').split(';').map((m) => m.trim().slice(0, 60)).filter(Boolean).slice(0, 40),
    personnes: Number(texte.match(/(\d{1,2})\s+personnes?/i)?.[1] ?? 1),
    vulnerable: /dont une vulnérable/i.test(texte),
    position: apres('lieu :') || 'Lieu non précisé : rappeler la personne',
    prenom: apres('prénom :'),
    nom: '',
    telephone: telephone.trim() || apres('tél. :'),
    sms: texte.trim().slice(0, 1600),
  }
}
