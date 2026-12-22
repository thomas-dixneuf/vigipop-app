import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

// Pont vers le plugin Android (android/.../RelaisProchePlugin.java), qui ne fait que transporter du texte.
// iPhone et navigateur : pas de relais (docs/RELAIS-BLUETOOTH.md).

export type EvenementVoisin = { type: 'trouve' | 'hors-portee' | 'connecte' | 'echec' | 'deconnecte'; id: string; nom: string }

export interface Transport {
  demarrer(o: { nom: string }): Promise<void>
  arreter(): Promise<void>
  envoyer(o: { donnees: string; vers?: string; sauf?: string }): Promise<{ envoyes: number }>
  // passerelle : version du téléphone de la mairie, capable de lire les SMS ; sms : lecture autorisée
  ouvrirMairie(): Promise<{ passerelle?: boolean; sms?: boolean }>
  fermerMairie(): Promise<void>
  envoyerMairie(o: { donnees: string }): Promise<void>
  addListener(e: 'voisin', f: (v: EvenementVoisin) => void): Promise<PluginListenerHandle>
  addListener(e: 'message', f: (m: { de: string; donnees: string }) => void): Promise<PluginListenerHandle>
  addListener(e: 'mairie', f: (m: { relie: boolean }) => void): Promise<PluginListenerHandle>
  addListener(e: 'partage', f: (m: { texte: string }) => void): Promise<PluginListenerHandle>
  addListener(e: 'sms', f: (m: { texte: string; de: string }) => void): Promise<PluginListenerHandle>
  addListener(e: 'mairieMessage', f: (m: { donnees: string }) => void): Promise<PluginListenerHandle>
}

export const relaisDisponible = Capacitor.getPlatform() === 'android'
export const transport = registerPlugin<Transport>('RelaisProche')
