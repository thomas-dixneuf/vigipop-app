import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  centreCommune,
  commune as communeDemo,
  communesDemo,
  missionsDemo,
  rayonCommuneDemo,
  ressourcesParDefaut,
  type BesoinId,
  type RessourceId,
  type SituationId,
} from '../data/fictif'
import { MAX_PRECISIONS, ajouterPrecisions, precisionsVides, type Precisions, type TypePrecision } from '../data/precisions.ts'
import { distanceMetres } from '../outils/carte'
import { effacerPreparation } from '../outils/preparation'
import { nomDeCommune, rattacheA } from '../outils/commune'
import { confierMaDemande, ecouterAnnonces, maDemandeRecue, noterCommune, reglerBesoin, reprendreMaDemande } from '../relais/relais.ts'
import { relaisDisponible } from '../relais/transport.ts'
import { prechargerCarte } from '../outils/carteHorsLigne'
import {
  assurerSession,
  messageDeCommune,
  type MessagePreparation,
  COMMUNE_ID,
  communeAProximite,
  type CommuneProche,
  heure,
  serveur,
  type CriseServeur,
  type LieuServeur,
  type MissionServeur,
  type ZoneRisqueServeur,
  type ZoneServeur,
  type StatutDemande,
} from '../services/serveur'

export type Mode = 'veille' | 'crise'

export type Demande = {
  id: string
  reference: string
  situation: SituationId
  besoins: BesoinId[]
  // Matériel cherché (migration 0032), absent des demandes enregistrées avant
  materiels?: string[]
  personnes: number
  personneVulnerable: boolean
  position: string
  // Pour que la mairie puisse rappeler ; facultatif, jamais bloquant
  prenom: string
  // Nom de famille, facultatif lui aussi (absent des demandes enregistrées avant)
  nom?: string
  telephone: string
  envoyeeA: string
  // Faux tant que la demande n'a pas pu partir (pas de réseau)
  envoyee: boolean
  statut: StatutDemande
  // Ce que la mairie a prévu (« aide organisée »)
  reponseMairie?: string
  // Commune qui traite la demande : celle où l'on se trouvait en l'envoyant (absente : sa commune)
  communeId?: string
  // Relais entre téléphones (absents des demandes enregistrées avant) : preuve que la demande est à ce téléphone,
  // heure de la première et de la dernière version
  jeton?: string
  cree?: number
  maj?: number
  // La mairie l'a reçue par un voisin, et l'a confirmé
  recueParRelais?: boolean
}

export type Utilisateur = {
  prenom: string
  // Nom de famille : demandé à l'inscription (modifiable dans « Mes informations »)
  nom?: string
  // Adresse de connexion (code reçu par e-mail) ; absente sur les comptes créés avant
  email?: string
  // Numéro pour être rappelé par la mairie
  telephone: string
  commune: string
  // Code du pays choisi à l'inscription (absent = France)
  pays?: string
  // « Mon foyer » : pré-remplit la demande d'aide ; reste sur le téléphone
  foyer?: Foyer
}

export type Foyer = { adresse: string; personnes: number; vulnerable: boolean }

// Ce qu'une personne sans compte a déjà saisi : repris pour pré-remplir l'inscription
export type Contact = { prenom: string; nom?: string; telephone: string }

// Logement proposé par un volontaire hébergeur : visible par la mairie seulement
export type Accueil = { places: number; adresse: string; lat: number | null; lng: number | null }

// Notification de l'app : la clé évite d'annoncer deux fois le même événement
export type NotificationApp = { cle: string; titre: string; texte: string; lien: string; heure: string; lue: boolean; urgente?: boolean }

export type Alerte = { titre: string; consigne: string; heure: string; id?: string }

// Réponse du volontaire à la mission proposée par le coordinateur
export type ReponseMission = 'en-attente' | 'acceptee'
type ReponseAEnvoyer = { mission: string; reponse: 'acceptee' | 'refusee' }

type Etat = {
  mode: Mode
  // Alerte de la mairie ; gardée en mémoire pour rester lisible sans réseau
  alerte: Alerte | null
  lieux: LieuServeur[] | null
  // Zones à éviter tracées par la mairie (null : pas encore chargées, mode démo)
  zones: ZoneServeur[] | null
  // Zones exposées aux risques connus (TIM), permanentes (null : pas encore chargées, mode démo)
  zonesRisque: ZoneRisqueServeur[] | null
  // Missions ouvertes par la mairie (toutes catégories)
  missions: MissionServeur[]
  enSecurite: boolean
  demande: Demande | null
  utilisateur: Utilisateur | null
  contact: Contact | null
  ressources: RessourceId[]
  // Quel matériel et quelles compétences, choisis dans la liste ou ajoutés avec « Autre » (migration 0031)
  precisions: Precisions
  accueil: Accueil
  disponible: boolean
  missionAcceptee: string | null
  // Missions déclinées : la suivante de ses catégories est proposée à la place
  missionsRefusees: string[]
  // Faux tant que la mairie n'a pas reçu la disponibilité (pas de réseau)
  disponibiliteEnvoyee: boolean
  // Réponses aux missions en attente de réseau
  reponsesAEnvoyer: ReponseAEnvoyer[]
  // Centre de notifications, les plus récentes d'abord
  notifications: NotificationApp[]
  // Notifications effacées par l'habitant : jamais réannoncées
  notificationsEffacees: string[]
  // Visite guidée de l'accueil, proposée une fois après l'inscription
  visiteAFaire: boolean
  // Compte connu sur ce téléphone, gardé après déconnexion pour simuler le serveur
  dernierUtilisateur: Utilisateur | null
  // Nom officiel de la commune, tel que la mairie l'a enregistré (gardé pour le hors-ligne)
  nomCommune: string | null
  // Risques de la commune saisis par la mairie (null : pas encore chargés)
  risques: string[] | null
  // Visite guidée déjà vue sur ce téléphone : jamais reproposée d'office
  visiteFaite: boolean
  // « Ce que je peux offrir » enregistré au moins une fois
  offresEnregistrees: boolean
  // Crise terminée alors qu'une demande était en cours : on demande si l'aide est toujours nécessaire
  apresCrise: boolean
  // Crise terminée alors que l'habitant s'était rendu disponible : merci et bilan sur l'accueil
  merciAidant: { titre: string } | null
  // ─── Géolocalisation (accord de l'habitant, désactivable à tout moment) ───
  // Afficher les services VigiPop de la ville où l'on se trouve. La position reste sur le
  // téléphone : seule la commune trouvée est gardée, jamais les coordonnées.
  geoloc: boolean
  // Accord SÉPARÉ et facultatif : statistiques de passage anonymes et agrégées.
  // Prototype : rien n'est collecté ni envoyé, l'option ne fait que mémoriser le choix.
  statsPassage: boolean
  // Ville VigiPop visitée dont l'app affiche les services (null : sa propre commune)
  communeVisitee: CommuneProche | null
  // Dernière position connue hors de toute commune VigiPop
  horsCouverture: boolean
  // Ville visitée que l'habitant a choisi de ne pas afficher (« Revenir à ma commune »)
  communeIgnoree: string | null
  // Localisation déjà proposée au lancement (acceptée ou « Plus tard ») : jamais reproposée d'office
  geolocProposee: boolean
  // ─── Comptes inactifs (RGPD, migration 0016) ───
  // Identifiant technique du compte (jamais affiché) : permet de savoir s'il a été effacé
  idCompte: string | null
  // Jour où l'ouverture de l'app a été signalée au serveur (une fois par jour au plus)
  ouvertureSignalee: string | null
  // Compte effacé après 3 ans sans ouverture : message au lancement et recréation pré-remplie
  compteEfface: boolean
  // Message de la mairie avant une crise annoncée (migration 0029)
  messagePreparation: MessagePreparation | null
  // Téléphone de la mairie pour le SMS de secours, gardé pour le jour où Internet manque
  numeroSms: string
  // Dernière lecture réussie du serveur : une annonce relayée plus ancienne est ignorée
  serveurLu: { commune: string; a: number } | null
}

