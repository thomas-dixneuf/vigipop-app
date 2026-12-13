// Essai de relais entre téléphones proches, sans Internet (Android, Google Nearby Connections).
// Le plugin natif (android/.../RelaisProchePlugin.java) ne fait que transporter du texte vers les voisins connectés.
// Ici : les paquets, le relais de proche en proche (chaque paquet n'est relayé qu'une fois, avec un nombre de sauts
// limité), la livraison différée (un téléphone qui arrive reçoit tout ce que l'autre transporte) et les mesures.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

interface PluginRelais {
  demarrer(o: { nom: string }): Promise<void>
  arreter(): Promise<void>
  envoyer(o: { donnees: string; vers?: string; sauf?: string }): Promise<{ envoyes: number }>
  batterie(): Promise<{ niveau: number; enCharge: boolean; appareil: string }>
  addListener(e: 'voisin', f: (v: EvenementVoisin) => void): Promise<PluginListenerHandle>
  addListener(e: 'message', f: (m: { de: string; nom: string; donnees: string }) => void): Promise<PluginListenerHandle>
  addListener(e: 'journal', f: (j: { texte: string }) => void): Promise<PluginListenerHandle>
}

type EvenementVoisin = { type: 'trouve' | 'hors-portee' | 'connecte' | 'echec' | 'deconnecte'; id: string; nom: string; detail?: string }

const plugin = registerPlugin<PluginRelais>('RelaisProche')

export const relaisDisponible = Capacitor.getPlatform() === 'android'
// L'écran d'essai n'existe que dans la version de test construite avec VITE_ESSAI_RELAIS=1
export const essaiRelaisVisible = import.meta.env.VITE_ESSAI_RELAIS === '1'

// Nombre de sauts maximum d'un paquet (un saut = un téléphone qui le passe à un autre)
const SAUTS_MAX = 5
const PING_MS = 3000

export type Paquet = { t: 'demande'; id: string; origine: string; cree: number; sauts: number; texte: string }
type Ping = { t: 'ping' | 'pong'; n: number; envoye: number }

export type Voisin = {
  id: string
  nom: string
  trouveA: number
  connecteA?: number
  etat: 'trouvé' | 'connecté' | 'hors de portée' | 'déconnecté' | 'échec'
  pingsEnvoyes: number
  pingsRecus: number
  dernierAllerRetour?: number
  dernierPongA?: number
  sommeAllerRetour: number
}

export type PaquetRecu = Paquet & { recuA: number; via: string; moi: boolean }

export type EtatRelais = {
  actif: boolean
  nom: string
  appareil: string
  debutA?: number
  batterieDebut?: number
  batterie?: number
  enCharge?: boolean
  voisins: Voisin[]
  paquets: PaquetRecu[]
  journal: string[]
}

const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR')

function nomAppareil() {
  const cle = 'vigipop-essai-relais-nom'
  let nom = localStorage.getItem(cle)
  if (!nom) {
    nom = 'Tel-' + Math.random().toString(36).slice(2, 6).toUpperCase()
    localStorage.setItem(cle, nom)
  }
  return nom
}

export class Relais {
  etat: EtatRelais = { actif: false, nom: nomAppareil(), appareil: '', voisins: [], paquets: [], journal: [] }
  private vus = new Set<string>()
  private ecoutes: PluginListenerHandle[] = []
  private minuteur?: number
  private n = 0
  private surChangement: (e: EtatRelais) => void

  constructor(surChangement: (e: EtatRelais) => void) {
    this.surChangement = surChangement
  }

  private publier() {
    this.etat = { ...this.etat, voisins: [...this.etat.voisins], paquets: [...this.etat.paquets], journal: [...this.etat.journal] }
    this.surChangement(this.etat)
  }

  private noter(texte: string) {
    this.etat.journal = [`${heure(Date.now())}  ${texte}`, ...this.etat.journal].slice(0, 200)
    this.publier()
  }

  private voisin(id: string) {
    return this.etat.voisins.find((v) => v.id === id)
  }

  async demarrer() {
    const b = await plugin.batterie()
    this.etat.appareil = b.appareil
    this.etat.batterieDebut = b.niveau
    this.etat.batterie = b.niveau
    this.etat.enCharge = b.enCharge
    this.ecoutes.push(await plugin.addListener('voisin', (e) => this.surVoisin(e)))
    this.ecoutes.push(await plugin.addListener('message', (m) => this.surMessage(m.de, m.nom, m.donnees)))
    this.ecoutes.push(await plugin.addListener('journal', (j) => this.noter(j.texte)))
    try {
      await plugin.demarrer({ nom: this.etat.nom })
    } catch (e) {
      await this.arreter()
      throw e
    }
    this.etat.actif = true
    this.etat.debutA = Date.now()
    this.noter(`Essai démarré sur ${b.appareil}, batterie ${b.niveau} %`)
    this.minuteur = window.setInterval(() => void this.tic(), PING_MS)
  }

  async arreter() {
    window.clearInterval(this.minuteur)
    await Promise.all(this.ecoutes.map((e) => e.remove()))
    this.ecoutes = []
    await plugin.arreter().catch(() => undefined)
    if (this.etat.actif) this.noter('Essai arrêté')
    this.etat.actif = false
    this.publier()
  }

  // Toutes les 3 s : un ping à chaque voisin connecté (aller-retour mesuré sur ce téléphone seul) et la batterie
  private async tic() {
    for (const v of this.etat.voisins.filter((x) => x.etat === 'connecté')) {
      v.pingsEnvoyes++
      const ping: Ping = { t: 'ping', n: ++this.n, envoye: Date.now() }
      void plugin.envoyer({ donnees: JSON.stringify(ping), vers: v.id })
    }
    const b = await plugin.batterie().catch(() => undefined)
    if (b) {
      this.etat.batterie = b.niveau
      this.etat.enCharge = b.enCharge
    }
    this.publier()
  }