type AppStateValue = Etat & {
  // Mission proposée à ce volontaire : la plus récente de ses catégories, hors refus
  missionServeur: MissionServeur | null
  mission: ReponseMission
  // Nom affiché en haut de l'app : la ville visitée, sinon la commune du compte, sinon celle de la mairie
  communeAffichee: string
  // La commune du compte n'utilise pas encore VigiPop : ni lieux, ni alerte, ni mission d'une autre ville
  communeNonPartenaire: string | null
  basculerMode: () => void
  declarerEnSecurite: () => void
  // Clic par erreur : on revient à « Êtes-vous en sécurité ? »
  annulerEnSecurite: () => void
  enregistrerDemande: (demande: Omit<Demande, 'id' | 'statut' | 'envoyee' | 'jeton' | 'cree' | 'maj' | 'recueParRelais'> & { id?: string }) => void
  connecter: (utilisateur: Utilisateur, nouveauCompte: boolean) => void
  lancerVisite: () => void
  terminerVisite: () => void
  // Déconnexion : efface du téléphone tout ce qui est personnel (RGPD)
  deconnecter: () => void
  // Droit à l'effacement : supprime le compte et ses données sur le serveur puis sur le téléphone.
  // Renvoie un message d'erreur, ou null si c'est fait.
  supprimerCompte: () => Promise<string | null>
  // Message « votre compte a été effacé » lu par l'habitant
  oublierCompteEfface: () => void
  // Démo locale : montre ce que voit un habitant dont le compte a été effacé pour inactivité
  simulerCompteEfface: () => void
  // Mise à jour des informations personnelles depuis le profil
  modifierUtilisateur: (modifs: Partial<Utilisateur>) => void
  basculerRessource: (id: RessourceId) => void
  basculerPrecision: (type: TypePrecision, texte: string) => void
  ajouterPrecision: (type: TypePrecision, saisie: string) => void
  definirAccueil: (accueil: Partial<Accueil>) => void
  seRendreDisponible: () => void
  seRendreIndisponible: () => void
  enregistrerOffres: () => void
  // Fin de crise : « tout va bien » (false) ou « j'ai encore besoin d'aide » (true)
  repondreApresCrise: (besoinAide: boolean) => void
  // Message de remerciement après la crise lu par l'aidant
  oublierMerci: () => void
  repondreMission: (reponse: 'acceptee' | 'refusee') => void
  reinitialiser: () => void
  // Commune dont l'app affiche les services, et son centre (carte, carte hors ligne)
  communeActiveId: string
  centreActif: [number, number]
  // Active ou coupe la géolocalisation ; à l'activation, le téléphone demande l'autorisation
  activerGeoloc: (actif: boolean) => void
  // Choix séparé, facultatif, pour les statistiques de passage anonymes (rien n'est collecté ici)
  choisirStatsPassage: (actif: boolean) => void
  // Nouvelle recherche de la commune où l'on se trouve ; position imposée : simulation en mode démo
  localiser: (position?: [number, number]) => void
  // Recherche en cours, ou message si la position n'a pas pu être obtenue
  localisation: 'en-cours' | 'refusee' | 'indisponible' | null
  revenirMaCommune: () => void
  // Réponse à la proposition du lancement : vrai = autoriser (le téléphone demande alors l'accord)
  repondreGeoloc: (autoriser: boolean) => void
  // Ajoute une notification si son événement n'a pas déjà été annoncé ; vrai si elle est nouvelle
  ajouterNotification: (n: Omit<NotificationApp, 'heure' | 'lue'>) => boolean
  marquerNotificationsLues: () => void
  // cle absente : tout effacer
  effacerNotifications: (cle?: string) => void
}

const CLE_STOCKAGE = 'vigipop-demo'
const etatInitial: Etat = {
  mode: 'veille',
  alerte: null,
  lieux: null,
  zones: null,
  zonesRisque: null,
  missions: [],
  enSecurite: false,
  demande: null,
  utilisateur: null,
  contact: null,
  ressources: ressourcesParDefaut,
  precisions: precisionsVides,
  accueil: { places: 2, adresse: '', lat: null, lng: null },
  disponible: false,
  missionAcceptee: null,
  missionsRefusees: [],
  disponibiliteEnvoyee: true,
  reponsesAEnvoyer: [],
  notifications: [],
  notificationsEffacees: [],
  visiteAFaire: false,
  dernierUtilisateur: null,
  nomCommune: null,
  risques: null,
  visiteFaite: false,
  offresEnregistrees: false,
  apresCrise: false,
  merciAidant: null,
  geoloc: false,
  statsPassage: false,
  communeVisitee: null,
  horsCouverture: false,
  communeIgnoree: null,
  geolocProposee: false,
  idCompte: null,
  ouvertureSignalee: null,
  compteEfface: false,
  messagePreparation: null,
  numeroSms: '',
  serveurLu: null,
}

// Ce qui reste sur le téléphone après une déconnexion : uniquement les informations publiques
// de la commune (crise en cours, lieux, zones, risques). Tout ce qui est personnel est effacé.
function etatPublic(e: Etat): Etat {
  return {
    ...etatInitial,
    mode: e.mode,
    alerte: e.alerte,
    lieux: e.lieux,
    zones: e.zones,
    zonesRisque: e.zonesRisque,
    missions: e.missions,
    nomCommune: e.nomCommune,
    risques: e.risques,
    // Réglages du téléphone et commune affichée (pas de donnée personnelle)
    geoloc: e.geoloc,
    statsPassage: e.statsPassage,
    communeVisitee: e.communeVisitee,
    horsCouverture: e.horsCouverture,
    communeIgnoree: e.communeIgnoree,
    geolocProposee: e.geolocProposee,
    // Le message « compte effacé » doit survivre à l'effacement des données personnelles
    compteEfface: e.compteEfface,
    messagePreparation: e.messagePreparation,
    numeroSms: e.numeroSms,
    serveurLu: e.serveurLu,
  }
}

// Commune dont l'app affiche les services
function idActif(e: Etat) {
  return e.communeVisitee?.id ?? COMMUNE_ID
}

// Une demande d'aide en cours reste suivie par sa commune : on ne change pas de ville sous ses pieds
function demandeEnCours(e: Etat) {
  return !!e.demande && e.demande.statut !== 'close'
}

// Changement de ville : on oublie ce qui appartenait à l'autre commune (lieux, zones, alerte),
// sans jamais effacer la demande d'aide. En mode démo, la ville fictive arrive avec ses lieux.
function changerDeCommune(e: Etat, visitee: CommuneProche | null): Etat {
  if ((visitee?.id ?? null) === (e.communeVisitee?.id ?? null)) return e
  const demo = !serveur && visitee ? communesDemo.find((c) => c.id === visitee.id) : undefined
  return {
    ...e,
    communeVisitee: visitee,
    mode: 'veille',
    alerte: null,
    enSecurite: false,
    lieux: demo ? demo.lieux : null,
    zones: demo ? [] : null,
    zonesRisque: demo ? [] : null,
    missions: [],
    nomCommune: demo ? demo.nom : null,
    risques: demo ? demo.risques : null,
  }
}

// Mode démo : communes fictives, cherchées sur le téléphone
function communeDemoA(lat: number, lng: number): CommuneProche | null {
  const toutes = [{ id: COMMUNE_ID, nom: communeDemo, centre: centreCommune, rayonKm: rayonCommuneDemo }, ...communesDemo]
  const proche = toutes
    .map((c) => ({ c, d: distanceMetres({ lat, lng }, { lat: c.centre[0], lng: c.centre[1] }) }))
    .filter(({ c, d }) => d <= c.rayonKm * 1000)
    .sort((a, b) => a.d - b.d)[0]
  return proche ? { id: proche.c.id, nom: proche.c.nom, centre: proche.c.centre } : null
}

// Mode démo local : alerte fictive affichée quand on simule la crise
const alerteDemo: Alerte = {
  id: 'demo',
  titre: 'Crue de [RIVIÈRE] — vigilance rouge',
  consigne: "montez à l'étage, ne prenez pas votre voiture.",
  heure: '14:05',
}

// ouverture : premier chargement de l'app (et non simple synchronisation avec un autre onglet)
function lireEtat(ouverture = true): Etat {
  try {
    const brut = localStorage.getItem(CLE_STOCKAGE)
    if (!brut) return etatInitial
    const etat = { ...etatInitial, ...JSON.parse(brut) } as Etat
    // Demandes enregistrées par une version précédente du prototype
    if (etat.demande && !etat.demande.id) etat.demande = { ...etat.demande, id: crypto.randomUUID(), statut: 'transmise' }
    if (etat.demande) etat.demande = { ...etat.demande, prenom: etat.demande.prenom ?? '', telephone: etat.demande.telephone ?? '' }
    // Volontaire disponible : on renvoie sa fiche à chaque ouverture, pour que la mairie ait
    // toujours ses offres à jour (places d'hébergement ajoutées par une version plus récente)
    // Même chose pour les offres déclarées hors crise : la mairie sait sur qui compter avant la crise
    if (ouverture && (etat.disponible || (etat.offresEnregistrees && etat.ressources.length > 0))) etat.disponibiliteEnvoyee = false
    return etat
  } catch {
    return etatInitial
  }
}

// Fin de crise : on efface tout ce qui était propre à cet événement
function finDeCrise(e: Etat): Etat {
  return {
    ...e,
    mode: 'veille',
    alerte: null,
    enSecurite: false,
    demande: null,
    // Une demande encore ouverte : l'accueil demandera si l'aide reste nécessaire
    apresCrise: !!e.demande && e.demande.statut !== 'close',
    // Ceux qui se sont rendus disponibles reçoivent un merci et le bilan de l'entraide
    merciAidant: e.disponible || e.missionAcceptee ? { titre: e.alerte?.titre ?? '' } : e.merciAidant,
    disponible: false,
    missionAcceptee: null,
    missionsRefusees: [],
    disponibiliteEnvoyee: true,
  }
}