  private surVoisin(e: EvenementVoisin) {
    let v = this.voisin(e.id)
    if (!v) {
      v = { id: e.id, nom: e.nom, trouveA: Date.now(), etat: 'trouvé', pingsEnvoyes: 0, pingsRecus: 0, sommeAllerRetour: 0 }
      this.etat.voisins.push(v)
    }
    if (e.nom) v.nom = e.nom
    switch (e.type) {
      case 'trouve':
        if (v.etat !== 'connecté') {
          v.etat = 'trouvé'
          v.trouveA = Date.now()
        }
        this.noter(`${v.nom} repéré`)
        break
      case 'connecte':
        v.etat = 'connecté'
        v.connecteA = Date.now()
        this.noter(`${v.nom} connecté en ${((v.connecteA - v.trouveA) / 1000).toFixed(1)} s`)
        // Livraison différée : tout ce que je transporte part vers le nouveau voisin
        for (const p of this.etat.paquets) this.transmettre(p, { vers: v.id })
        break
      case 'hors-portee':
        if (v.etat !== 'connecté') v.etat = 'hors de portée'
        this.noter(`${v.nom} n'est plus visible`)
        break
      case 'deconnecte':
        v.etat = 'déconnecté'
        this.noter(`${v.nom} déconnecté`)
        break
      case 'echec':
        v.etat = 'échec'
        this.noter(`Connexion à ${v.nom} échouée (${e.detail ?? 'sans détail'})`)
        break
    }
  }

  private transmettre(p: Paquet, cible: { vers?: string; sauf?: string }) {
    if (p.sauts >= SAUTS_MAX) return
    const paquet: Paquet = { t: 'demande', id: p.id, origine: p.origine, cree: p.cree, sauts: p.sauts + 1, texte: p.texte }
    void plugin.envoyer({ donnees: JSON.stringify(paquet), ...cible })
  }

  private surMessage(de: string, nom: string, donnees: string) {
    let m: Paquet | Ping
    try {
      m = JSON.parse(donnees)
    } catch {
      return
    }
    if (m.t === 'ping') {
      void plugin.envoyer({ donnees: JSON.stringify({ ...m, t: 'pong' }), vers: de })
      return
    }
    if (m.t === 'pong') {
      const v = this.voisin(de)
      if (v) {
        v.pingsRecus++
        v.dernierAllerRetour = Date.now() - m.envoye
        v.sommeAllerRetour += v.dernierAllerRetour
        v.dernierPongA = Date.now()
        this.publier()
      }
      return
    }
    if (m.t !== 'demande' || this.vus.has(m.id)) return
    this.vus.add(m.id)
    const recu: PaquetRecu = { ...m, recuA: Date.now(), via: nom || de, moi: false }
    this.etat.paquets = [recu, ...this.etat.paquets]
    this.noter(`Demande de ${m.origine} reçue via ${recu.via} (${m.sauts} saut${m.sauts > 1 ? 's' : ''})`)
    // Relais : vers tous les voisins sauf celui qui vient de l'envoyer
    this.transmettre(m, { sauf: de })
  }

  envoyerDemande(texte: string) {
    const p: Paquet = { t: 'demande', id: crypto.randomUUID(), origine: this.etat.nom, cree: Date.now(), sauts: 0, texte }
    this.vus.add(p.id)
    this.etat.paquets = [{ ...p, recuA: p.cree, via: 'moi', moi: true }, ...this.etat.paquets]
    const connectes = this.etat.voisins.filter((v) => v.etat === 'connecté').length
    this.noter(connectes ? `Demande envoyée à ${connectes} voisin(s)` : 'Demande gardée : elle partira au premier voisin connecté')
    this.transmettre(p, {})
  }

  // Résumé à copier et à renvoyer à Claude
  resume() {
    const e = this.etat
    const duree = e.debutA ? (Date.now() - e.debutA) / 60000 : 0
    const conso = e.batterieDebut !== undefined && e.batterie !== undefined ? e.batterieDebut - e.batterie : 0
    const lignes = [
      `Essai relais vigiPop · ${e.nom} · ${e.appareil}`,
      `Durée ${duree.toFixed(1)} min · batterie ${e.batterieDebut} % → ${e.batterie} %${e.enCharge ? ' (en charge)' : ''}` +
        (duree >= 10 ? ` · ~${((conso / duree) * 60).toFixed(1)} %/h` : ''),
      '',
      'Voisins :',
      ...e.voisins.map((v) => {
        const moyenne = v.pingsRecus ? Math.round(v.sommeAllerRetour / v.pingsRecus) : undefined
        return `- ${v.nom} : ${v.etat}` +
          (v.connecteA ? `, connecté en ${((v.connecteA - v.trouveA) / 1000).toFixed(1)} s` : '') +
          `, pings ${v.pingsRecus}/${v.pingsEnvoyes}` +
          (moyenne !== undefined ? `, aller-retour moyen ${moyenne} ms` : '')
      }),
      '',
      'Demandes :',
      ...e.paquets.map((p) =>
        p.moi
          ? `- envoyée par moi à ${heure(p.cree)}`
          : `- de ${p.origine}, créée ${heure(p.cree)}, reçue ${heure(p.recuA)} via ${p.via}, ${p.sauts} saut(s), délai ~${((p.recuA - p.cree) / 1000).toFixed(1)} s`,
      ),
      '',
      'Journal :',
      ...e.journal.slice(0, 60).reverse(),
    ]
    return lignes.join('\n')
  }
}