const AppStateContext = createContext<AppStateValue | null>(null)

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>(() => lireEtat())
  const [enLigne, setEnLigne] = useState(navigator.onLine)
  // Compteur de nouvelles tentatives : relance les envois en attente même si le téléphone
  // n'annonce jamais « réseau revenu » (réseau faible, Wi-Fi sans Internet)
  const [essai, setEssai] = useState(0)
  // Clés déjà annoncées, lues de façon synchrone pour ne jamais notifier deux fois
  const dejaAnnoncees = useRef(new Set([...etat.notifications.map((n) => n.cle), ...etat.notificationsEffacees]))

  // Dernier état, lu par les événements du relais
  const etatCourant = useRef(etat)
  useEffect(() => {
    etatCourant.current = etat
    try {
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat))
    } catch {
      // Stockage indisponible (navigation privée) : l'app reste utilisable
    }
  }, [etat])

  // Autre onglet ou app installée sur le même téléphone (ex. espace mairie ouvert à côté) :
  // on reprend son état, sinon il écraserait le nôtre et déconnecterait l'habitant
  useEffect(() => {
    const synchroniser = (ev: StorageEvent) => {
      if (ev.key === CLE_STOCKAGE && ev.newValue) setEtat(lireEtat(false))
    }
    window.addEventListener('storage', synchroniser)
    return () => window.removeEventListener('storage', synchroniser)
  }, [])

  useEffect(() => {
    const maj = () => setEnLigne(navigator.onLine)
    window.addEventListener('online', maj)
    window.addEventListener('offline', maj)
    return () => {
      window.removeEventListener('online', maj)
      window.removeEventListener('offline', maj)
    }
  }, [])

  // Carte de la commune gardée sur le téléphone dès qu'il y a du réseau (veille comme crise)
  const centreActif = etat.communeVisitee?.centre ?? centreCommune
  const [latActive, lngActive] = centreActif
  useEffect(() => {
    if (enLigne) void prechargerCarte([latActive, lngActive])
  }, [enLigne, latActive, lngActive])

  // ─── Géolocalisation : services de la ville où l'on se trouve ───
  const [localisation, setLocalisation] = useState<AppStateValue['localisation']>(null)
  const derniereRecherche = useRef(0)
  // Réponse trouvée (null : zone sans VigiPop) ; la position elle-même n'est jamais gardée
  const appliquerCommune = useCallback((trouvee: CommuneProche | null) => {
    setEtat((e) => {
      if (!e.geoloc || demandeEnCours(e)) return e
      if (!trouvee) return { ...changerDeCommune(e, null), horsCouverture: true, communeIgnoree: null }
      if (trouvee.id === COMMUNE_ID) return { ...changerDeCommune(e, null), horsCouverture: false, communeIgnoree: null }
      if (trouvee.id === e.communeIgnoree) return e.horsCouverture ? { ...e, horsCouverture: false } : e
      return { ...changerDeCommune(e, trouvee), horsCouverture: false, communeIgnoree: null }
    })
  }, [])
  const chercherCommune = useCallback(
    async (lat: number, lng: number) => {
      const trouvee = serveur ? await communeAProximite(serveur, lat, lng).catch(() => undefined) : communeDemoA(lat, lng)
      // Pas de réponse du serveur : on garde la commune affichée
      if (trouvee !== undefined) appliquerCommune(trouvee)
    },
    [appliquerCommune],
  )
  const localiser = useCallback(
    (position?: [number, number]) => {
      derniereRecherche.current = Date.now()
      if (position) {
        setLocalisation(null)
        void chercherCommune(position[0], position[1])
        return
      }
      // GPS absent ou refusé : l'app reste sur la commune de l'habitant, rien n'est bloqué
      if (!('geolocation' in navigator)) return setLocalisation('indisponible')
      setLocalisation('en-cours')
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setLocalisation(null)
          void chercherCommune(p.coords.latitude, p.coords.longitude)
        },
        (err) => setLocalisation(err.code === err.PERMISSION_DENIED ? 'refusee' : 'indisponible'),
        // Précision de la ville suffisante : pas besoin du GPS fin, moins de batterie
        { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
      )
    },
    [chercherCommune],
  )
  // À l'ouverture, puis à chaque retour sur l'app (au plus toutes les 10 minutes)
  const { geoloc } = etat
  useEffect(() => {
    if (!geoloc) return
    const peutEtre = () => {
      if (document.visibilityState === 'hidden' || Date.now() - derniereRecherche.current < 10 * 60_000) return
      localiser()
    }
    const minuteur = window.setTimeout(peutEtre, 0)
    document.addEventListener('visibilitychange', peutEtre)
    return () => {
      window.clearTimeout(minuteur)
      document.removeEventListener('visibilitychange', peutEtre)
    }
  }, [geoloc, localiser])

  // ─── Ce que décide la mairie : crise, lieux ouverts, mission ───
  const communeActiveId = idActif(etat)
  const chargerCommune = useCallback(async () => {
    if (!serveur) return
    const id = communeActiveId
    // Réponse arrivée après un changement de ville : ignorée
    const pourElle = (e: Etat) => idActif(e) === id
    // Nom de la commune : à part, pour qu'un échec ne bloque jamais le reste
    void serveur
      .from('communes')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => {
        const commune = data as ({ nom: string; risques?: string[] } & Parameters<typeof noterCommune>[1] & NonNullable<Parameters<typeof messageDeCommune>[0]> & { numero_sms?: string }) | null
        if (!commune) return
        // Clés de la commune et dernière annonce signée, pour le relais entre téléphones
        if (relaisDisponible) noterCommune(id, commune)
        const nom = commune.nom?.trim() || null
        const risques = commune.risques ?? []
        const messagePreparation = messageDeCommune(commune) ?? null
        const numeroSms = commune.numero_sms ?? ''
        setEtat((e) =>
          !pourElle(e) ||
          (e.nomCommune === nom && JSON.stringify(e.risques) === JSON.stringify(risques) && e.messagePreparation?.a === messagePreparation?.a && e.numeroSms === numeroSms)
            ? e
            : { ...e, nomCommune: nom, risques, messagePreparation, numeroSms },
        )
      })
    // Zones de risque du TIM : à part aussi (absentes tant que la migration 0012 n'est pas lancée)
    void serveur
      .from('zones_risque')
      .select('id, risque, nom, consigne, source, points')
      .eq('commune_id', id)
      .order('created_at')
      .then(({ data, error }) => !error && setEtat((e) => (pourElle(e) ? { ...e, zonesRisque: data as ZoneRisqueServeur[] } : e)))
    const lectureA = Date.now()
    const [crise, lieux, mission, zones] = await Promise.all([
      serveur.from('crises').select('id, titre, consigne, active, declenchee_a').eq('commune_id', id).eq('active', true).maybeSingle(),
      serveur.from('lieux').select('id, type, nom, details, distance, places, ouvert, adresse, lat, lng').eq('commune_id', id).order('nom'),
      serveur.from('missions').select('*').eq('commune_id', id).eq('active', true).order('created_at', { ascending: false }),
      serveur.from('zones_danger').select('id, nom, consigne, points').eq('commune_id', id).eq('active', true),
    ])
    // Sans réseau, on garde la dernière situation connue
    if (crise.error || lieux.error || mission.error || zones.error) return
    const active = crise.data as CriseServeur | null
    const missions = mission.data as MissionServeur[]
    const ouvertes = new Set(missions.map((m) => m.id))
    setEtat((e) => {
      if (!pourElle(e)) return e
      const suite = {
        ...e,
        lieux: lieux.data as LieuServeur[],
        zones: zones.data as ZoneServeur[],
        missions,
        // Missions closes par la mairie : on oublie les réponses qui s'y rapportaient
        missionAcceptee: e.missionAcceptee && ouvertes.has(e.missionAcceptee) ? e.missionAcceptee : null,
        missionsRefusees: e.missionsRefusees.filter((id) => ouvertes.has(id)),
        serveurLu: { commune: id, a: lectureA },
      }
      if (active) {
        return { ...suite, mode: 'crise', alerte: { id: active.id, titre: active.titre, consigne: active.consigne, heure: heure(active.declenchee_a) } }
      }
      return e.mode === 'crise' ? finDeCrise(suite) : suite
    })
  }, [communeActiveId])

  useEffect(() => {
    if (!serveur) return
    const client = serveur
    // Chargement initial, puis à chaque changement côté mairie (asynchrone : faux positif du linter)
    // eslint-disable-next-line react/set-state-in-effect
    void chargerCommune()
    const filtre = `commune_id=eq.${communeActiveId}`
    const canal = client
      .channel(`commune-${communeActiveId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crises', filter: filtre }, () => void chargerCommune())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lieux', filter: filtre }, () => void chargerCommune())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'missions', filter: filtre }, () => void chargerCommune())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'zones_danger', filter: filtre }, () => void chargerCommune())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'zones_risque', filter: filtre }, () => void chargerCommune())
      .subscribe()
    const auRetour = () => document.visibilityState === 'visible' && void chargerCommune()
    document.addEventListener('visibilitychange', auRetour)
    window.addEventListener('online', chargerCommune)
    return () => {
      void client.removeChannel(canal)
      document.removeEventListener('visibilitychange', auRetour)
      window.removeEventListener('online', chargerCommune)
    }
  }, [chargerCommune, communeActiveId])

  // ─── Envoi (et renvoi) de la demande d'aide ───
  const demande = etat.demande
  useEffect(() => {
    if (!demande || demande.envoyee || !enLigne) return
    let annule = false
    const marquer = () =>
      !annule &&
      setEtat((e) => (e.demande?.id === demande.id ? { ...e, demande: { ...e.demande, envoyee: true, envoyeeA: heure(new Date().toISOString()) } } : e))
    if (!serveur) {
      marquer()
      return
    }
    const client = serveur
    ;(async () => {
      try {
        await assurerSession(client)
        const ligne: Record<string, unknown> = {
          id: demande.id,
          commune_id: demande.communeId ?? COMMUNE_ID,
          reference: demande.reference,
          situation: demande.situation,
          besoins: demande.besoins,
          materiels: demande.materiels ?? [],
          personnes: demande.personnes,
          personne_vulnerable: demande.personneVulnerable,
          position: demande.position,
          prenom: demande.prenom,
          telephone: demande.telephone,
          nom: demande.nom ?? '',
          ...(demande.jeton && demande.maj ? { jeton_relais: demande.jeton, maj_relais: new Date(demande.maj).toISOString() } : {}),
        }
        let { error } = await client.from('demandes').upsert(ligne)
        // Colonnes absentes tant que la migration 0028 n'est pas lancée : la demande part quand même
        if (error && /_relais/.test(error.message)) {
          delete ligne.jeton_relais
          delete ligne.maj_relais
          ;({ error } = await client.from('demandes').upsert(ligne))
        }
        // Colonne « materiels » absente tant que la migration 0032 n'est pas lancée : la demande part quand même, sans le détail
        if (error?.code === 'PGRST204' && /materiels/.test(error.message)) {
          delete ligne.materiels
          ;({ error } = await client.from('demandes').upsert(ligne))
        }
        // Colonne « nom » absente tant que la migration 0019 n'est pas lancée : la demande part quand même, sans le nom
        if (error && /nom/.test(error.message)) {
          delete ligne.nom
          ;({ error } = await client.from('demandes').upsert(ligne))
        }
        // Déjà arrivée par un voisin : ce téléphone la reprend à son nom, puis envoie sa dernière version
        if (error && demande.jeton) {
          const { data: reprise } = await client.rpc('reprendre_demande_relais', { p_id: demande.id, p_jeton: demande.jeton })
          if (reprise) ({ error } = await client.from('demandes').upsert(ligne))
        }
        if (!error) marquer()
      } catch {
        // Réseau instable : nouvel essai au prochain retour en ligne ou dans 30 s
      }
    })()
    return () => {
      annule = true
    }
  }, [demande, enLigne, essai])

  // ─── Relais entre téléphones, sans Internet (Android, docs/RELAIS-BLUETOOTH.md) ───
  // Une demande qui n'est pas partie est aussi confiée, chiffrée, aux téléphones voisins
  useEffect(() => {
    if (!relaisDisponible) return
    if (!demande || demande.envoyee) return reprendreMaDemande()
    if (!demande.jeton || !demande.maj) return
    // Laisse d'abord sa chance à l'envoi direct
    const minuteur = window.setTimeout(
      () =>
        confierMaDemande(
          {
            id: demande.id,
            jeton: demande.jeton!,
            maj: demande.maj!,
            cree: demande.cree ?? demande.maj!,
            reference: demande.reference,
            situation: demande.situation,
            besoins: demande.besoins,
            materiels: demande.materiels ?? [],
            personnes: demande.personnes,
            vulnerable: demande.personneVulnerable,
            position: demande.position,
            prenom: demande.prenom,
            nom: demande.nom ?? '',
            telephone: demande.telephone,
          },
          demande.communeId ?? COMMUNE_ID,
        ),
      5000,
    )
    return () => window.clearTimeout(minuteur)
  }, [demande])
  // Actif seulement quand il sert : crise, coupure ou demande en attente
  const relaisUtile = etat.mode === 'crise' || !enLigne || (!!demande && !demande.envoyee)
  useEffect(() => {
    if (relaisDisponible) reglerBesoin(relaisUtile)
  }, [relaisUtile])
  // Annonce de la mairie arrivée par un voisin, signature déjà vérifiée
  useEffect(() => {
    if (!relaisDisponible) return
    return ecouterAnnonces(async (commune, annonce, m) => {
      const id = etatCourant.current.demande?.id
      const recue = !!id && (await maDemandeRecue(annonce, id))
      setEtat((e) => {
        const suite = recue && e.demande?.id === id && !e.demande.envoyee && !e.demande.recueParRelais ? { ...e, demande: { ...e.demande, recueParRelais: true } } : e
        // Le serveur a répondu depuis : lui seul fait foi
        if (idActif(suite) !== commune || (suite.serveurLu?.commune === commune && suite.serveurLu.a >= m)) return suite
        const { crise, ouverts } = annonce
        return {
          ...suite,
          mode: 'crise',
          alerte: { id: crise.id, titre: crise.titre, consigne: crise.consigne, heure: heure(crise.depuis) },
          lieux: suite.lieux?.map((l) => ({ ...l, ouvert: ouverts.includes(l.id) })) ?? null,
        }
      })
    })
  }, [])

  // ─── Suivi en direct du statut décidé par la mairie ───
  const idSuivi = demande?.envoyee ? demande.id : null
  useEffect(() => {
    if (!serveur || !idSuivi) return
    const client = serveur
    type Suivi = { statut: StatutDemande; reponse_mairie?: string }
    const appliquer = ({ statut, reponse_mairie }: Suivi) =>
      setEtat((e) => (e.demande?.id === idSuivi ? { ...e, demande: { ...e.demande, statut, reponseMairie: reponse_mairie ?? '' } } : e))
    void client
      .from('demandes')
      .select('*')
      .eq('id', idSuivi)
      .maybeSingle()
      .then(({ data }) => data && appliquer(data as Suivi))
    const canal = client
      .channel(`demande-${idSuivi}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'demandes', filter: `id=eq.${idSuivi}` }, (p) =>
        appliquer(p.new as Suivi),
      )
      .subscribe()
    return () => {
      void client.removeChannel(canal)
    }
  }, [idSuivi])

  // ─── Disponibilité du volontaire, transmise à la mairie (renvoyée au retour du réseau) ───
  const { utilisateur, disponible, ressources, precisions, accueil, disponibiliteEnvoyee } = etat
  useEffect(() => {
    if (disponibiliteEnvoyee || !enLigne || !utilisateur) return
    let annule = false
    const marquer = () => !annule && setEtat((e) => ({ ...e, disponibiliteEnvoyee: true }))
    if (!serveur) {
      marquer()
      return
    }
    const client = serveur
    ;(async () => {
      try {
        // Seule la mairie de sa commune reçoit les coordonnées d'un volontaire. Le nom est relu sur le serveur :
        // tant qu'il est inconnu, rien ne part (nouvel essai plus tard).
        const { data: partenaire, error: illisible } = await client.from('communes').select('nom').eq('id', COMMUNE_ID).maybeSingle()
        if (illisible || !partenaire) return
        if (!rattacheA(utilisateur, partenaire.nom)) {
          // L'offre reste sur le téléphone ; une fiche envoyée auparavant est retirée (migration 0033)
          const { data } = await client.auth.getSession()
          if (data.session) {
            const { error } = await client.from('volontaires').delete().eq('auteur', data.session.user.id)
            if (error) return
          }
          marquer()
          return
        }
        const auteur = await assurerSession(client)
        const fiche = {
          auteur,
          commune_id: COMMUNE_ID,
          prenom: utilisateur.prenom,
          nom: utilisateur.nom ?? '',
          telephone: utilisateur.telephone,
          ressources,
          disponible,
          // Le logement n'est transmis que si l'hébergement est proposé
          places_hebergement: ressources.includes('heb') ? accueil.places : 0,
          adresse: ressources.includes('heb') ? accueil.adresse : '',
          lat: ressources.includes('heb') ? accueil.lat : null,
          lng: ressources.includes('heb') ? accueil.lng : null,
        }
        let { error } = await client.from('volontaires').upsert({
          ...fiche,
          // Seulement ce qui est proposé : une précision gardée sur le téléphone ne part pas si l'offre est retirée
          materiels: ressources.includes('materiel') ? precisions.materiel : [],
          competences: ressources.includes('competences') ? precisions.competences : [],
        })
        // Colonnes absentes tant que la migration 0031 n'est pas lancée : l'offre part quand même, sans le détail
        if (error?.code === 'PGRST204') ({ error } = await client.from('volontaires').upsert(fiche))
        if (!error) marquer()
      } catch {
        // Nouvel essai au prochain retour en ligne
      }
    })()
    return () => {
      annule = true
    }
  }, [disponibiliteEnvoyee, enLigne, essai, utilisateur, disponible, ressources, precisions, accueil])

  // ─── Réponse à la mission proposée par la mairie ───
  const { reponsesAEnvoyer } = etat
  const aEnvoyer = reponsesAEnvoyer[0]
  useEffect(() => {
    if (!aEnvoyer || !enLigne) return
    let annule = false
    // Envoyées une par une, dans l'ordre : la suivante part dès que celle-ci est reçue
    const marquer = () =>
      !annule && setEtat((e) => ({ ...e, reponsesAEnvoyer: e.reponsesAEnvoyer.filter((r) => r !== aEnvoyer) }))
    if (!serveur || aEnvoyer.mission.startsWith('demo')) {
      marquer()
      return
    }
    if (!serveur) {
      marquer()
      return
    }
    const client = serveur
    ;(async () => {
      try {
        const auteur = await assurerSession(client)
        const { error } = await client
          .from('reponses_mission')
          .upsert({ mission_id: aEnvoyer.mission, auteur, prenom: utilisateur?.prenom ?? '', reponse: aEnvoyer.reponse })
        if (!error) marquer()
      } catch {
        // Nouvel essai au prochain retour en ligne
      }
    })()
    return () => {
      annule = true
    }
  }, [aEnvoyer, enLigne, essai, utilisateur])

  // ─── Nouvel essai automatique tant qu'un envoi attend ───
  // Toutes les 30 s, et dès que l'habitant revient sur l'app : sur iPhone, rien ne part
  // en arrière-plan, donc chaque retour au premier plan est une occasion d'envoyer.
  const envoiEnAttente = (!!demande && !demande.envoyee) || (!disponibiliteEnvoyee && !!utilisateur) || !!aEnvoyer
  useEffect(() => {
    if (!envoiEnAttente) return
    const relancer = () => {
      if (document.visibilityState === 'hidden') return
      setEnLigne(navigator.onLine)
      setEssai((n) => n + 1)
    }
    const minuterie = window.setInterval(relancer, 30_000)
    document.addEventListener('visibilitychange', relancer)
    window.addEventListener('focus', relancer)
    return () => {
      window.clearInterval(minuterie)
      document.removeEventListener('visibilitychange', relancer)
      window.removeEventListener('focus', relancer)
    }
  }, [envoiEnAttente])

  // Commune du compte comparée à celle de la mairie VigiPop. Une commune fictive (démo) accueille tout le monde.
  const nomPartenaire = etat.communeVisitee ? null : etat.nomCommune || (serveur ? null : communeDemo)
  const communeHabitant = etat.utilisateur?.commune ? nomDeCommune(etat.utilisateur.commune) : ''
  // Une demande d'aide en cours reste toujours suivie, quelle que soit la commune du compte
  const communeNonPartenaire =
    etat.utilisateur && communeHabitant && nomPartenaire && !demandeEnCours(etat) && !rattacheA(etat.utilisateur, nomPartenaire) ? communeHabitant : null

  // En visite, les missions de l'autre ville ne sont pas proposées : on est volontaire chez soi
  const proposables = (etat.communeVisitee || communeNonPartenaire ? [] : serveur ? etat.missions : missionsDemo).filter(
    (m) => (m.categorie === '' || etat.ressources.includes(m.categorie as RessourceId)) && !etat.missionsRefusees.includes(m.id),
  )
  const missionServeur = proposables.find((m) => m.id === etat.missionAcceptee) ?? proposables[0] ?? null

  // Comptes inactifs (migration 0016) : chaque ouverture de l'app, même sans rien faire, garde le
  // compte. Signalée une fois par jour au plus. Si le serveur répond que le compte a été effacé
  // (3 ans sans ouverture, après deux rappels), on l'explique au lancement et on propose de le
  // recréer avec le prénom et le numéro déjà remplis. La demande d'aide reste possible sans compte.
  const connecte = !!etat.utilisateur
  const { ouvertureSignalee, idCompte } = etat
  useEffect(() => {
    const aujourdhui = new Date().toISOString().slice(0, 10)
    if (!serveur || !enLigne || !connecte || ouvertureSignalee === aujourdhui) return
    let annule = false
    void (async () => {
      try {
        const { data } = await serveur.auth.getSession()
        const session = data.session && !data.session.user.is_anonymous ? data.session : null
        const id = session?.user.id ?? idCompte
        if (!id) return
        const { data: reponse, error } = await serveur.rpc('etat_compte', { p_id: id })
        if (annule || error) return
        if (reponse === 'efface') {
          if (session) await serveur.auth.signOut().catch(() => undefined)
          setEtat((e) => ({
            ...etatPublic(e),
            compteEfface: true,
            contact: e.utilisateur ? { prenom: e.utilisateur.prenom, nom: e.utilisateur.nom, telephone: e.utilisateur.telephone } : e.contact,
            visiteFaite: e.visiteFaite,
          }))
        } else {
          setEtat((e) => ({ ...e, idCompte: id, ouvertureSignalee: reponse === 'actif' ? aujourdhui : e.ouvertureSignalee }))
        }
      } catch {
        // Pas de réseau : on réessaiera à la prochaine ouverture
      }
    })()
    return () => {
      annule = true
    }
  }, [enLigne, connecte, ouvertureSignalee, idCompte])

  const value: AppStateValue = {
    ...etat,
    missionServeur,
    mission: missionServeur && missionServeur.id === etat.missionAcceptee ? 'acceptee' : 'en-attente',
    communeAffichee: etat.communeVisitee
      ? etat.nomCommune || etat.communeVisitee.nom
      : communeHabitant || etat.nomCommune || communeDemo,
    communeNonPartenaire,
    // Hors commune VigiPop : rien de la mairie voisine (lieux, zones, crise) ; le 112 reste affiché
    ...(communeNonPartenaire ? { mode: 'veille' as const, alerte: null, lieux: [], zones: [], zonesRisque: [], risques: [] } : {}),
    communeActiveId,
    centreActif,
    localisation,
    localiser,
    // Couper la géolocalisation ramène aussitôt l'app sur sa commune
    activerGeoloc: (actif) => {
      if (actif) derniereRecherche.current = 0
      setLocalisation(null)
      setEtat((e) =>
        actif ? { ...e, geoloc: true } : { ...changerDeCommune(e, null), geoloc: false, statsPassage: false, horsCouverture: false, communeIgnoree: null },
      )
    },
    repondreGeoloc: (autoriser) => {
      if (autoriser) derniereRecherche.current = 0
      setEtat((e) => ({ ...e, geolocProposee: true, geoloc: autoriser || e.geoloc }))
    },
    choisirStatsPassage: (actif) => setEtat((e) => ({ ...e, statsPassage: actif })),
    revenirMaCommune: () =>
      setEtat((e) => ({ ...changerDeCommune(e, null), communeIgnoree: e.communeVisitee?.id ?? e.communeIgnoree })),
    // Mode démo local uniquement : avec le serveur, c'est la mairie qui déclenche la crise
    basculerMode: () =>
      setEtat((e) => (e.mode === 'veille' ? { ...e, mode: 'crise', alerte: alerteDemo, enSecurite: false } : finDeCrise(e))),
    declarerEnSecurite: () => setEtat((e) => ({ ...e, enSecurite: true })),
    annulerEnSecurite: () => setEtat((e) => ({ ...e, enSecurite: false })),
    enregistrerDemande: ({ id, ...demande }) =>
      setEtat((e) => ({
        ...e,
        enSecurite: false,
        apresCrise: false,
        contact: e.utilisateur || (!demande.prenom && !demande.nom && !demande.telephone) ? e.contact : { prenom: demande.prenom, nom: demande.nom, telephone: demande.telephone },
        // « Ma situation a changé » : même demande, mise à jour côté mairie
        demande: {
          ...demande,
          id: id ?? crypto.randomUUID(),
          statut: id && e.demande?.id === id ? e.demande.statut : 'transmise',
          envoyee: false,
          // La commune où l'on se trouve traite la demande ; une mise à jour garde la même
          communeId: id && e.demande?.id === id ? e.demande.communeId : idActif(e),
          jeton: (id && e.demande?.id === id && e.demande.jeton) || crypto.randomUUID(),
          cree: (id && e.demande?.id === id && e.demande.cree) || Date.now(),
          maj: Date.now(),
        },
      })),
    // La visite guidée n'est proposée d'office qu'une fois par téléphone
    connecter: (utilisateur, nouveauCompte) =>
      setEtat((e) => ({ ...e, utilisateur, dernierUtilisateur: utilisateur, contact: null, compteEfface: false, visiteAFaire: nouveauCompte && !e.visiteFaite })),
    lancerVisite: () => setEtat((e) => ({ ...e, visiteAFaire: true })),
    terminerVisite: () => setEtat((e) => ({ ...e, visiteAFaire: false, visiteFaite: true })),
    deconnecter: () => {
      effacerPreparation()
      if (serveur) void serveur.auth.signOut().catch(() => undefined)
      setEtat((e) => ({
        ...etatPublic(e),
        // Mode démo seulement : le téléphone joue le rôle du serveur et se souvient du compte
        dernierUtilisateur: serveur ? null : e.dernierUtilisateur,
        visiteFaite: e.visiteFaite,
      }))
    },
    oublierCompteEfface: () => setEtat((e) => ({ ...e, compteEfface: false })),
    simulerCompteEfface: () =>
      setEtat((e) => ({
        ...etatPublic(e),
        compteEfface: true,
        contact: e.utilisateur ? { prenom: e.utilisateur.prenom, nom: e.utilisateur.nom, telephone: e.utilisateur.telephone } : e.contact,
        dernierUtilisateur: null,
        visiteFaite: e.visiteFaite,
      })),
    supprimerCompte: async () => {
      if (serveur) {
        try {
          const { data } = await serveur.auth.getSession()
          if (data.session) {
            const { error } = await serveur.rpc('supprimer_mon_compte')
            if (error) return "La suppression n'a pas abouti. Réessayez dans un instant."
          }
          await serveur.auth.signOut().catch(() => undefined)
        } catch {
          return 'Il faut du réseau pour supprimer votre compte sur le serveur. Réessayez dès que possible.'
        }
      }
      effacerPreparation()
      setEtat((e) => ({ ...etatPublic(e), dernierUtilisateur: null }))
      return null
    },
    modifierUtilisateur: (modifs) =>
      setEtat((e) => {
        if (!e.utilisateur) return e
        const utilisateur = { ...e.utilisateur, ...modifs }
        // Volontaire disponible : la mairie reçoit aussitôt le nouveau prénom ou numéro
        // Changement de commune : la fiche est envoyée à la nouvelle mairie, ou retirée si elle n'utilise pas VigiPop
        const demenage = utilisateur.commune !== e.utilisateur.commune || utilisateur.pays !== e.utilisateur.pays
        const aRenvoyer = e.disponible || (demenage && e.offresEnregistrees)
        return { ...e, utilisateur, dernierUtilisateur: utilisateur, disponibiliteEnvoyee: e.disponibiliteEnvoyee && !aRenvoyer }
      }),
    basculerRessource: (id) =>
      setEtat((e) => ({
        ...e,
        disponibiliteEnvoyee: e.disponibiliteEnvoyee && !e.disponible,
        ressources: e.ressources.includes(id) ? e.ressources.filter((r) => r !== id) : [...e.ressources, id],
      })),
    basculerPrecision: (type, texte) =>
      setEtat((e) => {
        const choisies = e.precisions[type]
        if (!choisies.includes(texte) && choisies.length >= MAX_PRECISIONS) return e
        return {
          ...e,
          disponibiliteEnvoyee: e.disponibiliteEnvoyee && !e.disponible,
          precisions: { ...e.precisions, [type]: choisies.includes(texte) ? choisies.filter((c) => c !== texte) : [...choisies, texte] },
        }
      }),
    ajouterPrecision: (type, saisie) =>
      setEtat((e) => ({
        ...e,
        disponibiliteEnvoyee: e.disponibiliteEnvoyee && !e.disponible,
        precisions: { ...e.precisions, [type]: ajouterPrecisions(type, e.precisions[type], saisie) },
      })),
    definirAccueil: (accueil) =>
      setEtat((e) => ({ ...e, disponibiliteEnvoyee: e.disponibiliteEnvoyee && !e.disponible, accueil: { ...e.accueil, ...accueil } })),
    seRendreDisponible: () =>
      setEtat((e) => ({ ...e, disponible: true, disponibiliteEnvoyee: false, offresEnregistrees: true })),
    // Retrait volontaire : la mairie ne le compte plus, sa mission acceptée est libérée
    seRendreIndisponible: () =>
      setEtat((e) => ({
        ...e,
        disponible: false,
        disponibiliteEnvoyee: false,
        missionAcceptee: null,
        reponsesAEnvoyer: e.missionAcceptee ? [...e.reponsesAEnvoyer, { mission: e.missionAcceptee, reponse: 'refusee' }] : e.reponsesAEnvoyer,
      })),
    // Hors crise aussi, les offres partent à la mairie (disponible = faux) : elle sait sur qui compter
    enregistrerOffres: () => setEtat((e) => ({ ...e, offresEnregistrees: true, disponibiliteEnvoyee: false })),
    repondreApresCrise: () => setEtat((e) => ({ ...e, apresCrise: false })),
    oublierMerci: () => setEtat((e) => ({ ...e, merciAidant: null })),
    // Un refus ne retire pas le volontaire : la mission suivante de ses catégories lui est proposée
    repondreMission: (reponse) => {
      if (!missionServeur) return
      const id = missionServeur.id
      setEtat((e) => ({
        ...e,
        missionAcceptee: reponse === 'acceptee' ? id : e.missionAcceptee === id ? null : e.missionAcceptee,
        missionsRefusees: reponse === 'refusee' ? [...e.missionsRefusees.filter((m) => m !== id), id] : e.missionsRefusees.filter((m) => m !== id),
        reponsesAEnvoyer: [...e.reponsesAEnvoyer, { mission: id, reponse }],
      }))
    },
    reinitialiser: () => setEtat(etatInitial),
    ajouterNotification: (n) => {
      if (dejaAnnoncees.current.has(n.cle)) return false
      dejaAnnoncees.current.add(n.cle)
      setEtat((e) =>
        e.notifications.some((x) => x.cle === n.cle)
          ? e
          : { ...e, notifications: [{ ...n, heure: heure(new Date().toISOString()), lue: false }, ...e.notifications].slice(0, 40) },
      )
      return true
    },
    marquerNotificationsLues: () =>
      setEtat((e) => (e.notifications.some((n) => !n.lue) ? { ...e, notifications: e.notifications.map((n) => ({ ...n, lue: true })) } : e)),
    effacerNotifications: (cle) =>
      setEtat((e) => {
        const effacees = e.notifications.filter((n) => cle === undefined || n.cle === cle).map((n) => n.cle)
        return {
          ...e,
          notifications: e.notifications.filter((n) => !effacees.includes(n.cle)),
          notificationsEffacees: [...effacees, ...e.notificationsEffacees].slice(0, 200),
        }
      }),
  }

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState() {
  const ctx = useContext(AppStateContext)
  if (!ctx) throw new Error('useAppState doit être utilisé dans AppStateProvider')
  return ctx
}
