import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import CarteInteractive, { type Repere } from '../components/CarteInteractive.tsx'
import { LogoEnLigne } from '../components/Logo.tsx'
import ChampAdresse from '../components/ChampAdresse.tsx'
import BoutonInstaller from './BoutonInstaller.tsx'
import PanneauOrdinateurs from './PanneauOrdinateurs.tsx'
import PanneauPush from './PanneauPush.tsx'
import PageReseau from './Reseau.tsx'
import { PanneauBenevoles, PanneauEntreprises, type Benevole, type Entreprise } from './Partenaires.tsx'
import { ActionsListe, PanneauBilan } from './Rapports.tsx'
import { QuiPeutAider, RenfortsMission } from './Renforts.tsx'
import { aidantsPour, correspondances, libelleBesoin, libelleRessource, aidantsPourMateriel, precisionsDe, type Engagement, type Volontaire } from './aidants.ts'
import { ecrireCache, lireCache } from './cache.ts'
import {
  avecReseau,
  definirReference,
  envoyer,
  ouvrirFile,
  phrase,
  seDeconnecter,
  signalerCoupure,
  signalerRetour,
  simulerCoupure,
  superposer,
  useLecture,
  useReseau,
  viderFile,
  type Geste,
  type Resultat,
} from './horsLigne.ts'
import { chargerReseau, cleReseau, prechargerCopies } from './copies.ts'
import PrevenirHabitants from './PrevenirHabitants.tsx'
import PanneauTelephone, { type Diffusion } from './PanneauTelephone.tsx'
import {
  annoncerAuTelephone,
  avecRelayees,
  deposerRelayees,
  fermerRelais,
  ouvrirRelais,
  preparerAnnonce,
  preparerCles,
  publierAnnonce,
  relayees,
  useLien,
} from './lienTelephone.ts'
import { BandeauReseau, EnAttente, PageSansReseau } from './SansReseau.tsx'
import { prechargerCarte } from '../outils/carteHorsLigne.ts'
import { materielsCommuns } from '../data/precisions.ts'
import { dansRivebelle } from '../data/rivebelle.ts'
import { besoins as listeBesoins, centreCommune, libelleLieu, ressources as listeRessources, situations } from '../data/fictif.ts'
import {
  heure,
  lienTelephone,
  serveurLocal,
  serveurMairie as serveur,
  type CriseServeur,
  type DemandeServeur,
  type LieuServeur,
  type MissionServeur,
  type BesoinEntraide,
  type StatutDemande,
  type StatutHebergement,
  type ZoneRisqueServeur,
  type ZoneServeur,
  lieuCellule,
  natureMission,
  messageDeCommune,
  type MessagePreparation,
  type NatureMission,
} from '../services/serveur.ts'
import { adresseProche, chercherAdresse, couleurLieu, distanceLisible, distanceMetres, estPlace, zonesDepuisGeoJSON, type ResultatAdresse, type ZoneImportee } from '../outils/carte.ts'

export type Coordinateur = { nom: string; communeId: string; communeNom: string }

type Reponse = { mission_id: string; prenom: string; reponse: 'acceptee' | 'refusee' }
type Hebergement = { id: string; demande_id: string; hebergeur: string; personnes: number; statut: StatutHebergement; updated_at: string }
type Entraide = { id: string; demande_id: string; besoin: BesoinEntraide; aidant: string; statut: StatutHebergement; updated_at: string }
type Evenement = { id: number; action: string; details: Record<string, string>; created_at: string }

type PositionCommune = { lat: number; lng: number; rayon_km: number }

type Donnees = {
  crise: CriseServeur | null
  risques: string[]
  // Centre et rayon de la commune (migration 0015) ; absent : pas encore placée
  position?: PositionCommune | null
  // Message aux habitants avant une crise ; undefined : migration 0029 pas encore lancée
  messagePreparation?: MessagePreparation | null
  // Téléphone de la mairie qui reçoit les SMS d'aide ; undefined : migration 0029 pas encore lancée
  numeroSms?: string
  // Répartition automatique de l'hébergement (migration 0018) ; activée si la colonne n'existe pas encore
  hebergementAuto?: boolean
  demandes: DemandeServeur[]
  lieux: LieuServeur[]
  missions: MissionServeur[]
  reponses: Reponse[]
  volontaires: Volontaire[]
  hebergements: Hebergement[]
  entraides: Entraide[]
  zones: ZoneServeur[]
  zonesRisque: ZoneRisqueServeur[]
  journal: Evenement[]
  // Partenaires (migration 0017) ; absents d'une liste gardée avant la mise à jour
  entreprises?: Entreprise[]
  benevoles?: Benevole[]
}

// Pages de l'espace mairie : une liste simple, chaque page avec une ligne qui dit à quoi elle sert.
// En crise : les demandes et tous ceux qui peuvent aider réunis sur une seule page, pour faire les liens sans changer de page.
type Page = '' | 'renforts' | 'reseau' | 'lieux' | 'parametres' | 'bilan' | 'sans-reseau'
type InfoPage = { id: Page; titre: string; sous: string }
// Tous ceux qui peuvent aider (habitants, Protection civile, entreprises) sont dans « Réseau d'entraide » ;
// « Demandes et aidants » n'existe qu'en crise, ou hors crise tant qu'une demande attend une réponse.
function pagesMenu(enCrise: boolean, avecDemandes = enCrise): InfoPage[] {
  return [
    { id: '', titre: 'Accueil', sous: enCrise ? 'Ce qu’il faut faire maintenant' : 'Préparer la commune' },
    ...(enCrise
      ? [{ id: 'renforts' as Page, titre: 'Demandes et aidants', sous: 'Qui a besoin d’aide, qui peut aider' }]
      : avecDemandes
        ? [{ id: 'renforts' as Page, titre: 'Demandes', sous: 'Une demande attend une réponse' }]
        : []),
    { id: 'reseau', titre: 'Réseau d’entraide', sous: 'Habitants volontaires, Protection civile, entreprises' },
    { id: 'lieux', titre: 'Lieux d’accueil', sous: 'Gymnases, salles, points d’eau' },
    { id: 'bilan', titre: 'Journal et bilan', sous: 'Ce qui a été fait, bilan à transmettre' },
  ]
}
// Rarement modifiés : en bas du menu, à part
const pageParametres: InfoPage = { id: 'parametres', titre: 'Paramètres', sous: 'Risques de la commune, alertes' }
// Dans le menu pendant une coupure, ou tant qu'un geste attend d'être envoyé ; sinon ouverte depuis « Paramètres »
const pageSansReseau: InfoPage = { id: 'sans-reseau', titre: 'Sans réseau', sous: 'Ce qui marche, ce qui attend d’être envoyé' }
// Anciennes adresses de pages, gardées pour les favoris
const anciennesPages: Record<string, string> = {
  demandes: '/mairie/renforts',
  volontaires: '/mairie/renforts',
  benevoles: '/mairie/reseau/protection-civile',
  entreprises: '/mairie/reseau/entreprises',
}
// Hors crise, l'espace mairie ne montre que les informations de la mairie (lieux, risques, renforts, journal).
// Les demandes n'apparaissent qu'en crise, ou s'il reste une demande ouverte à traiter (annoncée sur l'Accueil).
const demandeOuverte = (donnees: Donnees) => donnees.demandes.some((d) => d.statut === 'transmise' || d.statut === 'prise_en_charge')
function pagesVisibles(donnees: Donnees): Page[] {
  return [...pagesMenu(!!donnees.crise, demandeOuverte(donnees)), pageParametres, pageSansReseau].map((p) => p.id)
}
// Une phrase sous le titre de chaque page : à quoi elle sert, en une lecture
function descriptionPage(page: Page, enCrise: boolean): string {
  return {
    '': '',
    renforts: enCrise
      ? 'Les demandes des habitants, et tous ceux qui peuvent aider (volontaires, Protection civile, entreprises).'
      : 'Une demande d’aide reçue hors crise attend une réponse.',
    reseau: 'Tous ceux qui peuvent aider, toute l’année : les habitants volontaires, les bénévoles de la Protection civile et les entreprises qui prêtent du matériel.',
    lieux: 'Gymnases, salles et points d’eau : seuls les lieux ouverts s’affichent chez les habitants.',
    parametres: 'Réglages rarement modifiés : risques connus de la commune (DICRIM) et alertes sur les téléphones.',
    'sans-reseau': 'Pendant une coupure, vous continuez sur la copie de cet ordinateur. Voici ce qui marche et ce qui attend.',
    bilan: 'Tout ce que la cellule de crise a fait, et le bilan à transmettre (sans nom ni numéro).',
  }[page]
}

// Les cas les plus graves d'abord, puis les plus anciens
// Types d'aide, repris du formulaire « J'ai besoin d'aide » : la situation (blessé, évacuation, bloqué)
// et les besoins cochés. Chaque type a sa couleur, partout dans l'espace mairie.
const typesAide: { id: string; libelle: string; concerne: (d: DemandeServeur) => boolean }[] = [
  { id: 'secours', libelle: 'Secours (blessé, évacuation)', concerne: (d) => d.situation === 'blesse' || d.situation === 'evac' },
  { id: 'bloque', libelle: 'Bloqué(e) chez soi', concerne: (d) => d.situation === 'bloque' },
  ...listeBesoins.map((b) => ({ id: b.id as string, libelle: b.label as string, concerne: (d: DemandeServeur) => d.besoins.includes(b.id) })),
]
const typesDe = (d: DemandeServeur) => typesAide.filter((t) => t.concerne(d))

function priorite(d: DemandeServeur) {
  const base = { blesse: 0, evac: 1, bloque: 2, sinistre: 3 }[d.situation] ?? 3
  return base - (d.personne_vulnerable ? 0.5 : 0)
}

const libelleStatut: Record<StatutDemande, string> = {
  transmise: 'Nouvelle',
  prise_en_charge: 'En cours',
  aide_organisee: 'Aide organisée',
  close: 'Close',
}

// Deux notes courtes, assez fortes pour être entendues dans une salle de crise (sans fichier son à charger)
function sonnerie() {
  try {
    const Contexte = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Contexte()
    ;[880, 1175].forEach((frequence, i) => {
      const osc = ctx.createOscillator()
      const volume = ctx.createGain()
      osc.frequency.value = frequence
      volume.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25)
      volume.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + i * 0.25 + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 0.22)
      osc.connect(volume).connect(ctx.destination)
      osc.start(ctx.currentTime + i * 0.25)
      osc.stop(ctx.currentTime + i * 0.25 + 0.25)
    })
    window.setTimeout(() => void ctx.close(), 1000)
  } catch {
    // Navigateur sans son : le titre de l'onglet suffit
  }
}

// Raisons de clore une demande : un clic de travers ne fait plus disparaître une demande urgente
const motifsCloture: { libelle: string; message?: string }[] = [
  { libelle: 'Aide apportée' },
  { libelle: 'Prise en charge par les secours', message: 'Les secours (pompiers, SAMU ou police) ont pris en charge votre situation.' },
  { libelle: 'Plus besoin d’aide' },
  { libelle: 'Demande en double' },
]

// Temps d'attente lisible : « 12 min », « 1 h 05 »
function attente(depuis: string, maintenant: number) {
  const minutes = Math.max(0, Math.floor((maintenant - new Date(depuis).getTime()) / 60000))
  if (minutes < 1) return 'moins d’une minute'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

// Attente trop longue : en rouge (15 min pour un blessé ou une évacuation, 30 min sinon)
const attenteLongue = (d: DemandeServeur, maintenant: number) =>
  maintenant - new Date(d.created_at).getTime() > ((d.situation === 'blesse' || d.situation === 'evac') ? 15 : 30) * 60000

// Étapes d'une demande, montrées sur chaque fiche, avec ce que l'habitant voit à chacune
const etapesDemande: { statuts: StatutDemande[]; libelle: string }[] = [
  { statuts: ['transmise'], libelle: 'Reçue' },
  { statuts: ['prise_en_charge'], libelle: 'En cours' },
  { statuts: ['aide_organisee'], libelle: 'Aide organisée' },
  { statuts: ['close'], libelle: 'Close' },
]
const ceQueVoitLHabitant: Record<StatutDemande, string> = {
  transmise: 'L’habitant voit « Transmise, en attente de prise en charge ».',
  prise_en_charge: 'L’habitant voit « Prise en charge par la mairie ».',
  aide_organisee: 'L’habitant voit « Aide organisée » et lit votre message.',
  close: 'L’habitant voit « Demande close ».',
}

// Un modèle d'alerte par risque connu : la mairie retrouve ici les risques qu'elle a renseignés (Paramètres)
const modelesParRisque: Record<string, { titre: string; consigne: string }> = {
  inondation: { titre: 'Inondation en cours', consigne: "Montez à l'étage, coupez l'électricité, ne prenez pas votre voiture." },
  crue: { titre: 'Crue — vigilance rouge', consigne: "Montez à l'étage, ne prenez pas votre voiture, ne traversez pas une route inondée." },
  'submersion marine': { titre: 'Submersion marine', consigne: 'Éloignez-vous du littoral, montez en hauteur.' },
  tempête: { titre: 'Tempête — vents violents', consigne: 'Restez chez vous, éloignez-vous des fenêtres et des arbres.' },
  canicule: { titre: 'Canicule', consigne: 'Restez au frais, buvez souvent, prenez des nouvelles de vos voisins âgés.' },
  'feu de forêt': { titre: 'Feu de forêt à proximité', consigne: 'Fermez portes et volets, préparez-vous à évacuer sur consigne.' },
  'mouvement de terrain': { titre: 'Mouvement de terrain', consigne: 'Éloignez-vous de la zone, ne revenez pas chercher vos affaires.' },
  'risque industriel': { titre: 'Accident industriel', consigne: 'Mettez-vous à l’abri à l’intérieur, fermez portes et fenêtres, coupez la ventilation.' },
  séisme: { titre: 'Séisme', consigne: 'Sortez des bâtiments endommagés, éloignez-vous des façades, attendez les consignes.' },
  'neige et verglas': { titre: 'Neige et verglas', consigne: 'Évitez de prendre la route, prenez des nouvelles de vos voisins isolés.' },
}
function modelesCrise(risques: string[]) {
  const liste = risques.map((r) => {
    const m = modelesParRisque[r.toLowerCase()]
    return { nom: r, titre: m?.titre ?? r, consigne: m?.consigne ?? '' }
  })
  // Sans risque renseigné, trois modèles courants restent proposés
  return liste.length ? liste : ['Inondation', 'Tempête', 'Feu de forêt'].map((r) => ({ nom: r, ...modelesParRisque[r.toLowerCase()] }))
}

const libelleAction: Record<string, string> = {
  crise_declenchee: 'Crise déclenchée',
  crise_terminee: 'Crise terminée',
  crise_modifiee: 'Consigne modifiée',
  statut_demande: 'Statut de demande',
  mission_creee: 'Mission proposée',
  mission_close: 'Mission close',
  hebergement_proposee: 'Hébergement proposé',
  hebergement_acceptee: 'Hébergement accepté',
  hebergement_refusee: 'Hébergement refusé',
  hebergement_annulee: 'Hébergement annulé',
  hebergement_declinee: 'Hébergement décliné par la personne',
  entraide_proposee: 'Volontaire sollicité',
  entraide_acceptee: 'Aide acceptée',
  entraide_refusee: 'Aide refusée',
  entraide_annulee: 'Aide annulée',
  sms_recu: 'Demande reçue par SMS',
  relais_recu: 'Demande reçue par des téléphones voisins',
  habitants_prevenus: 'Habitants prévenus avant une crise',
  sms_doublon: 'SMS en double ignoré',
  entreprise_sollicitee: 'Entreprise sollicitée',
  entreprise_engagee: 'Matériel engagé',
  entreprise_disponible: 'Entreprise de nouveau disponible',
  benevole_mobilise: 'Bénévole mobilisé',
  benevole_disponible: 'Bénévole disponible',
  benevole_indisponible: 'Bénévole indisponible',
  sms_fusionne: 'Demande SMS rejointe par l\'app',
}

// Copie du tableau sur l'ordinateur. Les zones exposées, parfois très lourdes, sont gardées à part :
// si la place manque, la liste des demandes passe avant elles.
function lireCopie(commune: string): Donnees | null {
  const copie = lireCache<Donnees>(`tableau-${commune}`)?.valeur
  return copie ? { ...copie, zonesRisque: lireCache<ZoneRisqueServeur[]>(`zones-${commune}`)?.valeur ?? copie.zonesRisque ?? [] } : null
}
function garderCopie(commune: string, lues: Donnees) {
  const gardee = ecrireCache(`tableau-${commune}`, { ...lues, zonesRisque: [] })
  return ecrireCache(`zones-${commune}`, lues.zonesRisque) && gardee
}

// Les fiches telles que le serveur les a envoyées, pour repérer plus tard ce qu'un collègue a changé
const lignesServeur = (d: Donnees, commune: string) => ({
  demandes: d.demandes,
  lieux: d.lieux,
  missions: d.missions,
  zones_danger: d.zones,
  zones_risque: d.zonesRisque,
  entreprises_convention: d.entreprises ?? [],
  benevoles_association: d.benevoles ?? [],
  crises: d.crise ? [d.crise] : [],
  communes: [{ id: commune, risques: d.risques, numero_sms: d.numeroSms, ...d.position }],
})

function avecGestes(d: Donnees, commune: string, file: Geste[]): Donnees {
  if (file.length === 0) return d
  const [ville] = superposer('communes', [{ id: commune, risques: d.risques, numero_sms: d.numeroSms, ...d.position }], file)
  return {
    ...d,
    risques: ville.risques,
    numeroSms: ville.numero_sms,
    position: ville.lat != null && ville.lng != null ? { lat: ville.lat, lng: ville.lng, rayon_km: ville.rayon_km ?? 5 } : null,
    demandes: superposer('demandes', d.demandes, file),
    lieux: superposer('lieux', d.lieux, file),
    missions: superposer('missions', d.missions, file),
    zones: superposer('zones_danger', d.zones, file),
    zonesRisque: superposer('zones_risque', d.zonesRisque, file),
    entreprises: superposer('entreprises_convention', d.entreprises ?? [], file, { statut: 'disponible' }),
    benevoles: superposer('benevoles_association', d.benevoles ?? [], file, { statut: 'disponible' }),
  }
}

export default function TableauDeBord({ coordinateur }: { coordinateur: Coordinateur }) {
  const client = serveur!
  const commune = coordinateur.communeId
  // Dernière liste reçue, gardée sur l'ordinateur : affichée tout de suite, et si le serveur ne répond plus
  const [recues, setRecues] = useState<Donnees | null>(() => lireCopie(commune))
  const reseau = useReseau()
  const { horsLigne } = reseau
  const lien = useLien()
  // Ce qui s'affiche : la dernière copie du serveur, avec les gestes de ce poste qui attendent d'être envoyés
  const donnees = useMemo(
    () => (recues ? avecGestes({ ...recues, demandes: avecRelayees(recues.demandes, lien.recues) }, commune, reseau.file) : null),
    [recues, commune, reseau.file, lien.recues],
  )
  // Première connexion de la mairie : elle renseigne d'abord les risques de sa commune
  // Elle peut passer l'étape si elle ne les connaît pas encore : l'écran revient alors tous les 7 jours,
  // et un rappel reste sur l'Accueil tant que les risques ne sont pas renseignés.
  const [passageTermine, setPassageTermine] = useState(() => reporteRecemment(commune))
  const premierPassage = !passageTermine && !!donnees && donnees.risques.length === 0
  const setPremierPassage = (v: boolean) => setPassageTermine(!v)
  const [copieDu, setCopieDu] = useState<string | null>(() => lireCache<Donnees>(`tableau-${commune}`)?.a ?? null)
  const [stockagePlein, setStockagePlein] = useState(false)

  // Lit tout le tableau ; null : serveur injoignable
  const lire = useCallback(async (): Promise<Donnees | null> => {
    const [crise, demandes, lieux, missions, reponses, volontaires, hebergements, zones, journal, communeLue, entraides, zonesRisque, entreprises, benevoles] = await Promise.all([
      client.from('crises').select('id, titre, consigne, active, declenchee_a').eq('commune_id', commune).eq('active', true).maybeSingle(),
      client.from('demandes').select('*').eq('commune_id', commune).order('created_at', { ascending: false }).limit(300),
      client.from('lieux').select('*').eq('commune_id', commune).order('nom'),
      client.from('missions').select('*').eq('commune_id', commune).eq('active', true).order('created_at', { ascending: false }),
      client.from('reponses_mission').select('mission_id, prenom, reponse'),
      client.from('volontaires').select('*').eq('commune_id', commune).eq('disponible', true).order('updated_at', { ascending: false }),
      client.from('hebergements').select('id, demande_id, hebergeur, personnes, statut, updated_at').eq('commune_id', commune).order('created_at'),
      client.from('zones_danger').select('id, nom, consigne, points').eq('commune_id', commune).eq('active', true).order('created_at'),
      client.from('journal').select('id, action, details, created_at').eq('commune_id', commune).order('id', { ascending: false }).limit(50),
      client.from('communes').select('*').eq('id', commune).maybeSingle(),
      // Absente tant que la migration 0011 n'est pas lancée : le tableau reste utilisable
      client.from('entraides').select('id, demande_id, besoin, aidant, statut, updated_at').eq('commune_id', commune).order('created_at'),
      // Absente tant que la migration 0012 n'est pas lancée
      client.from('zones_risque').select('id, risque, nom, consigne, source, points').eq('commune_id', commune).order('created_at'),
      // Absentes tant que la migration 0017 n'est pas lancée
      client.from('entreprises_convention').select('*').eq('commune_id', commune).order('nom'),
      client.from('benevoles_association').select('*').eq('commune_id', commune).order('nom'),
    ])
    const echec = [crise, demandes, lieux, missions, reponses, volontaires, hebergements, zones, journal].find((r) => r.error)
    if (echec) return null
    const criseActive = crise.data as CriseServeur | null
    return {
      crise: criseActive,
      risques: (communeLue.data as { risques?: string[] } | null)?.risques ?? [],
      hebergementAuto: (communeLue.data as { hebergement_auto?: boolean } | null)?.hebergement_auto ?? true,
      position: (() => {
        const c = communeLue.data as { lat?: number | null; lng?: number | null; rayon_km?: number | null } | null
        return c?.lat != null && c?.lng != null ? { lat: c.lat, lng: c.lng, rayon_km: Number(c.rayon_km ?? 5) } : null
      })(),
      numeroSms: (communeLue.data as { numero_sms?: string } | null)?.numero_sms ?? (serveurLocal ? '' : undefined),
      messagePreparation: messageDeCommune(communeLue.data as Parameters<typeof messageDeCommune>[0]),
      demandes: demandes.data as DemandeServeur[],
      lieux: lieux.data as LieuServeur[],
      missions: missions.data as MissionServeur[],
      reponses: reponses.data as Reponse[],
      zones: zones.data as ZoneServeur[],
      zonesRisque: (zonesRisque.data as ZoneRisqueServeur[] | null) ?? [],
      hebergements: hebergements.data as Hebergement[],
      entraides: (entraides.data as Entraide[] | null) ?? [],
      // Seules comptent les disponibilités données pendant la crise en cours
      volontaires: criseActive ? (volontaires.data as Volontaire[]).filter((v) => v.updated_at >= criseActive.declenchee_a) : [],
      journal: journal.data as Evenement[],
      entreprises: (entreprises.data as Entreprise[] | null) ?? [],
      benevoles: (benevoles.data as Benevole[] | null) ?? [],
    }
  }, [client, commune])

  const charger = useCallback(async () => {
    let lues = await avecReseau(lire)
    if (!lues) return signalerCoupure()
    // Retour du réseau : les gestes en attente partent d'abord, puis on relit le résultat
    // et avant eux les demandes arrivées par un téléphone ou un SMS
    const deposees = await deposerRelayees()
    if ((await viderFile()) || deposees) lues = (await avecReseau(lire)) ?? lues
    signalerRetour()
    definirReference(lignesServeur({ ...lues, demandes: avecRelayees(lues.demandes, relayees()) }, commune))
    setRecues(lues)
    setCopieDu(new Date().toISOString())
    setStockagePlein(!garderCopie(commune, lues))
  }, [lire, commune])

  // Tout changement (habitant ou autre coordinateur) recharge le tableau en direct
  useEffect(() => {
    ouvrirFile(commune)
    ouvrirRelais(commune)
    const copie = lireCopie(commune)
    if (copie) definirReference(lignesServeur(copie, commune))
    // eslint-disable-next-line react/set-state-in-effect
    void charger()
    const filtre = `commune_id=eq.${commune}`
    const canal = client.channel(`mairie-${commune}`)
    for (const table of ['crises', 'demandes', 'lieux', 'missions', 'volontaires', 'hebergements', 'entraides', 'zones_danger', 'zones_risque', 'entreprises_convention', 'benevoles_association']) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table, filter: filtre }, () => void charger())
    }
    canal.on('postgres_changes', { event: '*', schema: 'public', table: 'reponses_mission' }, () => void charger())
    canal.subscribe()
    const minuteur = window.setInterval(() => void charger(), 30000)
    // Retour du réseau : mise à jour immédiate, sans attendre les 30 s
    const enLigne = () => void charger()
    window.addEventListener('online', enLigne)
    return () => {
      void client.removeChannel(canal)
      window.clearInterval(minuteur)
      window.removeEventListener('online', enLigne)
      fermerRelais()
    }
  }, [client, commune, charger])

  // Demande arrivée pendant la coupure : son suivi se compare à ce qui était affiché, comme pour les autres
  useEffect(() => {
    if (recues && lien.recues.length) definirReference(lignesServeur({ ...recues, demandes: avecRelayees(recues.demandes, lien.recues) }, commune))
  }, [recues, lien.recues, commune])

  // Annonce signée pour les téléphones sans Internet : crise, consigne, lieux ouverts, accusés de réception.
  // Avec Internet, ce que les habitants voient déjà ; pendant une coupure, seulement ce que la cellule choisit de faire passer.
  const [diffusion, setDiffusion] = useState<Diffusion | null>(null)
  const crise = recues?.crise ?? null
  const aDiffuser: Diffusion | null = useMemo(() => {
    if (!crise || !donnees) return null
    const [c] = superposer('crises', [crise], reseau.file)
    return { titre: c.titre, consigne: c.consigne, ouverts: donnees.lieux.filter((l) => l.ouvert).map((l) => l.id) }
  }, [crise, donnees, reseau.file])
  useEffect(() => {
    if (!crise || !recues || !lien.cles) return
    const choisie = horsLigne && diffusion ? diffusion : { titre: crise.titre, consigne: crise.consigne, ouverts: recues.lieux.filter((l) => l.ouvert).map((l) => l.id) }
    let annule = false
    void preparerAnnonce({ id: crise.id, titre: choisie.titre, consigne: choisie.consigne, depuis: crise.declenchee_a }, choisie.ouverts, recues.demandes).then((p) => {
      if (!p || annule) return
      annoncerAuTelephone(p)
      if (!horsLigne) void publierAnnonce(p)
    })
    return () => {
      annule = true
    }
  }, [crise, recues, lien.cles, lien.recues, horsLigne, diffusion])

  // Fin de la coupure simulée (démonstration)
  const simulee = useRef(reseau.simulee)
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    if (simulee.current && !reseau.simulee) void charger()
    simulee.current = reseau.simulee
  }, [reseau.simulee, charger])

  // Pendant que le réseau marche, l'ordinateur garde aussi ce qui servira pendant une coupure :
  // réseau d'entraide, bilan, fond de carte de la commune
  const lat = recues?.position?.lat ?? centreCommune[0]
  const lng = recues?.position?.lng ?? centreCommune[1]
  const pret = !!recues && !horsLigne
  // Une crise commence ou se termine : le bilan change, la copie est refaite tout de suite
  const criseId = recues?.crise?.id
  useEffect(() => {
    if (!pret) return
    const garder = () => {
      void prechargerCopies(commune)
      void preparerCles(commune)
    }
    garder()
    if (!serveurLocal) void prechargerCarte([lat, lng])
    const minuteur = window.setInterval(garder, 10 * 60 * 1000)
    return () => window.clearInterval(minuteur)
  }, [pret, commune, lat, lng, criseId])

  // Nouvelle demande : le nombre s'affiche dans l'onglet du navigateur et un son retentit (coupable),
  // pour qu'une demande ne passe pas inaperçue quand l'agent est au téléphone ou sur une autre page
  const [son, setSon] = useState(() => localStorage.getItem('vigipop-mairie-son') !== 'non')
  const dejaVues = useRef<Set<string> | null>(null)
  const nouvelles = donnees?.demandes.filter((d) => d.statut === 'transmise') ?? []
  const cleNouvelles = nouvelles.map((d) => d.id).join(',')
  useEffect(() => {
    const titre = 'VigiPop · Espace mairie'
    document.title = nouvelles.length > 0 ? `(${nouvelles.length}) Nouvelle${nouvelles.length > 1 ? 's' : ''} demande${nouvelles.length > 1 ? 's' : ''} · ${titre}` : titre
    const ids = cleNouvelles ? cleNouvelles.split(',') : []
    if (dejaVues.current && son && ids.some((id) => !dejaVues.current!.has(id))) sonnerie()
    if (donnees) dejaVues.current = new Set([...(dejaVues.current ?? []), ...ids])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleNouvelles, son, !!donnees])
  const basculerSon = () => {
    localStorage.setItem('vigipop-mairie-son', son ? 'non' : 'oui')
    setSon(!son)
    if (!son) sonnerie()
  }

  const location = useLocation()
  const segments = location.pathname.replace(/^\/mairie\/?/, '').split('/')
  const page = (segments[0] || '') as Page
  const sousPage = segments[1] ?? ''
  const centre: [number, number] = donnees?.position ? [donnees.position.lat, donnees.position.lng] : centreCommune

  return (
    <div className="mairie" data-sans-reseau={horsLigne || undefined}>
      <header className="mairie-barre">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="logo-sur-bleu" style={{ display: 'flex' }}>
            <LogoEnLigne hauteur={36} fond="fonce" />
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', borderLeft: '1px solid rgba(255, 255, 255, 0.3)', paddingLeft: 12 }}>
            {/* Le nom vient du compte de la mairie : pas de renommage ici */}
            <strong>{coordinateur.communeNom}</strong>
            <span style={{ fontSize: 13, color: 'var(--bleu-clair)' }}>Espace mairie · {coordinateur.nom}</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* En crise, le bandeau rouge sous l'en-tête le dit déjà */}
          {donnees?.crise ? null : (
            <span className="mairie-etiquette">Veille</span>
          )}
          <button type="button" className="mairie-bouton mairie-bouton--barre" aria-pressed={son} onClick={basculerSon}>
            {son ? 'Son des alertes : activé' : 'Son des alertes : coupé'}
          </button>
          {serveurLocal && (
            <button type="button" className="mairie-bouton mairie-bouton--barre" aria-pressed={reseau.simulee} onClick={() => simulerCoupure(!reseau.simulee)}>
              {reseau.simulee ? 'Rétablir le réseau (démo)' : 'Simuler une coupure (démo)'}
            </button>
          )}
          <BoutonInstaller />
          <button
            type="button"
            className="mairie-bouton"
            onClick={() => void seDeconnecter()}
          >
            Se déconnecter
          </button>
        </div>
      </header>

      {donnees?.crise && (
        <div className="mairie-bandeau-crise" role="status">
          <span className="point" aria-hidden="true" />
          <strong>Crise en cours depuis {heure(donnees.crise.declenchee_a)}</strong>
          <span>{donnees.crise.titre}</span>
        </div>
      )}
      <BandeauReseau relie={lien.lien === 'relie'} copieDu={copieDu} surPage={page === 'sans-reseau'} onReessayer={charger} />

      {!donnees ? (
        <p style={{ padding: 24 }}>
          {horsLigne ? 'Cet ordinateur n’a pas encore de copie des informations de la commune. Elles s’afficheront au retour du réseau.' : 'Chargement…'}
        </p>
      ) : premierPassage && !donnees.crise ? (
        <PremierPassage
          risques={donnees.risques}
          communeId={commune}
          communeNom={coordinateur.communeNom}
          onEnregistre={() => void charger()} onTermine={() => setPremierPassage(false)}
          onPlusTard={() => {
            reporterRisques(commune)
            setPremierPassage(false)
          }}
        />
      ) : anciennesPages[page] ? (
        <Navigate to={anciennesPages[page]} replace />
      ) : page === 'renforts' && (sousPage === 'protection-civile' || sousPage === 'entreprises') ? (
        // Ancienne adresse des fiches, avant leur arrivée dans « Réseau d'entraide »
        <Navigate to={`/mairie/reseau/${sousPage}`} replace />
      ) : !pagesVisibles(donnees).includes(page) ? (
        <Navigate to="/mairie" replace />
      ) : (
        <div className="mairie-cadre">
          <Navigation page={page} donnees={donnees} sansReseau={horsLigne || reseau.file.length > 0} enAttente={reseau.file.length} />
          <main className="mairie-page" aria-labelledby="titre-page">
            <h1 id="titre-page" className="mairie-titre-page">
              {[...pagesMenu(!!donnees.crise, demandeOuverte(donnees)), pageParametres, pageSansReseau].find((p) => p.id === page)?.titre ?? 'Accueil'}
            </h1>
            {descriptionPage(page, !!donnees.crise) && <p className="mairie-description-page">{descriptionPage(page, !!donnees.crise)}</p>}
            {page === '' && (
              <div className="mairie-contenu">
                <div className="mairie-colonne">
                  {donnees.crise && <AFaire donnees={donnees} />}
                  {!donnees.crise && donnees.risques.length === 0 && (
                    <section className="mairie-panneau" style={{ borderColor: 'var(--consigne)', borderWidth: 2 }}>
                      <h2>Rappel : risques de la commune à renseigner</h2>
                      <p style={{ margin: 0, fontSize: 14 }}>
                        Les habitants ne voient aucun risque pour se préparer. Reprenez ceux de votre DICRIM ou demandez-les à la préfecture.
                      </p>
                      <Link to="/mairie/parametres" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
                        Renseigner les risques
                      </Link>
                    </section>
                  )}
                  {!donnees.crise && demandeOuverte(donnees) && (
                    <section className="mairie-panneau" style={{ borderColor: 'var(--urgence)', borderWidth: 2 }}>
                      <h2>Demande d’aide reçue hors crise</h2>
                      <p style={{ margin: 0, fontSize: 14 }}>Un habitant a demandé de l’aide alors qu’aucune crise n’est déclenchée.</p>
                      <Link to="/mairie/renforts" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
                        Voir la demande
                      </Link>
                    </section>
                  )}
                  {donnees.crise && <Compteurs demandes={donnees.demandes} />}
                  {/* Hors crise, la carte de l'accueil sert aussi à tracer ou importer les zones exposées aux risques */}
                  <CarteMairie
                    mode={donnees.crise ? 'crise' : 'risques'}
                    lieux={donnees.lieux}
                    demandes={donnees.crise ? donnees.demandes : []}
                    zones={donnees.zones}
                    zonesRisque={donnees.zonesRisque}
                    risques={donnees.risques}
                    communeId={commune}
                    centre={centre}
                  />
                </div>
                <div className="mairie-colonne">
                  <PanneauCrise crise={donnees.crise} communeId={commune} risques={donnees.risques} />
                  {!donnees.crise && <PrevenirHabitants message={donnees.messagePreparation} communeId={commune} onChange={() => void charger()} />}
                  {!donnees.crise && <Preparation donnees={donnees} communeId={commune} />}
                </div>
              </div>
            )}
            {page === 'renforts' && (
              <PageRenforts
                donnees={donnees}
                communeId={commune}
                communeNom={coordinateur.communeNom}
                coordinateurNom={coordinateur.nom}
                onglet={sousPage}
                onRecharger={() => void charger()}
              />
            )}
            {page === 'reseau' && (
              <OngletsReseau onglet={sousPage} donnees={donnees} communeId={commune} centre={centre} />
            )}
            {page === 'lieux' && (
              <div className="mairie-pile">
                <PanneauLieux lieux={donnees.lieux} communeId={commune} />
              </div>
            )}
            {page === 'parametres' && (
              <div className="mairie-contenu">
                <div className="mairie-colonne">
                  <PanneauRisques risques={donnees.risques} communeId={commune} onEnregistre={() => void charger()} />
                </div>
                <div className="mairie-colonne">
                  <section className="mairie-panneau" aria-labelledby="titre-coupure">
                    <h2 id="titre-coupure">En cas de coupure de réseau</h2>
                    <p className="texte-doux" style={{ margin: 0 }}>
                      Cet ordinateur garde une copie des informations de la commune. Voyez d’avance ce qui marche encore sans réseau.
                    </p>
                    <Link to="/mairie/sans-reseau" className="mairie-bouton" style={{ alignSelf: 'flex-start' }}>
                      Voir ce qui marche sans réseau
                    </Link>
                  </section>
                  <PanneauPosition position={donnees.position ?? null} communeId={commune} communeNom={coordinateur.communeNom} onEnregistre={() => void charger()} />
                  <PanneauOrdinateurs />
                  {/* Réglage technique des notifications : pour l'équipe VigiPop, pas pour l'agent de mairie */}
                  <details className="mairie-panneau">
                    <summary style={{ cursor: 'pointer', fontWeight: 600, minHeight: 44, display: 'flex', alignItems: 'center' }}>
                      Réglage technique (équipe VigiPop seulement)
                    </summary>
                    <PanneauPush />
                  </details>
                </div>
              </div>
            )}
            {page === 'sans-reseau' && (
              <PageSansReseau copieDu={copieDu} stockagePlein={stockagePlein}>
                <PanneauTelephone
                  communeId={commune}
                  numeroSms={donnees.numeroSms}
                  demandes={donnees.demandes}
                  aDiffuser={aDiffuser}
                  diffusee={!!diffusion && JSON.stringify(diffusion) === JSON.stringify(aDiffuser)}
                  onDiffuser={() => setDiffusion(aDiffuser)}
                  onRecue={() => void charger()}
                />
              </PageSansReseau>
            )}
            {page === 'bilan' && (
              <div className="mairie-contenu">
                <div className="mairie-colonne">
                  <PanneauBilan communeId={commune} communeNom={coordinateur.communeNom} />
                </div>
                <div className="mairie-colonne">
                  <PanneauJournal journal={donnees.journal} />
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  )
}

// Menu des pages : une liste simple, avec le nombre de choses qui attendent la cellule.
// L'explication de chaque lien n'est plus écrite dessous (choix de Thomas, 19/12/2026) : elle apparaît dans une
// bulle au survol ou au clavier, et reste lue par les lecteurs d'écran.
function Navigation({ page, donnees, sansReseau, enAttente }: { page: Page; donnees: Donnees; sansReseau: boolean; enAttente: number }) {
  const enCrise = !!donnees.crise
  const [bulle, setBulle] = useState<{ texte: string; top: number; left: number } | null>(null)
  const attente: Partial<Record<Page, number>> = {
    renforts: donnees.demandes.filter((d) => d.statut === 'transmise').length,
    'sans-reseau': enAttente,
  }
  // Bulle placée à droite du lien, hors de la barre (qui défile et couperait une bulle intérieure)
  const montrer = (p: InfoPage) => (e: { currentTarget: HTMLElement }) => {
    if (window.matchMedia('(max-width: 900px)').matches) return
    const r = e.currentTarget.getBoundingClientRect()
    setBulle({ texte: p.sous, top: r.top + r.height / 2, left: r.right + 10 })
  }
  const cacher = () => setBulle(null)
  const lien = (p: InfoPage) => (
    <Link
      key={p.id}
      to={p.id ? `/mairie/${p.id}` : '/mairie'}
      className="mairie-nav-lien"
      aria-current={page === p.id ? 'page' : undefined}
      onMouseEnter={montrer(p)}
      onMouseLeave={cacher}
      onFocus={montrer(p)}
      onBlur={cacher}
      onClick={cacher}
    >
      <span className="mairie-nav-textes">
        <span>{p.titre}</span>
        <span className="sr-only">{` : ${p.sous}`}</span>
      </span>
      {attente[p.id] ? <span className={`mairie-nav-compteur${p.id === 'sans-reseau' ? ' mairie-nav-compteur--attente' : ''}`} aria-label={`${attente[p.id]} ${p.id === 'sans-reseau' ? 'en attente d’envoi' : 'à traiter'}`}>{attente[p.id]}</span> : null}
    </Link>
  )
  // Hors crise, le menu ne montre que les informations de la mairie
  const pages = pagesMenu(enCrise, demandeOuverte(donnees))
  return (
    <nav className="mairie-nav" aria-label="Pages de l'espace mairie">
      <div className="mairie-nav-bloc">{pages.map(lien)}</div>
      <div className="mairie-nav-bloc mairie-nav-bas">
        {sansReseau && lien(pageSansReseau)}
        {lien(pageParametres)}
      </div>
      {bulle && (
        <span className="mairie-bulle" aria-hidden="true" style={{ top: bulle.top, left: bulle.left }}>
          {bulle.texte}
        </span>
      )}
    </nav>
  )
}

// Accueil en crise : ce qui attend une action, du plus urgent au moins urgent, chacun avec son bouton
function AFaire({ donnees }: { donnees: Donnees }) {
  const aTraiter = donnees.demandes.filter((d) => d.statut === 'transmise')
  const prioritaires = aTraiter.filter((d) => priorite(d) < 2).length
  const lieuxOuverts = donnees.lieux.filter((l) => l.ouvert).length
  const benevoles = donnees.benevoles ?? []
  const mobilises = benevoles.filter((b) => b.statut === 'mobilise').length
  const disponibles = benevoles.filter((b) => b.statut === 'disponible').length
  const entreprises = donnees.entreprises ?? []
  const engagees = entreprises.filter((e) => e.statut !== 'disponible').length
  const collectives = donnees.missions.filter((m) => natureMission(m) === 'collective')
  const gestes: { texte: string; detail: string; lien: string; bouton: string; urgent?: boolean }[] = [
    aTraiter.length > 0
      ? {
          texte: `${aTraiter.length} demande${aTraiter.length > 1 ? 's' : ''} à traiter`,
          detail: prioritaires > 0 ? `dont ${prioritaires} prioritaire${prioritaires > 1 ? 's' : ''} (blessé, évacuation, personne fragile)` : 'les plus graves en premier',
          lien: '/mairie/renforts',
          bouton: 'Traiter les demandes',
          urgent: true,
        }
      : { texte: 'Aucune demande en attente', detail: 'les nouvelles arrivent ici en direct', lien: '/mairie/renforts', bouton: 'Voir les demandes' },
    {
      texte: `${lieuxOuverts} lieu${lieuxOuverts > 1 ? 'x' : ''} d'accueil ouvert${lieuxOuverts > 1 ? 's' : ''} sur ${donnees.lieux.length}`,
      detail: 'les habitants voient seulement les lieux ouverts',
      lien: '/mairie/lieux',
      bouton: 'Ouvrir ou fermer un lieu',
    },
    {
      texte: `Aidants : ${donnees.volontaires.length} volontaire${donnees.volontaires.length > 1 ? 's' : ''}, ${disponibles} bénévole${disponibles > 1 ? 's' : ''} de la Protection civile disponible${disponibles > 1 ? 's' : ''}`,
      detail: `${mobilises} bénévole${mobilises > 1 ? 's' : ''} mobilisé${mobilises > 1 ? 's' : ''} · ${engagees} entreprise${engagees > 1 ? 's' : ''} sollicitée${engagees > 1 ? 's' : ''} sur ${entreprises.length}`,
      lien: '/mairie/renforts',
      bouton: 'Trouver qui peut aider',
    },
    {
      texte: collectives.length
        ? `${collectives.length} action${collectives.length > 1 ? 's' : ''} collective${collectives.length > 1 ? 's' : ''} en cours`
        : 'Besoin de bras quelque part ? (sacs de sable, distribution, nettoyage)',
      detail: collectives.length
        ? collectives.map((m) => `${m.titre} : ${donnees.reponses.filter((r) => r.mission_id === m.id && r.reponse === 'acceptee').length}${m.places ? ` sur ${m.places}` : ''}`).join(' · ')
        : 'Une action collective appelle plusieurs volontaires au même endroit',
      lien: '/mairie/renforts/missions',
      bouton: collectives.length ? 'Voir les actions' : 'Lancer une action collective',
    },
  ]
  return (
    <section className="mairie-panneau mairie-panneau--fort" aria-labelledby="titre-a-faire">
      <h2 id="titre-a-faire">À faire maintenant</h2>
      {gestes.map((g) => (
        <div key={g.lien} className="mairie-geste">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ color: 'var(--bleu-nuit)', fontSize: 17 }}>{g.texte}</strong>
            <span className="texte-doux" style={{ fontSize: 14 }}>
              {g.detail}
            </span>
          </div>
          <Link to={g.lien} className={`mairie-bouton${g.urgent ? ' mairie-bouton--urgence' : ''}`} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
            {g.bouton}
          </Link>
        </div>
      ))}
    </section>
  )
}

// Accueil en veille : ce qui doit être prêt avant une crise
function Preparation({ donnees, communeId }: { donnees: Donnees; communeId: string }) {
  // Tous les volontaires inscrits (hors crise, ils ne sont pas « disponibles » : leurs offres attendent une crise)
  const { copie } = useLecture(cleReseau(communeId), () => chargerReseau(communeId))
  const reseau = copie ? copie.valeur.inscrits.length : null
  const points = [
    {
      ok: (reseau ?? 0) >= 10,
      texte: reseau === null ? 'Réseau d’entraide' : `Réseau d’entraide : ${reseau} volontaire${reseau > 1 ? 's' : ''} inscrit${reseau > 1 ? 's' : ''}${reseau < 10 ? ' (visez au moins 10)' : ''}`,
      lien: '/mairie/reseau',
    },
    { ok: donnees.risques.length > 0, texte: 'Risques de la commune renseignés', lien: '/mairie/parametres' },
    { ok: donnees.zonesRisque.length > 0, texte: 'Zones exposées aux risques tracées sur la carte', lien: '/mairie' },
    { ok: donnees.lieux.length > 0, texte: "Lieux d'accueil et de secours enregistrés", lien: '/mairie/lieux' },
    { ok: (donnees.benevoles ?? []).length > 0, texte: 'Bénévoles de la protection civile enregistrés', lien: '/mairie/reseau/protection-civile' },
    { ok: (donnees.entreprises ?? []).length > 0, texte: 'Entreprises conventionnées enregistrées', lien: '/mairie/reseau/entreprises' },
  ]
  return (
    <section className="mairie-panneau" aria-labelledby="titre-preparation">
      <h2 id="titre-preparation">Être prêt avant la crise</h2>
      {points.map((p) => (
        <Link key={p.texte} to={p.lien} className="mairie-geste" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span>
            <span aria-hidden="true" style={{ marginRight: 8, fontWeight: 600, color: p.ok ? 'var(--bleu)' : 'var(--urgence-fonce)' }}>
              {p.ok ? '✓' : '!'}
            </span>
            {p.texte}
            <span className="sr-only">{p.ok ? ' : fait' : ' : à faire'}</span>
          </span>
          <span className="texte-doux" style={{ fontSize: 13 }}>
            {p.ok ? 'Voir' : 'Compléter'}
          </span>
        </Link>
      ))}
    </section>
  )
}

function Compteurs({ demandes }: { demandes: DemandeServeur[] }) {
  const ouvertes = demandes.filter((d) => d.statut !== 'close')
  const personnes = ouvertes.reduce((n, d) => n + d.personnes, 0)
  const items = [
    ['À traiter', demandes.filter((d) => d.statut === 'transmise').length],
    ['Prises en charge', demandes.filter((d) => d.statut === 'prise_en_charge').length],
    ['Personnes concernées', personnes],
    ['Vulnérables', ouvertes.filter((d) => d.personne_vulnerable).length],
  ] as const
  return (
    <section className="mairie-compteurs" aria-label="Synthèse">
      {items.map(([libelle, valeur]) => (
        <div key={libelle} className="mairie-compteur">
          <strong>{valeur}</strong>
          <span className="texte-doux">{libelle}</span>
        </div>
      ))}
    </section>
  )
}

type Filtre = 'a-traiter' | 'en-cours' | 'terminees'

// Demandes terminées : celles de la crise en cours, ou des dernières 48 h hors crise.
// À la fin d'une crise, le serveur clôt les demandes encore ouvertes (migration 0010).
function Demandes({ donnees, communeId, communeNom, coordinateurNom }: { donnees: Donnees; communeId: string; communeNom: string; coordinateurNom: string }) {
  const { file, horsLigne } = useReseau()
  const demandes = donnees.demandes
  const depuis = donnees.crise?.declenchee_a ?? null
  const [filtre, setFiltre] = useState<Filtre>('a-traiter')
  // Type d'aide choisi (vide : tous)
  const [type, setType] = useState('')
  // Fiche « Qui peut aider ? » ouverte sous une demande : on organise l'aide sans changer de page
  const [aideOuverte, setAideOuverte] = useState<string | null>(null)
  const [organisation, setOrganisation] = useState<{ id: string; texte: string } | null>(null)
  const [ouverture] = useState(() => Date.now())
  // Heure qui avance toute seule : « en attente depuis 12 min » reste juste
  const [maintenant, setMaintenant] = useState(() => Date.now())
  useEffect(() => {
    const minuteur = window.setInterval(() => setMaintenant(Date.now()), 30000)
    return () => window.clearInterval(minuteur)
  }, [])
  // Demandes sur lesquelles on vient d'agir : elles restent sous les yeux, avec leur nouvelle étape,
  // au lieu de disparaître de la liste (sinon on croit que rien ne s'est passé)
  const [gardees, setGardees] = useState<string[]>([])
  // Ce qui vient de se passer, dit en clair après chaque geste (ou l'échec)
  const [retour, setRetour] = useState<{ texte: string; erreur?: boolean; etape?: Filtre } | null>(null)
  const { recues: lienRecues } = useLien()
  // Demande dont on confirme la clôture
  const [aClore, setAClore] = useState<string | null>(null)
  const changerEtape = (f: Filtre) => {
    setFiltre(f)
    setGardees([])
    setRetour(null)
  }
  const limite = depuis ?? new Date(ouverture - 48 * 3600 * 1000).toISOString()
  const etapeDe = (d: DemandeServeur): Filtre => (d.statut === 'transmise' ? 'a-traiter' : d.statut === 'prise_en_charge' ? 'en-cours' : 'terminees')
  const dEtape = demandes.filter(
    (d) =>
      gardees.includes(d.id) ||
      (filtre === 'a-traiter'
        ? d.statut === 'transmise'
        : filtre === 'en-cours'
          ? d.statut === 'prise_en_charge'
          : ['aide_organisee', 'close'].includes(d.statut) && d.updated_at >= limite),
  )
  const typeActif = typesAide.find((t) => t.id === type)
  const visibles = dEtape
    .filter((d) => !typeActif || typeActif.concerne(d))
    .sort((a, b) => priorite(a) - priorite(b) || a.created_at.localeCompare(b.created_at))

  // Après chaque geste : la demande reste visible et une phrase dit ce qui a changé, pour la mairie et pour l'habitant
  const garder = (d: DemandeServeur) => setGardees((g) => (g.includes(d.id) ? g : [...g, d.id]))
  const annoncer = (d: DemandeServeur, statut: StatutDemande, r: Resultat) => {
    if (r.erreur) {
      setRetour({ texte: `${d.reference} : le changement n'a pas été enregistré. Vérifiez la connexion et réessayez.`, erreur: true })
      return
    }
    garder(d)
    const etape = etapeDe({ ...d, statut })
    if (r.differe)
      return setRetour({
        texte: `${d.reference} : « ${libelleStatut[statut]} » sur cet ordinateur. L’habitant ne le voit pas encore. ${r.relire ? 'Vous relirez le message avant son envoi, au retour du réseau.' : 'Envoi automatique au retour du réseau.'}`,
        etape: etape === filtre ? undefined : etape,
      })
    setRetour({
      texte: {
        transmise: `${d.reference} est de nouveau dans « 1. Nouvelles ».`,
        prise_en_charge: `${d.reference} est passée « En cours », suivie par ${coordinateurNom}. L'habitant voit que la mairie s'occupe de sa demande.`,
        aide_organisee: `${d.reference} : le message est envoyé. L'habitant le lit dans son app, la demande est rangée dans « 3. Terminées ».`,
        close: `${d.reference} est close et rangée dans « 3. Terminées ». « Rouvrir » la remet en cours si besoin.`,
      }[statut],
      etape: etape === filtre ? undefined : etape,
    })
  }
  const changerStatut = async (d: DemandeServeur, statut: StatutDemande) => {
    annoncer(d, statut, await envoyer({ table: 'demandes', type: 'update', cible: d.id, valeur: { statut }, libelle: `${d.reference} : « ${libelleStatut[statut]} »` }))
  }
  // Plus de bouton « Prendre en charge » : la demande passe « en cours » dès que la cellule agit
  // (appel, aidant proposé, bénévole mobilisé, entreprise sollicitée), avec le nom de qui s'en occupe.
  // Au premier geste, les besoins qui passent par une mission (eau, médicaments) en reçoivent une, envoyée aux volontaires
  const agir = (d: DemandeServeur) => {
    if (d.statut === 'transmise' && donnees.crise)
      for (const b of besoinsAvecMission(d)) void creerMissionDemande(d, b, donnees.missions, communeId, coordinateurNom)
    if (d.statut === 'transmise' || !d.suivie_par) {
      const statut = d.statut === 'transmise' ? 'prise_en_charge' : d.statut
      void suivre(d, statut).then((r) => (d.statut === 'transmise' ? annoncer(d, statut, r) : undefined))
    }
  }
  // Un message rédigé pour l'habitant pendant une coupure est relu avant de partir : « à 15 h » n'a plus de sens à 18 h
  const suivre = (d: DemandeServeur, statut: StatutDemande, extra: Record<string, string> = {}, relire = false) =>
    envoyer({
      table: 'demandes',
      type: 'update',
      cible: d.id,
      valeur: { statut, suivie_par: coordinateurNom, ...extra },
      // Colonne « suivie_par » absente tant que la migration 0020 n'est pas lancée : le statut change quand même
      repli: ['suivie_par'],
      libelle: `${d.reference} : « ${libelleStatut[statut]} »`,
      relire,
    })

  // « Aide organisée » : la mairie dit à l'habitant ce qui est prévu ; il le lit dans l'app
  const organiser = async (e: FormEvent) => {
    e.preventDefault()
    if (!organisation || organisation.texte.trim().length < 3) return
    const d = demandes.find((x) => x.id === organisation.id)
    if (!d) return
    const r = await suivre(d, 'aide_organisee', { reponse_mairie: organisation.texte.trim() }, true)
    annoncer(d, 'aide_organisee', r)
    if (!r.erreur) setOrganisation(null)
  }

  // Clôture : on dit pourquoi, et la raison est envoyée à l'habitant (sauf doublon)
  const clore = async (d: DemandeServeur, motif: (typeof motifsCloture)[number]) => {
    const r = await suivre(d, 'close', motif.message ? { reponse_mairie: motif.message } : {})
    setAClore(null)
    annoncer(d, 'close', r)
  }

  return (
    <section className="mairie-panneau" aria-labelledby="titre-demandes">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="titre-demandes">Demandes d'aide</h2>
      </div>
      <div className="mairie-etapes" role="group" aria-label="Étapes de traitement des demandes">
        {(
          [
            ['a-traiter', '1. Nouvelles', demandes.filter((d) => d.statut === 'transmise').length],
            ['en-cours', '2. En cours', demandes.filter((d) => d.statut === 'prise_en_charge').length],
            ['terminees', '3. Terminées', demandes.filter((d) => ['aide_organisee', 'close'].includes(d.statut) && d.updated_at >= limite).length],
          ] as const
        ).map(([id, libelle, nombre]) => (
          <button key={id} type="button" className="mairie-etape" aria-pressed={filtre === id} onClick={() => changerEtape(id)}>
            <strong>{nombre}</strong>
            <span>{libelle}</span>
          </button>
        ))}
      </div>
      <p className="mairie-consigne-etape">
        {filtre === 'a-traiter'
          ? 'Les plus graves en haut. Appelez la personne ou ouvrez « Qui peut aider ? » : la demande passe en cours à votre nom.'
          : filtre === 'en-cours'
            ? 'Quand l’aide est prête, cliquez sur « Dire à l’habitant ce qui est prévu ».'
            : 'L’habitant sait ce qui est prévu, ou la demande est close. « Rouvrir » si la situation change.'}
      </p>
      {retour && (
        <div role={retour.erreur ? 'alert' : 'status'} className={`mairie-retour${retour.erreur ? ' mairie-retour--erreur' : ''}`}>
          <span>{retour.erreur ? '' : '✓ '}{retour.texte}</span>
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {retour.etape && (
              <button type="button" className="mairie-bouton" onClick={() => changerEtape(retour.etape!)}>
                Voir dans « {{ 'a-traiter': '1. Nouvelles', 'en-cours': '2. En cours', terminees: '3. Terminées' }[retour.etape]} »
              </button>
            )}
            <button type="button" className="mairie-bouton" onClick={() => setRetour(null)} aria-label="Fermer ce message">
              OK
            </button>
          </span>
        </div>
      )}

      <div className="mairie-types" role="group" aria-label="Type d'aide demandée">
        <span className="mairie-types-titre">Type d'aide demandée</span>
        <button type="button" className="mairie-type-filtre" aria-pressed={type === ''} onClick={() => setType('')}>
          Toutes ({dEtape.length})
        </button>
        {typesAide.map((t) => {
          const n = dEtape.filter(t.concerne).length
          return (
            <button
              key={t.id}
              type="button"
              className={`mairie-type-filtre mairie-type--${t.id}`}
              aria-pressed={type === t.id}
              disabled={n === 0 && type !== t.id}
              onClick={() => setType(type === t.id ? '' : t.id)}
            >
              {t.libelle} ({n})
            </button>
          )
        })}
      </div>

      {visibles.length === 0 && <p className="texte-doux">Aucune demande {typeActif ? `« ${typeActif.libelle} » ` : ''}dans cette étape.</p>}

      {visibles.map((d) => {
        const urgent = d.situation === 'blesse' || d.situation === 'evac'
        const coords = d.position.match(/^\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$/)
        return (
          <article key={d.id} className="mairie-demande" style={{ borderLeftColor: urgent ? 'var(--urgence)' : 'var(--bleu)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 16 }}>
                {situations.find((s) => s.id === d.situation)?.label ?? d.situation}
              </strong>
              <span className="texte-doux">
                {d.reference} · reçue à {heure(d.created_at)}
                {d.statut === 'transmise' && (
                  <strong className={attenteLongue(d, maintenant) ? 'mairie-attente mairie-attente--longue' : 'mairie-attente'}> · en attente depuis {attente(d.created_at, maintenant)}</strong>
                )}
              </span>
            </div>
            {urgent && d.statut !== 'close' && (
              <div className="mairie-secours" role="note">
                <strong>Blessé ou évacuation : les secours d’abord.</strong>
                <span>Vérifiez que les secours sont prévenus. Sinon, appelez-les en donnant l’adresse et le numéro de l’habitant.</span>
                <a href="tel:112" className="mairie-bouton mairie-bouton--danger" onClick={() => agir(d)}>
                  Appeler le 112
                </a>
              </div>
            )}
            <ol className="mairie-progression" aria-label={`Étape de la demande ${d.reference}`}>
              {etapesDemande.map((e, i) => {
                const rang = etapesDemande.findIndex((x) => x.statuts.includes(d.statut))
                return (
                  <li key={e.libelle} className={i < rang ? 'fait' : i === rang ? 'actuelle' : ''} aria-current={i === rang ? 'step' : undefined}>
                    {e.libelle}
                  </li>
                )
              })}
            </ol>
            <p className="mairie-progression-detail">
              {d.suivie_par && d.statut !== 'transmise' ? `Suivie par ${d.suivie_par}. ` : ''}
              {lienRecues.some((r) => r.demande.id === d.id && !r.deposee)
                ? 'Arrivée sans Internet : appelez l’habitant si vous le pouvez, il ne voit pas encore votre suivi.'
                : file.some((g) => g.table === 'demandes' && g.cible === d.id)
                  ? null
                  : ceQueVoitLHabitant[d.statut]}
            </p>
            <EnAttente table="demandes" cible={d.id} texte={(g) => `Pas encore envoyé. ${ceQueVoitLHabitant[(g.avant?.statut as StatutDemande | undefined) ?? 'transmise'].replace('voit', 'voit toujours')}`} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {urgent && <span className="mairie-etiquette mairie-etiquette--urgent">Prioritaire</span>}
              {d.personne_vulnerable && <span className="mairie-etiquette mairie-etiquette--urgent">Personne vulnérable</span>}
              {d.source === 'sms' && <span className="mairie-etiquette">Reçue par SMS</span>}
              {d.source === 'relais' && <span className="mairie-etiquette">Reçue par des téléphones voisins</span>}
              <span className="mairie-etiquette">
                {d.personnes} personne{d.personnes > 1 ? 's' : ''}
              </span>
            </div>
            <div className="mairie-types-demande" aria-label="Aide demandée">
              {typesDe(d).length === 0 ? (
                <span className="texte-doux" style={{ fontSize: 14 }}>Aucune aide précise demandée : appelez pour savoir.</span>
              ) : (
                typesDe(d).map((t) => (
                  <span key={t.id} className={`mairie-type mairie-type--${t.id}`}>
                    {t.libelle}
                  </span>
                ))
              )}
            </div>
            {d.besoins.includes('materiel') && (
              <div style={{ fontSize: 14 }}>
                {d.materiels?.length ? (
                  <>
                    Matériel demandé : <strong>{d.materiels.join(', ')}</strong>
                  </>
                ) : (
                  'Matériel non précisé : appelez pour savoir lequel. Aucun volontaire n’est sollicité d’ici là.'
                )}
              </div>
            )}
            {d.message_sms && (
              <blockquote style={{ fontSize: 14, background: 'var(--bleu-voile)', borderRadius: 8, padding: '8px 10px', whiteSpace: 'pre-line' }}>
                <span className="texte-doux">SMS reçu :</span> {d.message_sms}
              </blockquote>
            )}
            <div style={{ fontSize: 14 }}>
              {coords ? <AdresseProche lat={Number(coords[1])} lng={Number(coords[2])} /> : <>Adresse donnée : {d.position}</>}
            </div>
            <div style={{ fontSize: 14 }}>
              Contact :{' '}
              {d.telephone ? (
                <>
                  {[d.prenom, d.nom].filter(Boolean).join(' ') || 'Sans nom'} ·{' '}
                  <a href={`tel:${d.telephone.replace(/[\s.-]/g, '')}`} style={{ fontWeight: 600 }} onClick={() => agir(d)}>
                    Appeler le {d.telephone}
                  </a>
                </>
              ) : (
                <span className="texte-doux">{d.prenom || d.nom ? `${[d.prenom, d.nom].filter(Boolean).join(' ')} · ` : ''}aucun numéro laissé</span>
              )}
            </div>
            {d.reponse_mairie && (
              <div style={{ fontSize: 14, background: 'var(--bleu-voile)', borderRadius: 8, padding: '8px 10px' }}>
                <strong>{file.some((g) => g.table === 'demandes' && g.cible === d.id && 'reponse_mairie' in g.valeur) ? 'Message pas encore envoyé :' : "Message envoyé à l'habitant :"}</strong> {d.reponse_mairie}
              </div>
            )}
            {organisation?.id === d.id ? (
              <form onSubmit={(e) => void organiser(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
                  {horsLigne ? 'Ce qui est prévu (à relire avant l’envoi, au retour du réseau)' : "Ce qui est prévu (envoyé à l'habitant)"}
                  <textarea
                    className="mairie-champ"
                    value={organisation.texte}
                    maxLength={300}
                    autoFocus
                    placeholder="Ex. : un volontaire passe vous chercher à 15 h avec un véhicule. Restez joignable."
                    onChange={(e) => setOrganisation({ id: d.id, texte: e.target.value })}
                  />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={organisation.texte.trim().length < 3}>
                    {horsLigne ? 'Préparer le message' : "Envoyer à l'habitant"}
                  </button>
                  <button type="button" className="mairie-bouton" onClick={() => setOrganisation(null)}>
                    Annuler
                  </button>
                </div>
              </form>
            ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {d.statut !== 'close' && d.statut !== 'aide_organisee' && (
                <button type="button" className="mairie-bouton mairie-bouton--principal" aria-expanded={aideOuverte === d.id} onClick={() => setAideOuverte(aideOuverte === d.id ? null : d.id)}>
                  {aideOuverte === d.id ? 'Fermer « Qui peut aider ? »' : 'Qui peut aider ?'}
                </button>
              )}
              {(d.statut === 'transmise' || d.statut === 'prise_en_charge') && (
                <button type="button" className="mairie-bouton" data-reseau="differe" onClick={() => setOrganisation({ id: d.id, texte: d.reponse_mairie ?? '' })}>
                  Dire à l'habitant ce qui est prévu
                </button>
              )}
              {d.statut !== 'close' && (
                <button type="button" className="mairie-bouton" data-reseau="differe" aria-expanded={aClore === d.id} onClick={() => setAClore(aClore === d.id ? null : d.id)}>
                  Clore…
                </button>
              )}
              {d.statut === 'aide_organisee' && (
                <button type="button" className="mairie-bouton" data-reseau="differe" onClick={() => setOrganisation({ id: d.id, texte: d.reponse_mairie ?? '' })}>
                  Modifier le message
                </button>
              )}
              {d.statut === 'close' && (
                <button type="button" className="mairie-bouton" data-reseau="differe" onClick={() => void changerStatut(d, 'transmise')}>
                  Rouvrir
                </button>
              )}
            </div>
            )}
            {aClore === d.id && d.statut !== 'close' && (
              <div className="mairie-clore" role="group" aria-label={`Clore la demande ${d.reference}`}>
                <strong>Pourquoi clore {d.reference} ?</strong>
                <span className="texte-doux">La demande quitte la liste des demandes à traiter. Vous pourrez la rouvrir.</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {motifsCloture.map((m) => (
                    <button key={m.libelle} type="button" className="mairie-bouton" onClick={() => void clore(d, m)}>
                      {m.libelle}
                    </button>
                  ))}
                  <button type="button" className="mairie-bouton mairie-bouton--discret" onClick={() => setAClore(null)}>
                    Annuler
                  </button>
                </div>
              </div>
            )}
            {aideOuverte === d.id && d.statut !== 'close' && <AideDemande demande={d} donnees={donnees} communeId={communeId} coordinateurNom={coordinateurNom} onAgir={() => agir(d)} />}
          </article>
        )
      })}
      {/* Imprimer et exporter : utiles, mais après les demandes, pour que la première demande soit visible tout de suite */}
      <ActionsListe demandes={demandes} communeNom={communeNom} />
    </section>
  )
}

// Position GPS d'une demande : l'adresse la plus proche, lisible et à dicter aux secours, plus le lien vers la carte
// Adresse déjà trouvée : gardée sur l'ordinateur, lisible pendant une coupure
async function adresseGardee(lat: number, lng: number) {
  const cle = `${lat.toFixed(5)},${lng.toFixed(5)}`
  const gardees = () => lireCache<Record<string, string>>('adresses')?.valeur ?? {}
  const connue = gardees()[cle]
  if (connue) return connue
  const trouvee = await adresseProche(lat, lng)
  if (trouvee) ecrireCache('adresses', { ...gardees(), [cle]: trouvee })
  return trouvee
}

function AdresseProche({ lat, lng }: { lat: number; lng: number }) {
  const { horsLigne } = useReseau()
  const [adresse, setAdresse] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let annule = false
    void adresseGardee(lat, lng).then((a) => {
      if (!annule) setAdresse(a)
    })
    return () => {
      annule = true
    }
  }, [lat, lng, horsLigne])
  const carte = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
  return (
    <>
      {adresse ? (
        <>
          Adresse la plus proche : <strong>{adresse}</strong> (d’après le GPS du téléphone) ·{' '}
        </>
      ) : (
        <>Position GPS : {adresse === undefined ? 'recherche de l’adresse…' : `${lat}, ${lng}`} · </>
      )}
      {horsLigne || dansRivebelle(lat, lng) ? (
        <Link to="/mairie">repère sur la carte de l’Accueil</Link>
      ) : (
        <a href={carte} target="_blank" rel="noreferrer">
          voir sur la carte
        </a>
      )}
    </>
  )
}

// Ce que chaque volontaire fait déjà (hébergement, transport, matériel), pour la liste des aidants
function engagementsDe(donnees: Donnees): Engagement[] {
  const ref = (id: string) => donnees.demandes.find((d) => d.id === id)?.reference ?? ''
  return [
    ...donnees.hebergements.filter(actif).map((h) => ({ aidant: h.hebergeur, reference: ref(h.demande_id), libelle: h.statut === 'acceptee' ? 'Héberge' : 'Sollicité pour' })),
    ...donnees.entraides
      .filter((e) => e.statut === 'proposee' || e.statut === 'acceptee')
      .map((e) => ({ aidant: e.aidant, reference: ref(e.demande_id), libelle: e.statut === 'acceptee' ? (e.besoin === 'transport' ? 'Transporte' : 'Prête du matériel à') : 'Sollicité pour' })),
  ]
}

// Sous une demande : pour chacun de ses besoins, ce qui est déjà proposé et qui d'autre peut aider
// Missions d'une demande : celles créées pour elle (migration 0021), ou à défaut celles qui citent sa référence
const missionsDe = (d: DemandeServeur, missions: MissionServeur[]) =>
  missions.filter((m) => (m.demande_id ? m.demande_id === d.id : m.titre.endsWith(`· ${d.reference}`)))

// Besoins d'une demande qui passent par une mission (eau, médicaments). Transport et matériel sont proposés
// automatiquement à un volontaire, l'hébergement a sa mise en relation, les blessés relèvent du 112.
const besoinsAvecMission = (d: DemandeServeur) => d.besoins.filter((b) => correspondances[b]?.mission)

// Crée la mission d'un besoin de la demande, si elle n'existe pas déjà. L'adresse de l'habitant n'y figure pas :
// la mission part à plusieurs volontaires, la cellule donne l'adresse à celui qui accepte.
async function creerMissionDemande(d: DemandeServeur, besoin: string, missions: MissionServeur[], communeId: string, coordinateurNom: string): Promise<Resultat> {
  const modele = correspondances[besoin]?.mission
  if (!modele || missionsDe(d, missions).some((m) => m.categorie === modele.categorie && m.titre.startsWith(modele.titre))) return { erreur: false, differe: false, relire: false }
  const mission = {
    commune_id: communeId,
    titre: `${modele.titre} · ${d.reference}`,
    rendez_vous: 'Dès que possible',
    duree: '',
    lieu: lieuCellule,
    coordinateur: coordinateurNom,
    categorie: modele.categorie,
    ressource: libelleRessource(modele.categorie),
    equipe: '1 volontaire',
    consignes: `Pour ${d.personnes} personne${d.personnes > 1 ? 's' : ''} (demande ${d.reference}). Quand vous acceptez, la cellule de crise vous appelle avec l'adresse. N'entrez jamais dans une zone inondée.`,
  }
  // Pendant une coupure, elle attend d'être relue : elle préviendrait des volontaires des heures plus tard
  return envoyer({ table: 'missions', type: 'insert', valeur: { ...mission, demande_id: d.id }, repli: ['demande_id'], libelle: `Mission aux volontaires : ${mission.titre}`, relire: true })
}

function AideDemande({ demande, donnees, communeId, coordinateurNom, onAgir }: { demande: DemandeServeur; donnees: Donnees; communeId: string; coordinateurNom: string; onAgir: () => void }) {
  // Blessé ou évacuation : les secouristes d'abord ; sans besoin coché, eux seuls
  const urgent = demande.situation === 'blesse' || demande.situation === 'evac'
  const coches = [...(demande.situation === 'bloque' ? ['bloque'] : []), ...demande.besoins.filter((b) => correspondances[b])]
  const besoins = urgent || coches.length === 0 ? ['secours', ...coches] : coches
  const [besoin, setBesoin] = useState(besoins[0])
  const [message, setMessage] = useState('')
  const enCrise = !!donnees.crise
  const position = coordonneesDemande(demande)
  const engagements = engagementsDe(donnees)
  const c = correspondances[besoin]
  const entraide = (besoin === 'transport' || besoin === 'materiel')
    ? donnees.entraides.find((e) => e.demande_id === demande.id && e.besoin === besoin && (e.statut === 'proposee' || e.statut === 'acceptee'))
    : undefined
  const materiels = besoin === 'materiel' ? (demande.materiels ?? []) : []
  const nomVolontaire = (id: string) => {
    const v = donnees.volontaires.find((x) => x.auteur === id)
    return v ? [v.prenom, v.nom].filter(Boolean).join(' ') || 'un volontaire' : 'un volontaire'
  }
  const relancer = async () => {
    onAgir()
    const { error } = await serveur!.rpc('relancer_entraides', { p_demande: demande.id })
    setMessage(error ? 'Échec de la relance.' : 'Recherche relancée : le volontaire le plus proche est sollicité.')
  }
  const proposer = async (v: Volontaire) => {
    onAgir()
    const { error } = await serveur!.from('entraides').insert({ commune_id: communeId, demande_id: demande.id, besoin, aidant: v.auteur })
    setMessage(error ? 'Échec : une sollicitation est peut-être déjà en cours.' : `${nomVolontaire(v.auteur)} est sollicité dans son app.`)
  }
  const mission = c?.mission ? missionsDe(demande, donnees.missions).find((m) => m.categorie === c.mission!.categorie && m.titre.startsWith(c.mission!.titre)) : undefined
  const { file, horsLigne } = useReseau()
  const missionEnAttente = !!mission && file.some((g) => g.table === 'missions' && g.type === 'insert' && g.cible === mission.id)
  const acceptes = mission ? donnees.reponses.filter((r) => r.mission_id === mission.id && r.reponse === 'acceptee') : []
  const concernes = mission ? donnees.volontaires.filter((v) => v.ressources.includes(mission.categorie)).length : 0
  const candidatsEntraide = (besoin === 'transport' || besoin === 'materiel') && !entraide
    ? (besoin === 'materiel' ? aidantsPourMateriel(materiels, donnees.volontaires, [], []) : aidantsPour(besoin, donnees.volontaires, [], [])).volontaires.filter((v) => !donnees.entraides.some((e) => e.demande_id === demande.id && e.besoin === besoin && e.aidant === v.auteur))
    : []
  // Sollicitation automatique du matériel : seulement ceux qui ont déclaré ce qui est demandé
  const autoPossible = besoin === 'transport' ? candidatsEntraide.length > 0 : candidatsEntraide.some((v) => materielsCommuns(materiels, precisionsDe(v, 'materiel')).length > 0)
  const aideAcceptee = entraide?.statut === 'acceptee' ? donnees.volontaires.find((v) => v.auteur === entraide.aidant) : undefined
  const manquants = aideAcceptee && materiels.length > 0 ? materiels.filter((m) => !materielsCommuns([m], precisionsDe(aideAcceptee, 'materiel')).length) : []

  return (
    <div className="mairie-aide-demande" aria-label={`Qui peut aider pour ${demande.reference}`}>
      {besoins.length > 1 && (
        <div className="mairie-onglets" role="group" aria-label="Besoin">
          {besoins.map((b) => (
            <button key={b} type="button" className="mairie-bouton" aria-pressed={besoin === b} onClick={() => setBesoin(b)}>
              {libelleBesoin(b)}
            </button>
          ))}
        </div>
      )}
      {besoin === 'heb' && (
        <>
          <strong style={{ fontSize: 14 }}>Foyers volontaires</strong>
          <HebergementDemande demande={demande} volontaires={donnees.volontaires} hebergements={donnees.hebergements} communeId={communeId} onAgir={onAgir} />
        </>
      )}
      {(besoin === 'transport' || besoin === 'materiel') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
          <span>
            <strong>Proposé automatiquement :</strong>{' '}
            {entraide
              ? entraide.statut === 'acceptee'
                ? `✓ accepté par ${nomVolontaire(entraide.aidant)}`
                : `demandé à ${nomVolontaire(entraide.aidant)}, réponse attendue`
              : besoin === 'materiel' && materiels.length === 0
                ? 'non, l’habitant n’a pas dit quel matériel. Appelez-le, puis choisissez un volontaire.'
                : besoin === 'materiel' && !autoPossible
                  ? `personne de disponible n’a déclaré : ${materiels.join(', ')}. Voyez ci-dessous qui appeler.`
                  : 'aucun volontaire sollicité pour le moment'}
          </span>
          {manquants.length > 0 && <span>Il reste à trouver : <strong>{manquants.join(', ')}</strong></span>}
          {horsLigne && !entraide && candidatsEntraide.length > 0 && <SansReseauAppelez />}
          {!entraide && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {autoPossible && (
                <button type="button" className="mairie-bouton mairie-bouton--principal" data-reseau="bloque" disabled={horsLigne} onClick={() => void relancer()}>
                  Proposer au plus proche
                </button>
              )}
              {candidatsEntraide.length > 0 && !horsLigne && (
                <select className="mairie-champ" aria-label="Choisir un volontaire" value="" onChange={(e) => {
                  const v = candidatsEntraide.find((x) => x.auteur === e.target.value)
                  if (v) void proposer(v)
                }} style={{ maxWidth: 240 }}>
                  <option value="">Choisir un volontaire…</option>
                  {candidatsEntraide.map((v) => (
                    <option key={v.auteur} value={v.auteur}>
                      {nomVolontaire(v.auteur)}
                      {besoin === 'materiel' && precisionsDe(v, 'materiel').length > 0 ? ` : ${precisionsDe(v, 'materiel').join(', ')}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}
      {c?.mission && enCrise && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
          {mission ? (
            <>
              <span>
                <strong>{missionEnAttente ? 'Mission à envoyer au retour du réseau :' : 'Mission envoyée :'}</strong> {mission.titre} · {missionEnAttente ? 'les volontaires ne sont pas prévenus, appelez-les' : acceptes.length > 0 ? `✓ acceptée par ${acceptes.map((r) => r.prenom || 'un volontaire').join(', ')}` : `${concernes} volontaire${concernes > 1 ? 's' : ''} prévenu${concernes > 1 ? 's' : ''} dans l'app, réponse attendue`}
              </span>
              {acceptes.length > 0 && <span className="texte-doux">Appelez le volontaire pour lui donner l'adresse de l'habitant.</span>}
              <RenfortsMission mission={mission} benevoles={donnees.benevoles ?? []} onAgir={onAgir} />
            </>
          ) : (
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              Une mission « {c.mission.titre} » part dès que vous vous occupez de la demande.
              <button
                type="button"
                className="mairie-bouton mairie-bouton--principal"
                onClick={async () => {
                  onAgir()
                  if (demande.statut !== 'transmise') {
                    const r = await creerMissionDemande(demande, besoin, donnees.missions, communeId, coordinateurNom)
                    setMessage(phrase(r, "Échec : la mission n'a pas été créée.", 'Mission envoyée aux volontaires.'))
                  }
                }}
              >
                Créer la mission maintenant
              </button>
            </span>
          )}
        </div>
      )}
      {!(mission && aidantsPour(besoin, [], [], donnees.entreprises ?? []).entreprises.length === 0) && (
        <QuiPeutAider
          key={besoin}
          seulementMateriel={!!mission}
          compact
          besoin={besoin}
          materiels={materiels}
          position={position}
          volontaires={donnees.volontaires}
          benevoles={donnees.benevoles ?? []}
          entreprises={donnees.entreprises ?? []}
          engagements={engagements}
          enCrise={enCrise}
          sansVolontaires={besoin === 'heb'}
          onAgir={onAgir}
          titre={besoin === 'heb' ? 'Aussi en renfort' : besoin === 'secours' ? 'En renfort des secours, une fois prévenus' : mission ? 'Matériel des entreprises conventionnées' : `Qui peut aider · ${libelleBesoin(besoin)}`}
        />
      )}
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </div>
  )
}

// Demander à un volontaire passe par son app : sans réseau, il reste le téléphone
function SansReseauAppelez() {
  return <span className="mairie-manque">Sans réseau, VigiPop ne peut pas prévenir le volontaire. Appelez-le : son numéro est dans la liste.</span>
}

function PanneauCrise({ crise, communeId, risques }: { crise: CriseServeur | null; communeId: string; risques: string[] }) {
  const [titre, setTitre] = useState(crise?.titre ?? '')
  const [consigne, setConsigne] = useState(crise?.consigne ?? '')
  const [confirme, setConfirme] = useState(false)
  const [message, setMessage] = useState('')
  const { horsLigne } = useReseau()

  const declencher = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirme || horsLigne) return
    const { error } = await serveur!.from('crises').insert({ commune_id: communeId, titre: titre.trim(), consigne: consigne.trim() })
    setMessage(error ? "Échec du déclenchement : vérifiez la connexion." : '')
    setConfirme(false)
  }

  const modifier = async () => {
    if (!crise) return
    const r = await envoyer({ table: 'crises', type: 'update', cible: crise.id, valeur: { titre: titre.trim(), consigne: consigne.trim() }, libelle: `Consigne aux habitants : ${titre.trim()}`, relire: true })
    setMessage(r.differe ? 'Préparée sur cet ordinateur : les habitants ne la voient pas. Vous la relirez avant l’envoi, au retour du réseau.' : phrase(r, 'Échec de la modification.', 'Consigne mise à jour chez les habitants.'))
  }

  const terminer = async () => {
    if (!crise || !window.confirm(
        "Terminer la crise ? Les habitants repasseront en mode veille. Les demandes encore ouvertes seront closes et chaque habitant concerné sera invité à mettre à jour sa situation s'il a encore besoin d'aide.",
      )) return
    const { error } = await serveur!.from('crises').update({ active: false, terminee_a: new Date().toISOString() }).eq('id', crise.id)
    setMessage(error ? 'Échec : la crise est toujours active.' : '')
  }

  const valide = titre.trim().length >= 3 && consigne.trim().length >= 3

  return (
    <section className="mairie-panneau" aria-labelledby="titre-crise" style={crise ? { borderColor: 'var(--danger)', borderWidth: 2 } : undefined}>
      <h2 id="titre-crise">{crise ? `Crise en cours depuis ${heure(crise.declenchee_a)}` : 'Déclencher le mode crise'}</h2>
      {horsLigne && (
        <p className="mairie-sans-reseau-note" role="note">
          <strong>Sans réseau, VigiPop ne peut pas alerter les habitants.</strong>{' '}
          {crise ? 'La consigne affichée chez eux reste celle d’avant la coupure.' : 'Vous pouvez préparer le texte ici.'} Pour prévenir maintenant : sirène, porte-à-porte,
          véhicule avec haut-parleur, et la préfecture pour FR-Alert.
        </p>
      )}
      {!crise && (
        <div className="mairie-onglets" aria-label="Modèles">
          {modelesCrise(risques).map((m) => (
            <button
              key={m.nom}
              type="button"
              className="mairie-bouton"
              onClick={() => {
                setTitre(m.titre)
                setConsigne(m.consigne)
              }}
            >
              {m.nom}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={declencher} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
          Alerte affichée aux habitants
          <input className="mairie-champ" value={titre} maxLength={140} onChange={(e) => setTitre(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
          Consigne
          <textarea className="mairie-champ" value={consigne} maxLength={400} onChange={(e) => setConsigne(e.target.value)} />
        </label>
        {crise ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="mairie-bouton mairie-bouton--principal" disabled={!valide} data-reseau="differe" onClick={() => void modifier()}>
              {horsLigne ? 'Préparer la nouvelle consigne' : 'Mettre à jour la consigne'}
            </button>
            <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne} onClick={() => void terminer()}>
              Terminer la crise
            </button>
          </div>
        ) : (
          <>
            {/* Double confirmation : un déclenchement par erreur alerterait toute la commune */}
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14, lineHeight: 1.4 }}>
              <input type="checkbox" checked={confirme} onChange={(e) => setConfirme(e.target.checked)} style={{ width: 20, height: 20, margin: 0, flexShrink: 0 }} />
              Je confirme : tous les habitants de la commune verront cette alerte.
            </label>
            {/* Bouton toujours net : s'il manque quelque chose, une phrase le dit */}
            <button type="submit" className="mairie-bouton mairie-bouton--urgence" data-reseau="bloque" disabled={horsLigne} aria-disabled={!valide || !confirme} onClick={(e) => (!valide || !confirme) && e.preventDefault()}>
              Déclencher le mode crise
            </button>
            {!horsLigne && (!valide || !confirme) && (
              <p className="mairie-manque">
                {!valide ? 'Choisissez un modèle ou écrivez l’alerte et la consigne.' : 'Cochez « Je confirme » pour déclencher.'}
              </p>
            )}
          </>
        )}
      </form>
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </section>
  )
}

// Position GPS envoyée par l'habitant (« lat, lng ») ; une adresse saisie n'est pas placée
function coordonneesDemande(d: DemandeServeur) {
  const m = d.position.match(/^\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$/)
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null
}

type PropsCarte = {
  lieux: LieuServeur[]
  demandes: DemandeServeur[]
  zones: ZoneServeur[]
  zonesRisque: ZoneRisqueServeur[]
  risques: string[]
  communeId: string
  centre: [number, number]
  // Crise : demandes et zones à éviter ; risques : zones permanentes du TIM et du DICRIM
  // veille : simple consultation (lieux, zones exposées), sans demandes ni tracé
  mode: 'crise' | 'risques' | 'veille'
}

// Zone tracée à la main : à éviter (crise en cours, rouge) ou exposée à un risque du TIM (permanente)
type Trace = { type: 'danger' | 'risque'; points: [number, number][] }

function CarteMairie({ lieux, demandes, zones, zonesRisque, risques, communeId, centre, mode }: PropsCarte) {
  // Chaque clic sur la carte ajoute un point du contour
  const [trace, setTrace] = useState<Trace | null>(null)
  const [nom, setNom] = useState('')
  const [consigne, setConsigne] = useState('')
  // Zones de risque : risque concerné et document d'origine
  const choixRisques = [...risques, ...risquesSuggeres.filter((r) => !risques.some((x) => x.toLowerCase() === r.toLowerCase()))]
  const [risque, setRisque] = useState('')
  const [source, setSource] = useState('TIM')
  const [importees, setImportees] = useState<ZoneImportee[] | null>(null)
  const { horsLigne } = useReseau()
  const [message, setMessage] = useState('')
  const ajouterPoint = useCallback((p: [number, number]) => setTrace((t) => (t ? { ...t, points: [...t.points, p] } : t)), [])
  const risqueChoisi = risque || choixRisques[0] || ''

  const commencer = (type: Trace['type']) => {
    setImportees(null)
    setMessage('')
    setTrace({ type, points: [] })
  }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!trace || trace.points.length < 3) return
    const zone = { commune_id: communeId, nom: nom.trim(), consigne: consigne.trim(), points: trace.points }
    const r =
      trace.type === 'danger'
        ? await envoyer({ table: 'zones_danger', type: 'insert', valeur: zone, libelle: `Zone à éviter : ${zone.nom}` })
        : await envoyer({ table: 'zones_risque', type: 'insert', valeur: { ...zone, risque: risqueChoisi, source: source.trim() || 'TIM' }, libelle: `Zone exposée : ${zone.nom}` })
    setMessage(
      phrase(
        r,
        "Échec : la zone n'a pas été publiée.",
        trace.type === 'danger'
          ? 'Zone publiée : elle apparaît en rouge chez les habitants.'
          : 'Zone de risque publiée : les habitants la voient en pointillés, en veille comme en crise.',
      ),
    )
    if (r.erreur) return
    setTrace(null)
    setNom('')
    setConsigne('')
  }

  // Fichier GeoJSON fourni avec le TIM, ou exporté de Géorisques / QGIS
  const lireFichier = async (fichier: File | undefined) => {
    if (!fichier) return
    setTrace(null)
    try {
      const zonesLues = zonesDepuisGeoJSON(await fichier.text())
      if (zonesLues.length === 0) {
        setMessage('Aucun polygone trouvé dans ce fichier.')
        return
      }
      setImportees(zonesLues.slice(0, 50))
      setMessage(zonesLues.length > 50 ? 'Seules les 50 premières zones du fichier seront importées.' : '')
    } catch (err) {
      setImportees(null)
      setMessage(
        err instanceof Error && err.message === 'coordonnees'
          ? 'Coordonnées non reconnues : le fichier doit être en degrés (WGS84, EPSG:4326), pas en Lambert 93.'
          : 'Fichier illisible : choisissez un fichier GeoJSON (.geojson ou .json).',
      )
    }
  }

  const importer = async () => {
    if (!importees) return
    const lignes = importees.map((z) => ({
      commune_id: communeId,
      risque: risqueChoisi,
      nom: z.nom.length >= 3 ? z.nom : `Zone ${z.nom}`,
      consigne: consigne.trim(),
      source: source.trim() || 'TIM',
      points: z.points,
    }))
    const { error } = await serveur!.from('zones_risque').insert(lignes)
    if (error) {
      setMessage("Échec : les zones n'ont pas été importées. La migration 0012 est-elle lancée ?")
      return
    }
    setMessage(`${lignes.length} zone${lignes.length > 1 ? 's' : ''} de risque importée${lignes.length > 1 ? 's' : ''}.`)
    setImportees(null)
    setConsigne('')
  }

  const retirer = async (z: ZoneServeur) => {
    if (!window.confirm(`Retirer la zone « ${z.nom} » de la carte des habitants ?`)) return
    const r = await envoyer({ table: 'zones_danger', type: 'update', cible: z.id, valeur: { active: false }, libelle: `Zone à éviter retirée : ${z.nom}` })
    setMessage(phrase(r, 'Échec : la zone est toujours affichée.', ''))
  }

  const retirerRisque = async (z: ZoneRisqueServeur) => {
    if (!window.confirm(`Supprimer la zone de risque « ${z.nom} » ? Elle disparaîtra de la carte des habitants.`)) return
    const r = await envoyer({ table: 'zones_risque', type: 'delete', cible: z.id, libelle: `Zone exposée supprimée : ${z.nom}` })
    setMessage(phrase(r, 'Échec : la zone est toujours affichée.', ''))
  }

  // Champs propres aux zones de risque, communs au tracé et à l'import
  const champsRisque = (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600, flex: 1, minWidth: 160 }}>
        Risque
        <select className="mairie-champ" value={risqueChoisi} onChange={(e) => setRisque(e.target.value)}>
          {choixRisques.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600, flex: 1, minWidth: 160 }}>
        Source
        <input className="mairie-champ" value={source} maxLength={120} placeholder="TIM 2024, DICRIM 2022…" onChange={(e) => setSource(e.target.value)} />
      </label>
    </div>
  )

  const ouvertes = demandes.filter((d) => d.statut !== 'close' && d.statut !== 'aide_organisee')
  const reperes: Repere[] = [
    ...lieux.filter(estPlace).map((l) => ({
      id: `lieu-${l.id}`,
      lat: l.lat,
      lng: l.lng,
      couleur: couleurLieu[l.type],
      titre: `${l.nom} · ${l.ouvert ? 'ouvert' : 'fermé'}`,
      attenue: !l.ouvert,
    })),
    ...(mode === 'risques' ? [] : ouvertes).flatMap((d) => {
      const c = coordonneesDemande(d)
      if (!c) return []
      const urgent = d.situation === 'blesse' || d.situation === 'evac' || d.personne_vulnerable
      return [{ id: `demande-${d.id}`, ...c, couleur: urgent ? '#d9480f' : '#f29b6f', titre: `${d.reference} · ${libelleStatut[d.statut]}` }]
    }),
  ]
  const sansPosition = ouvertes.filter((d) => !coordonneesDemande(d)).length
  return (
    <section className="mairie-panneau" aria-labelledby="titre-carte">
      <h2 id="titre-carte">Carte de la commune</h2>
      {mode === 'risques' && (
        <p className="texte-doux" style={{ fontSize: 14, lineHeight: 1.5 }}>
          Zones connues pour être exposées (inondation, barrage, site industriel…), reprises des cartes que la préfecture envoie à la mairie
          (TIM, transmission d'informations au maire) ou du DICRIM. Les habitants les voient en pointillés, toute l'année.
        </p>
      )}
      <CarteInteractive
        reperes={reperes}
        zones={zones}
        zonesRisque={zonesRisque}
        trace={trace?.points}
        couleurTrace={trace?.type === 'risque' ? '#12384a' : undefined}
        onClicCarte={trace ? ajouterPoint : undefined}
        centre={centre}
        hauteur={380}
      />
      <div className="texte-doux" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
        {mode === 'crise' && <Legende couleur="#d9480f" texte="Demande prioritaire" />}
        {mode === 'crise' && <Legende couleur="#f29b6f" texte="Autre demande" />}
        <Legende couleur={couleurLieu.accueil} texte="Accueil" />
        <Legende couleur={couleurLieu.soins} texte="Secours" />
        <Legende couleur={couleurLieu.eau} texte="Eau" />
        {mode === 'crise' && <Legende couleur="rgba(217,45,32,.45)" bord="2px solid #b42318" texte="Zone touchée (à éviter)" />}
        <Legende couleur="rgba(176,221,230,.5)" bord="2px dashed #12384A" texte="Zone exposée à un risque" />
      </div>
      {trace ? (
        <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--bordure)', paddingTop: 12 }}>
          <p style={{ fontSize: 14, fontWeight: 600 }}>
            {trace.type === 'risque' ? 'Zone exposée à un risque : r' : 'Zone à éviter : r'}eprenez le contour en cliquant sur la carte ({trace.points.length} point
            {trace.points.length > 1 ? 's' : ''}, 3 minimum).
          </p>
          {trace.type === 'risque' && champsRisque}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Nom de la zone
            <input
              className="mairie-champ"
              value={nom}
              maxLength={120}
              placeholder={trace.type === 'risque' ? 'Zone inondable du bord de rivière' : 'Quartier du bord de rivière'}
              onChange={(e) => setNom(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Consigne
            <input
              className="mairie-champ"
              value={consigne}
              maxLength={300}
              placeholder={trace.type === 'risque' ? "En cas d'alerte crue, montez à l'étage." : 'Ne pas circuler, même à pied.'}
              onChange={(e) => setConsigne(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="submit"
              data-reseau="differe"
              className={trace.type === 'danger' ? 'mairie-bouton mairie-bouton--urgence' : 'mairie-bouton mairie-bouton--principal'}
              disabled={trace.points.length < 3 || nom.trim().length < 3 || (trace.type === 'risque' && !risqueChoisi)}
            >
              Publier la zone
            </button>
            <button type="button" className="mairie-bouton" disabled={trace.points.length === 0} onClick={() => setTrace({ ...trace, points: trace.points.slice(0, -1) })}>
              Retirer le dernier point
            </button>
            <button type="button" className="mairie-bouton" onClick={() => setTrace(null)}>
              Annuler
            </button>
          </div>
        </form>
      ) : importees ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--bordure)', paddingTop: 12 }}>
          <p style={{ fontSize: 14, fontWeight: 600 }}>
            {importees.length} zone{importees.length > 1 ? 's' : ''} trouvée{importees.length > 1 ? 's' : ''} : {importees.map((z) => z.nom).slice(0, 4).join(', ')}
            {importees.length > 4 ? '…' : ''}
          </p>
          {champsRisque}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Consigne (facultative, pour toutes les zones)
            <input className="mairie-champ" value={consigne} maxLength={300} onChange={(e) => setConsigne(e.target.value)} />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="mairie-bouton mairie-bouton--principal" data-reseau="bloque" disabled={!risqueChoisi || horsLigne} onClick={() => void importer()}>
              Importer sur la carte
            </button>
            <button type="button" className="mairie-bouton" onClick={() => setImportees(null)}>
              Annuler
            </button>
          </div>
        </div>
      ) : mode === 'veille' ? null : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {mode === 'crise' ? (
            <button type="button" className="mairie-bouton" onClick={() => commencer('danger')}>
              Tracer une zone à éviter
            </button>
          ) : (
            <button type="button" className="mairie-bouton" onClick={() => commencer('risque')}>
              Tracer une zone exposée
            </button>
          )}
          {mode === 'risques' && (
          <label className="mairie-bouton" style={{ cursor: 'pointer', position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            Importer une carte de zone (fichier .geojson)
            <input
              type="file"
              accept=".geojson,.json,application/geo+json,application/json"
              style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
              onChange={(e) => {
                void lireFichier(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          )}
        </div>
      )}
      {mode === 'crise' && zones.map((z) => (
        <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 14 }}>
            <strong style={{ color: 'var(--danger)' }}>{z.nom}</strong>
            {z.consigne ? <span className="texte-doux"> · {z.consigne}</span> : null}
            <EnAttente table="zones_danger" cible={z.id} />
          </span>
          <button type="button" className="mairie-bouton" data-reseau="differe" onClick={() => void retirer(z)}>
            Retirer
          </button>
        </div>
      ))}
      {mode === 'risques' && zonesRisque.map((z) => (
        <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 14 }}>
            <strong style={{ color: 'var(--bleu-nuit)' }}>
              {z.risque} · {z.nom}
            </strong>
            <span className="texte-doux">
              {z.consigne ? ` · ${z.consigne}` : ''} · {z.source}
            </span>
          </span>
          <button type="button" className="mairie-bouton" onClick={() => void retirerRisque(z)}>
            Supprimer
          </button>
        </div>
      ))}
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
      {mode === 'crise' && sansPosition > 0 && (
        <p className="texte-doux" style={{ fontSize: 13 }}>
          {sansPosition} demande{sansPosition > 1 ? 's' : ''} sans GPS (adresse saisie à la main) : voir la liste.
        </p>
      )}
    </section>
  )
}

// Pastille ronde pour les repères ; carré bordé (comme sur la carte des habitants) pour les zones
function Legende({ couleur, texte, bord }: { couleur: string; texte: string; bord?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden="true" style={bord ? { width: 18, height: 12, borderRadius: 3, background: couleur, border: bord } : { width: 10, height: 10, borderRadius: 5, background: couleur }} />
      {texte}
    </span>
  )
}

const risquesSuggeres = ['Inondation', 'Crue', 'Tempête', 'Canicule', 'Feu de forêt', 'Mouvement de terrain', 'Risque industriel', 'Séisme', 'Submersion marine', 'Neige et verglas']

// Risques connus de la commune (DICRIM) : affichés aux habitants en veille, pour se préparer
function PanneauRisques({ risques, communeId, onEnregistre }: { risques: string[]; communeId: string; onEnregistre: () => void }) {
  const [saisie, setSaisie] = useState('')
  const [message, setMessage] = useState('')
  const enregistrer = async (liste: string[]) => {
    const r = await envoyer({ table: 'communes', type: 'update', cible: communeId, valeur: { risques: liste }, libelle: `Risques de la commune : ${liste.join(', ') || 'aucun'}` })
    setMessage(phrase(r, "Échec : les risques n'ont pas été enregistrés.", ''))
    if (!r.erreur && !r.differe) onEnregistre()
  }
  const ajouter = (r: string) => {
    const propre = r.trim().slice(0, 60)
    if (propre.length < 2 || risques.some((x) => x.toLowerCase() === propre.toLowerCase()) || risques.length >= 12) return
    void enregistrer([...risques, propre])
    setSaisie('')
  }
  const suggestions = risquesSuggeres.filter((r) => !risques.some((x) => x.toLowerCase() === r.toLowerCase()))

  return (
    <section className="mairie-panneau" aria-labelledby="titre-risques">
      <h2 id="titre-risques">Risques de la commune</h2>
      <p className="texte-doux" style={{ margin: 0 }}>
        Affichés aux habitants hors crise pour qu'ils se préparent. Reprenez ceux de votre DICRIM (document d'information
        communal sur les risques majeurs) ; chacun devient aussi un modèle d'alerte prêt à envoyer. Les zones exposées se placent
        sur la carte de la commune.
      </p>
      {risques.length === 0 && <p className="texte-doux">Aucun risque renseigné : la rubrique est masquée dans l'app.</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {risques.map((r) => (
          <button
            key={r}
            type="button"
            className="mairie-bouton"
            aria-label={`Retirer ${r}`}
            onClick={() => window.confirm(`Retirer « ${r} » des risques de la commune ? Les habitants ne verront plus ses consignes.`) && void enregistrer(risques.filter((x) => x !== r))}
          >
            {r} <span aria-hidden="true">✕</span>
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ajouter(saisie)
        }}
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600, flex: 1, minWidth: 180 }}>
          Ajouter un risque
          <input className="mairie-champ" value={saisie} maxLength={60} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <button type="submit" className="mairie-bouton" disabled={saisie.trim().length < 2 || risques.length >= 12}>
          Ajouter
        </button>
      </form>
      {suggestions.length > 0 && risques.length < 12 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="texte-doux">Suggestions :</span>
          {suggestions.map((r) => (
            <button key={r} type="button" className="mairie-bouton" onClick={() => ajouter(r)}>
              + {r}
            </button>
          ))}
        </div>
      )}
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </section>
  )
}

// Première connexion : la mairie indique les risques de sa commune avant tout le reste.
// Ensuite, ils se modifient dans « Paramètres ».
const cleReport = (commune: string) => `vigipop-risques-reportes-${commune}`
const delaiRappel = 7 * 24 * 3600 * 1000
function reporteRecemment(commune: string) {
  try {
    const quand = Number(localStorage.getItem(cleReport(commune)) ?? 0)
    return Date.now() - quand < delaiRappel
  } catch {
    return false
  }
}
function reporterRisques(commune: string) {
  try {
    localStorage.setItem(cleReport(commune), String(Date.now()))
  } catch {
    // Stockage indisponible : l'écran reviendra à la prochaine ouverture
  }
}

function PremierPassage({ risques, communeId, communeNom, onEnregistre, onTermine, onPlusTard }: { risques: string[]; communeId: string; communeNom: string; onEnregistre: () => void; onTermine: () => void; onPlusTard: () => void }) {
  return (
    <main className="mairie-page" style={{ maxWidth: 760, margin: '0 auto' }} aria-labelledby="titre-bienvenue">
      <h1 id="titre-bienvenue" className="mairie-titre-page">
        Bienvenue, {communeNom}
      </h1>
      <p className="mairie-description-page">
        Avant de commencer, indiquez les risques connus de votre commune, tels qu’ils figurent dans votre DICRIM. Les habitants les voient
        pour se préparer. Vous pourrez les modifier plus tard dans « Paramètres ».
      </p>
      <PanneauRisques risques={risques} communeId={communeId} onEnregistre={onEnregistre} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <button type="button" className="mairie-bouton mairie-bouton--principal" disabled={risques.length === 0} onClick={onTermine}>
          {risques.length === 0 ? 'Ajoutez au moins un risque pour continuer' : 'Continuer vers l’espace mairie'}
        </button>
        {risques.length === 0 && (
          <button type="button" className="mairie-bouton" onClick={onPlusTard}>
            Je ne les connais pas encore
          </button>
        )}
      </div>
      {risques.length === 0 && (
        <p className="texte-doux" style={{ fontSize: 13 }}>
          Sans risques renseignés, un rappel restera sur l’accueil et cet écran reviendra chaque semaine.
        </p>
      )}
    </main>
  )
}

// Centre et rayon de la commune : un visiteur dans ce rayon voit les services de la commune
// (géolocalisation acceptée par l'habitant ; sa position n'est jamais enregistrée)
function PanneauPosition({ position, communeId, communeNom, onEnregistre }: { position: PositionCommune | null; communeId: string; communeNom: string; onEnregistre: () => void }) {
  const [centre, setCentre] = useState<ResultatAdresse | null>(null)
  // La mairie n'a pas à retaper le nom de sa propre commune : son centre est trouvé automatiquement
  const [centreAuto, setCentreAuto] = useState<ResultatAdresse | null>(null)
  const [deplacer, setDeplacer] = useState(false)
  useEffect(() => {
    if (position) return
    let annule = false
    chercherAdresse(communeNom, 'municipality')
      .then((r) => {
        const trouve = r.find((c) => c.libelle.toLowerCase().startsWith(communeNom.trim().toLowerCase())) ?? null
        if (!annule) setCentreAuto(trouve)
      })
      .catch(() => {})
    return () => {
      annule = true
    }
  }, [position, communeNom])
  const centreChoisi = centre ?? (position ? null : centreAuto)
  const [rayon, setRayon] = useState(String(position?.rayon_km ?? 5))
  const [message, setMessage] = useState('')
  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    const km = Number(rayon.replace(',', '.'))
    if (!(km >= 0.5 && km <= 50)) return setMessage('Rayon entre 0,5 et 50 km.')
    const modifs = centreChoisi ? { lat: centreChoisi.lat, lng: centreChoisi.lng, rayon_km: km } : { rayon_km: km }
    const r = await envoyer({ table: 'communes', type: 'update', cible: communeId, valeur: modifs, libelle: `Visiteurs géolocalisés : rayon ${String(km).replace('.', ',')} km` })
    setMessage(phrase(r, 'Non enregistré. Lancez d’abord la migration 0015 dans Supabase.', 'Enregistré.'))
    if (r.erreur) return
    setCentre(null)
    setDeplacer(false)
    if (!r.differe) onEnregistre()
  }
  return (
    <section className="mairie-panneau" aria-labelledby="titre-position">
      <h2 id="titre-position">Visiteurs géolocalisés</h2>
      <p className="texte-doux" style={{ margin: 0 }}>
        Une personne de passage qui a activé la localisation voit vos lieux, vos risques et vos alertes dans ce rayon. Sa position
        reste sur son téléphone : elle n'est jamais enregistrée.
      </p>
      <p style={{ margin: 0, fontSize: 14 }}>
        {position
          ? `Centre placé · rayon ${String(position.rayon_km).replace('.', ',')} km`
          : centreAuto
            ? `Centre : ${centreAuto.libelle}, trouvé automatiquement. Choisissez le rayon puis enregistrez.`
            : 'Commune pas encore placée : les visiteurs ne voient pas vos services.'}
      </p>
      <form onSubmit={(e) => void enregistrer(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {deplacer || (!position && !centreAuto) ? (
          <ChampAdresse commune onChoix={setCentre} libelleChamp={position || centreAuto ? 'Autre centre (facultatif)' : 'Centre : nom de la commune'} />
        ) : (
          <button type="button" className="mairie-bouton" onClick={() => setDeplacer(true)} style={{ alignSelf: 'flex-start' }}>
            Placer le centre ailleurs
          </button>
        )}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600, maxWidth: 160 }}>
          Rayon (km)
          <input className="mairie-champ" inputMode="decimal" value={rayon} onChange={(e) => setRayon(e.target.value)} />
        </label>
        <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={!position && !centreChoisi} style={{ alignSelf: 'flex-start' }}>
          Enregistrer
        </button>
      </form>
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </section>
  )
}

const lieuVide = { nom: '', type: 'accueil' as LieuServeur['type'], details: '', places: '' }

function PanneauLieux({ lieux, communeId }: { lieux: LieuServeur[]; communeId: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [lieu, setLieu] = useState(lieuVide)
  const { file, horsLigne } = useReseau()
  const [adresse, setAdresse] = useState<ResultatAdresse | null>(null)
  const [message, setMessage] = useState('')
  // La requête Supabase ne part qu'une fois attendue : sans await, rien n'était envoyé
  const basculer = async (l: LieuServeur) => {
    if (l.ouvert && !window.confirm(`Fermer « ${l.nom} » ? Il disparaîtra de la carte des habitants.`)) return
    const r = await envoyer({ table: 'lieux', type: 'update', cible: l.id, valeur: { ouvert: !l.ouvert }, libelle: `${l.nom} : ${l.ouvert ? 'fermé' : 'ouvert'}` })
    setMessage(phrase(r, "Échec : le lieu n'a pas changé d'état.", ''))
  }
  const supprimer = async (l: LieuServeur) => {
    if (!window.confirm(`Supprimer « ${l.nom} » ? Il disparaîtra de la carte des habitants.`)) return
    const r = await envoyer({ table: 'lieux', type: 'delete', cible: l.id, libelle: `Lieu supprimé : ${l.nom}` })
    setMessage(phrase(r, "Échec : le lieu n'a pas été supprimé.", 'Lieu supprimé.'))
  }

  const ajouter = async (e: FormEvent) => {
    e.preventDefault()
    if (!adresse) return
    const { error } = await serveur!.from('lieux').insert({
      commune_id: communeId,
      type: lieu.type,
      nom: lieu.nom.trim(),
      details: lieu.details.trim(),
      places: lieu.places ? Number(lieu.places) : null,
      adresse: adresse.libelle,
      lat: adresse.lat,
      lng: adresse.lng,
      // Les secours (pompiers, poste médical) sont permanents ; les autres lieux s'ouvrent en crise
      ouvert: lieu.type === 'soins',
    })
    if (error) {
      setMessage("Échec : le lieu n'a pas été ajouté.")
      return
    }
    setMessage(lieu.type === 'soins' ? 'Point de secours ajouté, visible tout de suite par les habitants.' : 'Lieu ajouté, fermé par défaut : ouvrez-le quand il est prêt.')
    setLieu(lieuVide)
    setAdresse(null)
    setOuvert(false)
  }

  const valide = lieu.nom.trim().length >= 3 && adresse !== null

  return (
    <section className="mairie-panneau" aria-labelledby="titre-lieux">
      <h2 id="titre-lieux">Lieux d'accueil, d'aide et de secours</h2>
      <p className="texte-doux" style={{ margin: 0 }}>
        Centres d'accueil, points de distribution, pompiers, postes médicaux : ils apparaissent sur la carte des habitants.
      </p>
      {lieux.map((l) => (
        <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
            <strong style={{ fontSize: 15 }}>{l.nom}</strong>
            <span className="texte-doux">
              {libelleLieu[l.type]}
              {l.places !== null ? ` · ${l.places} places` : ''}
              {!estPlace(l) ? ' · pas encore sur la carte' : ''}
            </span>
            <EnAttente table="lieux" cible={l.id} texte={(g) => `Pas encore envoyé : les habitants voient toujours ce lieu ${g.avant?.ouvert ? 'ouvert' : 'fermé'}.`} />
          </div>
          <button
            type="button"
            role="switch"
            data-reseau="differe"
            aria-checked={l.ouvert}
            aria-label={`${l.nom} visible des habitants`}
            onClick={() => void basculer(l)}
            className={`mairie-bouton${l.ouvert ? ' mairie-bouton--principal' : ''}`}
            style={{ minWidth: 150 }}
          >
            {file.some((g) => g.table === 'lieux' && g.cible === l.id) ? (l.ouvert ? 'Ouvert' : 'Fermé') : l.ouvert ? 'Ouvert · visible' : 'Fermé · caché'}
          </button>
          <button type="button" className="mairie-bouton" data-reseau="differe" aria-label={`Supprimer ${l.nom}`} onClick={() => void supprimer(l)}>
            Supprimer
          </button>
        </div>
      ))}
      {ouvert ? (
        <form onSubmit={ajouter} style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--bordure)', paddingTop: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Nom du lieu
            <input className="mairie-champ" value={lieu.nom} maxLength={120} onChange={(e) => setLieu({ ...lieu, nom: e.target.value })} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Type
            <select className="mairie-champ" value={lieu.type} onChange={(e) => setLieu({ ...lieu, type: e.target.value as LieuServeur['type'] })}>
              {(Object.keys(libelleLieu) as LieuServeur['type'][]).map((t) => (
                <option key={t} value={t}>
                  {libelleLieu[t]}
                </option>
              ))}
            </select>
          </label>
          <ChampAdresse onChoix={setAdresse} obligatoire />
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Précisions (horaires, services)
            <input className="mairie-champ" value={lieu.details} maxLength={140} onChange={(e) => setLieu({ ...lieu, details: e.target.value })} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 }}>
            Places (facultatif)
            <input className="mairie-champ" inputMode="numeric" value={lieu.places} onChange={(e) => setLieu({ ...lieu, places: e.target.value.replace(/\D/g, '') })} />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="mairie-bouton mairie-bouton--principal" data-reseau="bloque" disabled={!valide || horsLigne}>
              Ajouter le lieu
            </button>
            <button type="button" className="mairie-bouton" onClick={() => setOuvert(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="mairie-bouton mairie-bouton--principal" data-reseau="bloque" disabled={horsLigne} style={{ alignSelf: 'flex-start' }} onClick={() => setOuvert(true)}>
          Ajouter un lieu
        </button>
      )}
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </section>
  )
}

// Page « Demandes et aidants » : en crise, les demandes face à tous ceux qui peuvent aider réunis (volontaires, Protection civile,
// entreprises), face aux besoins des demandes. Les fiches de la Protection civile et des entreprises
// (ajout, modification) restent dans leurs onglets ; hors crise, seuls ces deux onglets existent.
type OngletRenforts = '' | 'aidants' | 'missions' | 'protection-civile' | 'entreprises'

// Demandes et aidants. En crise, trois onglets courts au lieu d'une très longue page :
// 1. Demandes (et les besoins à couvrir), 2. Qui peut aider (la liste unique, avec les fiches Protection civile et
// entreprises), 3. Missions et mises en relation (missions, transport et matériel, hébergement).
// Hors crise : les fiches Protection civile et entreprises, plus les demandes s'il en reste une ouverte.
function PageRenforts({
  donnees,
  communeId,
  communeNom,
  coordinateurNom,
  onglet,
  onRecharger,
}: {
  donnees: Donnees
  communeId: string
  communeNom: string
  coordinateurNom: string
  onglet: string
  onRecharger: () => void
}) {
  const enCrise = !!donnees.crise
  // Hors crise, l'onglet des demandes n'existe que s'il reste une demande ouverte
  const avecDemandes = enCrise || demandeOuverte(donnees)
  const location = useLocation()
  const naviguer = useNavigate()
  const connus: OngletRenforts[] = enCrise ? ['aidants', 'missions'] : []
  const actuel: OngletRenforts = connus.includes(onglet as OngletRenforts) ? (onglet as OngletRenforts) : ''
  // Mission pré-remplie depuis le tableau des besoins ou depuis une demande ; besoin choisi depuis le tableau des besoins
  const etat = location.state as { mission?: { titre: string; categorie: string }; besoin?: string } | null
  const [modeleMission] = useState<ModeleMission | null>(() => (etat?.mission ? { ...etat.mission, numero: Date.now() } : null))
  const benevoles = donnees.benevoles ?? []
  const entreprises = donnees.entreprises ?? []
  const nouvelles = donnees.demandes.filter((d) => d.statut === 'transmise').length
  const enAttente = donnees.entraides.filter((e) => e.statut === 'proposee').length + donnees.hebergements.filter((h) => h.statut === 'proposee').length
  const nbCollectives = donnees.missions.filter((m) => natureMission(m) === 'collective').length
  const onglets: { id: OngletRenforts; titre: string; detail: string }[] = enCrise
    ? [
        { id: '', titre: '1. Demandes', detail: `${nouvelles} nouvelle${nouvelles > 1 ? 's' : ''}` },
        {
          id: 'aidants',
          titre: '2. Qui peut aider',
          detail: `${donnees.volontaires.length} volontaire${donnees.volontaires.length > 1 ? 's' : ''} · ${benevoles.filter((b) => b.statut === 'disponible').length} Protection civile · ${entreprises.length} entreprise${entreprises.length > 1 ? 's' : ''}`,
        },
        {
          id: 'missions',
          titre: '3. Missions',
          detail: `${nbCollectives} action${nbCollectives > 1 ? 's' : ''} collective${nbCollectives > 1 ? 's' : ''} · ${donnees.missions.length - nbCollectives} aide${donnees.missions.length - nbCollectives > 1 ? 's' : ''} à une personne${enAttente ? ` · ${enAttente} réponse${enAttente > 1 ? 's' : ''} attendue${enAttente > 1 ? 's' : ''}` : ''}`,
        },
      ]
    : []
  // Fiches Protection civile et entreprises : dans « Réseau d'entraide » ; sans demande ouverte hors crise, rien ici
  if (onglet === 'protection-civile' || onglet === 'entreprises') return <Navigate to={`/mairie/reseau/${onglet}`} replace />
  if (!avecDemandes) return <Navigate to="/mairie/reseau" replace />
  const ongletVisible = actuel
  return (
    <div className="mairie-pile">
      {onglets.length > 0 && <nav className="mairie-etapes" aria-label="Onglets" style={{ gridTemplateColumns: `repeat(${onglets.length}, minmax(0, 1fr))` }}>
        {onglets.map((o) => (
          <Link key={o.id} to={o.id ? `/mairie/renforts/${o.id}` : '/mairie/renforts'} className="mairie-etape" aria-current={ongletVisible === o.id ? 'page' : undefined} style={{ textDecoration: 'none' }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{o.titre}</span>
            <span style={{ fontWeight: 400 }}>{o.detail}</span>
          </Link>
        ))}
      </nav>}
      {actuel === '' && (
        // Toute la largeur pour les demandes : c'est la seule chose à regarder en crise
        <div className="mairie-pile mairie-contenu--demandes">
          <Demandes donnees={donnees} communeId={communeId} communeNom={communeNom} coordinateurNom={coordinateurNom} />
        </div>
      )}
      {actuel === 'aidants' && enCrise && (
        <PanneauBesoins
          donnees={donnees}
          onChoisir={(id) => naviguer('/mairie/renforts/aidants', { state: { besoin: id } })}
          onMission={(m) => naviguer('/mairie/renforts/missions', { state: { mission: m } })}
        />
      )}
      {actuel === 'aidants' && (
        <section className="mairie-panneau" aria-labelledby="titre-qui-aide">
          <h2 id="titre-qui-aide">Qui peut aider</h2>
          <p className="texte-doux" style={{ marginTop: -4, fontSize: 14 }}>
            Volontaires, Protection civile et entreprises dans une seule liste, les libres et les plus proches d’abord. Choisissez un
            besoin : seuls ceux qui peuvent y répondre restent.
          </p>
          <QuiPeutAider
            key={etat?.besoin ?? ''}
            besoinInitial={etat?.besoin}
            volontaires={donnees.volontaires}
            benevoles={benevoles}
            entreprises={entreprises}
            engagements={engagementsDe(donnees)}
            enCrise={enCrise}
          />
          <p className="texte-doux" style={{ fontSize: 14 }}>
            Ajouter ou modifier quelqu’un : <Link to="/mairie/reseau/protection-civile">fiches de la Protection civile</Link> ·{' '}
            <Link to="/mairie/reseau/entreprises">fiches des entreprises conventionnées</Link>
          </p>
        </section>
      )}
      {actuel === 'missions' && (
        <div className="mairie-contenu mairie-contenu--moitie">
          <div className="mairie-colonne">
            <PanneauMissions
              key={modeleMission?.numero ?? 0}
              modele={modeleMission}
              missions={donnees.missions}
              reponses={donnees.reponses}
              volontaires={donnees.volontaires}
              benevoles={benevoles}
              demandes={donnees.demandes}
              communeId={communeId}
              coordinateurNom={coordinateurNom}
            />
          </div>
          <div className="mairie-colonne">
            <PanneauEntraides demandes={donnees.demandes} volontaires={donnees.volontaires} entraides={donnees.entraides} communeId={communeId} />
            <PanneauHebergement
              demandes={donnees.demandes}
              volontaires={donnees.volontaires}
              hebergements={donnees.hebergements}
              communeId={communeId}
              auto={donnees.hebergementAuto ?? true}
              onAuto={onRecharger}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// Réseau d'entraide : tous ceux qui peuvent aider, en trois onglets. Les habitants volontaires d'abord (le cœur de VigiPop),
// puis les partenaires de la mairie : bénévoles d'association (Protection civile, réserve communale) et entreprises.
function OngletsReseau({ onglet, donnees, communeId, centre }: { onglet: string; donnees: Donnees; communeId: string; centre: [number, number] }) {
  const enCrise = !!donnees.crise
  const benevoles = donnees.benevoles ?? []
  const entreprises = donnees.entreprises ?? []
  const actuel = onglet === 'protection-civile' || onglet === 'entreprises' ? onglet : ''
  const onglets = [
    { id: '', titre: 'Habitants volontaires', detail: 'Ce qu’ils proposent, où il en manque, leur écrire' },
    { id: 'protection-civile', titre: 'Protection civile', detail: `${benevoles.length} bénévole${benevoles.length > 1 ? 's' : ''} d’association` },
    { id: 'entreprises', titre: 'Entreprises', detail: `${entreprises.length} sous convention, pour le matériel` },
  ]
  return (
    <div className="mairie-pile">
      <nav className="mairie-etapes" aria-label="Onglets" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        {onglets.map((o) => (
          <Link key={o.id} to={o.id ? `/mairie/reseau/${o.id}` : '/mairie/reseau'} className="mairie-etape" aria-current={actuel === o.id ? 'page' : undefined} style={{ textDecoration: 'none' }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{o.titre}</span>
            <span style={{ fontWeight: 400 }}>{o.detail}</span>
          </Link>
        ))}
      </nav>
      {actuel === '' && <PageReseau communeId={communeId} centre={centre} enCrise={enCrise} benevoles={benevoles} entreprises={entreprises} />}
      {actuel === 'protection-civile' && <PanneauBenevoles benevoles={benevoles} communeId={communeId} enCrise={enCrise} />}
      {actuel === 'entreprises' && <PanneauEntreprises entreprises={entreprises} communeId={communeId} enCrise={enCrise} />}
    </div>
  )
}

// Pour chaque besoin : combien de demandes l'attendent, et combien d'aidants de chaque sorte peuvent y répondre.
// Hébergement, transport et matériel sont proposés automatiquement aux volontaires (0011) ; le reste passe par une mission.
const besoinsAuto: Record<string, string> = {
  bloque: "Appelez la personne (danger : 112), puis envoyez la Protection civile ou des volontaires pour dégager l'accès",
  heb: 'Proposé tout seul au foyer volontaire le plus proche',
  transport: 'Proposé tout seul au volontaire avec véhicule le plus proche',
  materiel: 'Proposé tout seul au plus proche qui l’a déclaré ; sinon, à vous de choisir ; gros matériel : entreprises',
  eau: 'Mission envoyée aux volontaires dès que vous vous occupez de la demande',
  med: 'Mission envoyée aux volontaires dès que vous vous occupez de la demande',
}

function PanneauBesoins({ donnees, onChoisir, onMission }: { donnees: Donnees; onChoisir: (besoin: string) => void; onMission: (m: { titre: string; categorie: string }) => void }) {
  const ouvertes = donnees.demandes.filter((d) => d.statut !== 'close' && d.statut !== 'aide_organisee')
  return (
    <section className="mairie-panneau" aria-labelledby="titre-besoins">
      <h2 id="titre-besoins">Besoins à couvrir</h2>
      <p className="texte-doux" style={{ marginTop: -4 }}>
        Comment chaque besoin est réglé, et par qui. Cliquez sur « Qui peut aider » pour voir les noms. En rouge : personne ne peut aider,
        orientez vers un lieu d'accueil.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className="mairie-tableau" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th scope="col">Besoin</th>
              <th scope="col">Demandes</th>
              <th scope="col">Par qui</th>
              <th scope="col">Comment</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(correspondances)
              .filter((b) => b !== 'secours')
              .map((b) => {
                const concernees = ouvertes.filter((d) => (b === 'bloque' ? d.situation === 'bloque' : d.besoins.includes(b)))
                const personnes = concernees.reduce((n, d) => n + d.personnes, 0)
                const a = aidantsPour(b, donnees.volontaires, donnees.benevoles ?? [], donnees.entreprises ?? [])
                const total = a.volontaires.length + a.benevoles.length + a.entreprises.length
                const manque = concernees.length > 0 && total === 0
                const mission = correspondances[b].mission
                return (
                  <tr key={b} style={{ borderTop: '1px solid var(--bordure)' }}>
                    <th scope="row" style={{ padding: '8px 6px 8px 0', textAlign: 'left' }}>
                      <span className={`mairie-type mairie-type--${b}`}>{libelleBesoin(b)}</span>
                    </th>
                    <td style={{ padding: 6, fontWeight: concernees.length ? 800 : 400 }}>
                      {concernees.length}
                      {personnes > 0 && <span className="texte-doux" style={{ fontWeight: 400 }}> ({personnes} pers.)</span>}
                    </td>
                    <td style={{ padding: 6, color: manque ? 'var(--urgence-fonce)' : undefined, fontWeight: manque ? 800 : 400 }}>
                      <button type="button" className="mairie-lien-bouton" onClick={() => onChoisir(b)}>
                        Qui peut aider ({total})
                      </button>
                      <span className="texte-doux" style={{ display: 'block', fontWeight: 400, fontSize: 13 }}>
                        {[
                          `${a.volontaires.length} volontaire${a.volontaires.length > 1 ? 's' : ''}`,
                          `${a.benevoles.length} Protection civile`,
                          ...(correspondances[b].materiel.length ? [`${a.entreprises.length} entreprise${a.entreprises.length > 1 ? 's' : ''}`] : []),
                        ].join(' · ')}
                      </span>
                    </td>
                    <td style={{ padding: 6 }}>
                      <span className="texte-doux">{besoinsAuto[b]}</span>
                      {mission && concernees.length > 1 && (
                        <button type="button" className="mairie-lien-bouton" style={{ display: 'block' }} onClick={() => onMission(mission)}>
                          Une mission pour toutes ces demandes
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const libelleEntraide: Record<BesoinEntraide, { titre: string; aide: string; ressource: string }> = {
  transport: { titre: 'Transport', aide: 'véhicule', ressource: 'vehicule' },
  materiel: { titre: 'Matériel', aide: 'matériel', ressource: 'materiel' },
}

type PropsEntraides = { demandes: DemandeServeur[]; volontaires: Volontaire[]; entraides: Entraide[]; communeId: string }

// Transport et matériel : suivi des sollicitations automatiques, annulation, relance ou choix d'un volontaire
function PanneauEntraides({ demandes, volontaires, entraides, communeId }: PropsEntraides) {
  const { horsLigne } = useReseau()
  const [message, setMessage] = useState('')
  const lignes = demandes
    .filter((d) => d.statut !== 'close')
    .flatMap((d) => (['transport', 'materiel'] as BesoinEntraide[]).filter((b) => d.besoins.includes(b)).map((b) => ({ d, b })))
  const enCours = (e: Entraide) => e.statut === 'proposee' || e.statut === 'acceptee'
  const nom = (id: string) => {
    const v = volontaires.find((x) => x.auteur === id)
    return v ? [v.prenom, v.nom].filter(Boolean).join(' ') || 'Volontaire' : 'Volontaire'
  }

  const annuler = async (e: Entraide) => {
    if (!window.confirm('Annuler cette mise en relation ? Le volontaire sera prévenu dans son app.')) return
    const { error } = await serveur!.from('entraides').update({ statut: 'annulee' }).eq('id', e.id)
    setMessage(error ? "Échec : la mise en relation n'a pas été annulée." : 'Annulée. Relancez la recherche ou choisissez un volontaire.')
  }
  const relancer = async (demande: string) => {
    const { error } = await serveur!.rpc('relancer_entraides', { p_demande: demande })
    setMessage(error ? 'Échec de la relance.' : 'Recherche relancée.')
  }
  const proposer = async (demande: string, besoin: BesoinEntraide, aidant: string) => {
    if (!aidant) return
    const { error } = await serveur!.from('entraides').insert({ commune_id: communeId, demande_id: demande, besoin, aidant })
    setMessage(error ? 'Échec : une sollicitation est peut-être déjà en cours.' : 'Volontaire sollicité.')
  }

  return (
    <section className="mairie-panneau" aria-labelledby="titre-entraides">
      <h2 id="titre-entraides">Transport et matériel prêtés par des volontaires</h2>
      <p className="texte-doux" style={{ marginTop: -4 }}>
        Transport : proposé automatiquement au volontaire disponible le plus proche. Matériel : seulement à celui qui a déclaré ce qui est demandé ; sinon,
        choisissez vous-même. En cas de refus, le suivant est sollicité.
      </p>
      {lignes.length === 0 && <p className="texte-doux">Aucune demande de transport ou de matériel en cours.</p>}
      {lignes.map(({ d, b }) => {
        const e = entraides.find((x) => x.demande_id === d.id && x.besoin === b && enCours(x))
        const refus = entraides.filter((x) => x.demande_id === d.id && x.besoin === b && x.statut === 'refusee').length
        const deja = new Set(entraides.filter((x) => x.demande_id === d.id && x.besoin === b).map((x) => x.aidant))
        const candidats = (b === 'materiel' ? aidantsPourMateriel(d.materiels ?? [], volontaires, [], []).volontaires : volontaires.filter((v) => v.ressources.includes(libelleEntraide[b].ressource))).filter((v) => !deja.has(v.auteur))
        return (
          <article key={`${d.id}-${b}`} className="mairie-demande" style={{ borderLeftColor: d.personne_vulnerable ? 'var(--urgence)' : 'var(--bleu)' }}>
            <strong style={{ fontSize: 15 }}>
              {libelleEntraide[b].titre} · {d.reference} · {d.personnes} pers.{d.prenom ? ` · ${d.prenom}` : ''}
            </strong>
            {b === 'materiel' && <span>{d.materiels?.length ? `Demandé : ${d.materiels.join(', ')}` : 'Matériel non précisé : appelez l’habitant'}</span>}
            {e ? (
              <span className={`mairie-etiquette ${e.statut === 'acceptee' ? 'mairie-etiquette--ok' : ''}`} style={{ alignSelf: 'flex-start' }}>
                {e.statut === 'acceptee' ? `✓ Accepté par ${nom(e.aidant)}` : `Proposé à ${nom(e.aidant)} · réponse attendue`}
              </span>
            ) : (
              <span className="texte-doux">
                {candidats.length === 0 ? `Aucun volontaire disponible avec ${libelleEntraide[b].aide}` : 'En attente d’un volontaire'}
                {refus > 0 ? ` · ${refus} refus` : ''}
              </span>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {e ? (
                <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne} onClick={() => void annuler(e)}>
                  Annuler
                </button>
              ) : (
                <>
                  <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne} onClick={() => void relancer(d.id)}>
                    Relancer la recherche
                  </button>
                  {candidats.length > 0 && horsLigne && <AppelerVolontaires volontaires={candidats} />}
                  {candidats.length > 0 && !horsLigne && (
                    <select
                      className="mairie-champ"
                      aria-label={`Choisir un volontaire pour ${d.reference}`}
                      value=""
                      onChange={(ev) => void proposer(d.id, b, ev.target.value)}
                      style={{ maxWidth: 240 }}
                    >
                      <option value="">Choisir un volontaire…</option>
                      {candidats.map((v) => (
                        <option key={v.auteur} value={v.auteur}>
                          {nom(v.auteur)}
                          {b === 'materiel' && precisionsDe(v, 'materiel').length > 0 ? ` : ${precisionsDe(v, 'materiel').join(', ')}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>
          </article>
        )
      })}
      {message && (
        <p role="status" style={{ fontSize: 14 }}>
          {message}
        </p>
      )}
    </section>
  )
}

// Sans réseau : les premiers volontaires à appeler, à la place du choix qui passe par leur app
function AppelerVolontaires({ volontaires }: { volontaires: Volontaire[] }) {
  return volontaires
    .filter((v) => v.telephone)
    .slice(0, 3)
    .map((v) => (
      <a key={v.auteur} href={lienTelephone(v.telephone)} className="mairie-bouton">
        Appeler {v.prenom || 'le volontaire'} · {v.telephone}
      </a>
    ))
}

const actif = (h: Hebergement) => h.statut === 'proposee' || h.statut === 'acceptee'

// Places restantes : on retire les personnes déjà proposées ou accueillies chez ce foyer
function placesRestantes(v: Volontaire, hebergements: Hebergement[]) {
  return v.places_hebergement - hebergements.filter((h) => h.hebergeur === v.auteur && actif(h)).reduce((n, h) => n + h.personnes, 0)
}

type PropsHebergement = { demandes: DemandeServeur[]; volontaires: Volontaire[]; hebergements: Hebergement[]; communeId: string }

// Besoins et foyers face à face. Le serveur propose seul le foyer le plus proche ;
// la mairie supervise : elle peut changer de foyer ou relancer la recherche.
function PanneauHebergement({ demandes, volontaires, hebergements, communeId, auto, onAuto }: PropsHebergement & { auto: boolean; onAuto: () => void }) {
  const [messageAuto, setMessageAuto] = useState('')
  const { horsLigne } = useReseau()
  const basculerAuto = async () => {
    const { data, error } = await serveur!.from('communes').update({ hebergement_auto: !auto }).eq('id', communeId).select('id')
    setMessageAuto(error || !data?.length ? 'Non enregistré. Lancez d’abord la migration 0018 dans Supabase.' : '')
    onAuto()
  }
  const besoins = demandes.filter((d) => d.statut !== 'close' && (d.besoins.includes('heb') || hebergements.some((h) => h.demande_id === d.id && actif(h))))
  // Ceux qui accueillent déjà d'abord, puis ceux qui ont une réponse à donner, puis les disponibles
  const rang = (v: Volontaire) => {
    const siens = hebergements.filter((h) => h.hebergeur === v.auteur && actif(h))
    return siens.some((h) => h.statut === 'acceptee') ? 0 : siens.length > 0 ? 1 : 2
  }
  const foyers = volontaires.filter((v) => v.ressources.includes('heb')).sort((a, b) => rang(a) - rang(b))
  const reference = (id: string) => demandes.find((d) => d.id === id)?.reference ?? '?'
  return (
    <section className="mairie-panneau" aria-labelledby="titre-hebergement">
      <h2 id="titre-hebergement">Hébergement chez l'habitant</h2>
      <div className="mairie-reglage">
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong>Répartition automatique : {auto ? 'activée' : 'désactivée'}</strong>
          <span className="texte-doux">
            {auto
              ? "Chaque demande part seule au foyer disponible le plus proche. L'hébergeur accepte ou refuse ; la personne voit l'offre et peut demander un autre foyer, jusqu'à en trouver un qui lui convient."
              : 'Aucun foyer n’est sollicité tout seul : vous proposez vous-même un foyer pour chaque demande.'}
          </span>
        </span>
        <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne} onClick={() => void basculerAuto()}>
          {auto ? 'Désactiver' : 'Activer'}
        </button>
      </div>
      {messageAuto && <p role="status" style={{ fontSize: 14 }}>{messageAuto}</p>}
      <div className="mairie-face-a-face">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ fontSize: 15 }}>
            Besoins <span className="mairie-etiquette">{besoins.length}</span>
          </h3>
          {besoins.length === 0 && <p className="texte-doux">Aucune demande d'hébergement en cours.</p>}
          {besoins.map((d) => (
            <article key={d.id} className="mairie-demande" style={{ borderLeftColor: d.personne_vulnerable ? 'var(--urgence)' : 'var(--bleu)' }}>
              <strong style={{ fontSize: 15 }}>
                {d.reference} · {d.personnes} personne{d.personnes > 1 ? 's' : ''}
                {d.prenom ? ` · ${d.prenom}` : ''}
              </strong>
              {d.personne_vulnerable && <span className="mairie-etiquette mairie-etiquette--urgent" style={{ alignSelf: 'flex-start' }}>Personne vulnérable</span>}
              <HebergementDemande demande={d} volontaires={volontaires} hebergements={hebergements} communeId={communeId} />
            </article>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ fontSize: 15 }}>
            Foyers d'accueil <span className="mairie-etiquette">{foyers.length}</span>
          </h3>
          {foyers.length === 0 && <p className="texte-doux">Aucun volontaire ne propose d'hébergement pour l'instant.</p>}
          {foyers.map((v) => {
            const accueils = hebergements.filter((h) => h.hebergeur === v.auteur && actif(h))
            const restantes = placesRestantes(v, hebergements)
            return (
              <article key={v.auteur} className="mairie-demande" style={{ borderLeftColor: restantes > 0 ? 'var(--bleu)' : 'var(--bordure)' }}>
                <strong style={{ fontSize: 15 }}>
                  {v.prenom || 'Volontaire'} ·{' '}
                  {v.places_hebergement === 0
                    ? 'nombre de places non transmis'
                    : `${restantes}/${v.places_hebergement} place${v.places_hebergement > 1 ? 's' : ''} libre${restantes > 1 ? 's' : ''}`}
                </strong>
                <span className="texte-doux">{v.adresse || 'Adresse non renseignée'}</span>
                {accueils.map((h) => (
                  <span key={h.id} className={`mairie-etiquette ${h.statut === 'acceptee' ? 'mairie-etiquette--ok' : ''}`} style={{ alignSelf: 'flex-start' }}>
                    {h.statut === 'acceptee' ? '✓ Accueille' : 'Sollicité pour'} {reference(h.demande_id)} · {h.personnes} pers.
                    {h.statut === 'proposee' ? ' · réponse attendue' : ''}
                  </span>
                ))}
                {v.telephone && (
                  <a href={lienTelephone(v.telephone)} style={{ fontSize: 14, fontWeight: 600 }}>
                    Appeler le {v.telephone}
                  </a>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// Suivi d'une demande : foyer proposé ou accepté, changement de foyer, relance de la recherche
function HebergementDemande({ demande, volontaires, hebergements, communeId, onAgir }: { demande: DemandeServeur; volontaires: Volontaire[]; hebergements: Hebergement[]; communeId: string; onAgir?: () => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [message, setMessage] = useState('')
  const { horsLigne } = useReseau()
  const lies = hebergements.filter((h) => h.demande_id === demande.id)
  const enCours = lies.find(actif)
  const refus = new Set(lies.filter((h) => h.statut === 'refusee').map((h) => h.hebergeur))
  // Offres que la personne a déclinées : ces foyers ne lui sont plus proposés
  const declines = new Set(lies.filter((h) => h.statut === 'declinee').map((h) => h.hebergeur))
  const position = coordonneesDemande(demande)
  const nom = (auteur: string) => volontaires.find((v) => v.auteur === auteur)

  const restantes = (v: Volontaire) => placesRestantes(v, hebergements)
  const distance = (v: Volontaire) => (position && v.lat !== null && v.lng !== null ? distanceMetres(position, { lat: v.lat, lng: v.lng }) : null)
  const candidats = volontaires
    .filter((v) => v.ressources.includes('heb') && !refus.has(v.auteur) && !declines.has(v.auteur) && restantes(v) >= demande.personnes)
    .sort((a, b) => (distance(a) ?? Infinity) - (distance(b) ?? Infinity))

  const proposer = async (v: Volontaire) => {
    onAgir?.()
    setMessage('')
    const { error } = await serveur!
      .from('hebergements')
      .insert({ commune_id: communeId, demande_id: demande.id, hebergeur: v.auteur, personnes: Math.min(demande.personnes, 20) })
    if (error) setMessage("La proposition n'a pas pu être envoyée. Réessayez.")
    else setOuvert(false)
  }

  // Annulée par la mairie : pas de relance automatique, elle choisit la suite
  const changer = async (h: Hebergement) => {
    if (!window.confirm("Retirer ce foyer ? L'hébergeur et la personne ne verront plus les coordonnées. Vous choisirez ensuite un autre foyer.")) return
    await serveur!.from('hebergements').update({ statut: 'annulee' }).eq('id', h.id)
    setOuvert(true)
  }

  const relancer = async () => {
    onAgir?.()
    setMessage('')
    const { error } = await serveur!.rpc('relancer_hebergement', { p_demande: demande.id })
    if (error) setMessage("La relance n'a pas pu être envoyée. Réessayez.")
    else setOuvert(false)
  }

  if (enCours) {
    const v = nom(enCours.hebergeur)
    return (
      <div style={{ fontSize: 14, display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--bleu-voile)', borderRadius: 10, padding: '8px 10px' }}>
        <span className={`mairie-etiquette ${enCours.statut === 'acceptee' ? 'mairie-etiquette--ok' : ''}`} style={{ alignSelf: 'flex-start' }}>
          {enCours.statut === 'acceptee' ? `✓ Hébergé chez ${v?.prenom || 'un volontaire'}` : `En attente de la réponse de ${v?.prenom || 'un volontaire'}`}
        </span>
        <span>
          {v?.adresse || 'Adresse non renseignée'}
          {enCours.statut === 'acceptee' ? ' · coordonnées échangées avec la personne' : ''}
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {v?.telephone && (
            <a href={lienTelephone(v.telephone)} className="mairie-bouton" style={{ textDecoration: 'none' }}>
              Appeler l'hébergeur
            </a>
          )}
          <button type="button" className="mairie-bouton" data-reseau="bloque" disabled={horsLigne} onClick={() => void changer(enCours)}>
            Changer de foyer
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ fontSize: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {refus.size > 0 && (
        <span className="texte-doux">
          Refusé par : {[...refus].map((a) => nom(a)?.prenom || 'un volontaire').join(', ')}
        </span>
      )}
      {declines.size > 0 && (
        <span className="texte-doux">
          Ne convenait pas à la personne : {[...declines].map((a) => nom(a)?.prenom || 'un volontaire').join(', ')}
        </span>
      )}
      <span>
        <strong>Hébergement :</strong> {candidats.length === 0 ? 'aucun foyer disponible pour le moment, la recherche reprendra dès qu’un foyer se déclare' : 'aucun foyer sollicité'}
      </span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {/* Comme le serveur : jamais deux fois le même foyer pour une demande */}
        {candidats.some((v) => !lies.some((h) => h.hebergeur === v.auteur)) && (
          <button type="button" className="mairie-bouton mairie-bouton--principal" data-reseau="bloque" disabled={horsLigne} onClick={() => void relancer()}>
            Proposer au plus proche
          </button>
        )}
        <button type="button" className="mairie-bouton" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {ouvert ? 'Fermer la liste' : horsLigne ? 'Voir les foyers à appeler' : 'Choisir un foyer'}
        </button>
      </div>
      {ouvert && (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {candidats.length === 0 && (
            <li className="texte-doux">
              Aucun foyer disponible avec {demande.personnes} place{demande.personnes > 1 ? 's' : ''}. Orientez vers un centre d'accueil.
            </li>
          )}
          {candidats.map((v) => {
            const m = distance(v)
            return (
              <li key={v.auteur} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', border: '1px solid var(--bordure)', borderRadius: 10, padding: '6px 10px' }}>
                <span>
                  <strong>{v.prenom || 'Volontaire'}</strong> · {restantes(v)} place{restantes(v) > 1 ? 's' : ''}
                  {m !== null ? ` · ${distanceLisible(m)}` : ''}
                  <br />
                  <span className="texte-doux">{v.adresse || 'Adresse non renseignée'}</span>
                </span>
                {horsLigne ? (
                  v.telephone && (
                    <a href={lienTelephone(v.telephone)} className="mairie-bouton" onClick={onAgir}>
                      Appeler · {v.telephone}
                    </a>
                  )
                ) : (
                  <button type="button" className="mairie-bouton mairie-bouton--principal" onClick={() => void proposer(v)}>
                    Proposer
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {message && <span role="alert" style={{ color: 'var(--urgence-fonce)', fontWeight: 600 }}>{message}</span>}
    </div>
  )
}

// Deux sortes de missions, rangées à part (migration 0027) :
// une action collective à un endroit, pour plusieurs volontaires ; ou l'aide à un habitant précis.

const consignesSecurite = "N'entrez jamais dans une zone inondée. Suivez uniquement les consignes du coordinateur."
const missionVide = {
  collective: {
    titre: '',
    rendez_vous: '',
    duree: '2 h',
    lieu: '',
    coordinateur: '',
    categorie: 'mainoeuvre',
    places: '6',
    demande: '',
    consignes: consignesSecurite,
  },
  personne: {
    titre: '',
    rendez_vous: 'Dès que possible',
    duree: '',
    lieu: lieuCellule,
    coordinateur: '',
    categorie: 'vehicule',
    places: '1',
    demande: '',
    consignes: "Quand vous acceptez, la cellule de crise vous appelle avec l'adresse. " + consignesSecurite,
  },
}
type FormMission = (typeof missionVide)['collective']

// L'hébergement passe par la mise en relation automatique, pas par une mission
const categoriesMission = listeRessources.filter((r) => r.id !== 'heb')

type ModeleMission = { titre: string; categorie: string; numero: number }
type PropsMissions = {
  missions: MissionServeur[]
  reponses: Reponse[]
  volontaires: Volontaire[]
  benevoles: Benevole[]
  demandes: DemandeServeur[]
  communeId: string
  coordinateurNom: string
  modele: ModeleMission | null
}

const champ = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, fontWeight: 600 } as const

function PanneauMissions({ missions, reponses, volontaires, benevoles, demandes, communeId, coordinateurNom, modele }: PropsMissions) {
  // Le modèle vient de « Besoins à couvrir » (eau, médicaments) : une aide aux personnes
  const [forme, setForme] = useState<NatureMission | null>(modele ? 'personne' : null)
  const [mission, setMission] = useState<FormMission>(
    modele ? { ...missionVide.personne, titre: modele.titre, categorie: modele.categorie, coordinateur: coordinateurNom } : missionVide.collective,
  )
  const [texteAdresse, setTexteAdresse] = useState('')
  const [adresse, setAdresse] = useState<ResultatAdresse | null>(null)
  const [message, setMessage] = useState('')
  const { horsLigne } = useReseau()

  const ouvrir = (n: NatureMission) => {
    setForme(n)
    setMission({ ...missionVide[n], coordinateur: coordinateurNom })
    setAdresse(null)
    setTexteAdresse('')
    setMessage('')
  }

  const ouvertes = demandes.filter((d) => d.statut === 'transmise' || d.statut === 'prise_en_charge')

  const proposer = async (e: FormEvent) => {
    e.preventDefault()
    if (!forme) return
    const places = Math.max(1, Math.min(500, Number(mission.places) || 1))
    const demande = ouvertes.find((d) => d.id === mission.demande)
    const base = {
      commune_id: communeId,
      titre: (mission.titre.trim() + (demande ? ` · ${demande.reference}` : '')).slice(0, 140),
      rendez_vous: mission.rendez_vous.trim(),
      duree: mission.duree.trim(),
      // Jamais l'adresse de l'habitant dans une mission : elle part à plusieurs volontaires
      lieu: forme === 'personne' ? lieuCellule : mission.lieu.trim(),
      coordinateur: mission.coordinateur.trim(),
      categorie: mission.categorie,
      ressource: libelleRessource(mission.categorie),
      equipe: `${places} volontaire${places > 1 ? 's' : ''}`,
      consignes: (demande ? `Pour ${demande.personnes} personne${demande.personnes > 1 ? 's' : ''}. ` : '') + mission.consignes.trim(),
      ...(forme === 'collective' && adresse ? { adresse: adresse.libelle, lat: adresse.lat, lng: adresse.lng } : {}),
    }
    const complet = { ...base, nature: forme, places, ...(demande ? { demande_id: demande.id } : {}) }
    // Colonnes de la migration 0027 absentes : la mission part quand même
    const r = await envoyer({ table: 'missions', type: 'insert', valeur: complet, repli: ['nature', 'places', 'demande_id'], libelle: `Mission aux volontaires : ${base.titre}`, relire: true })
    if (r.erreur) return setMessage("Échec : la mission n'a pas été proposée.")
    if (r.differe) {
      setMessage('Mission préparée : les volontaires ne sont pas prévenus. Appelez-les si c’est urgent. Vous la relirez avant l’envoi, au retour du réseau.')
      setForme(null)
      return
    }
    setMessage(
      forme === 'collective'
        ? `Action proposée aux volontaires qui offrent : ${libelleRessource(mission.categorie)}. Vous voyez ci-dessus qui vient.`
        : `Mission proposée aux volontaires qui offrent : ${libelleRessource(mission.categorie)}. Appelez celui qui accepte pour lui donner l'adresse.`,
    )
    setForme(null)
  }

  const clore = async (m: MissionServeur) => {
    if (!window.confirm(`Clore « ${m.titre} » ? Elle disparaîtra de l'app des volontaires.`)) return
    const r = await envoyer({ table: 'missions', type: 'update', cible: m.id, valeur: { active: false }, libelle: `Mission close : ${m.titre}` })
    setMessage(phrase(r, 'Échec : la mission est toujours ouverte.', ''))
  }

  const valide =
    forme !== null &&
    mission.titre.trim().length >= 3 &&
    mission.rendez_vous.trim() !== '' &&
    (forme === 'personne' || (mission.lieu.trim() !== '' && Number(mission.places) >= 1 && (adresse !== null || texteAdresse.trim() === '')))

  const fiche = (m: MissionServeur) => {
    const concernes = volontaires.filter((v) => m.categorie === '' || v.ressources.includes(m.categorie)).length
    const acceptees = reponses.filter((r) => r.mission_id === m.id && r.reponse === 'acceptee')
    const refusees = reponses.filter((r) => r.mission_id === m.id && r.reponse === 'refusee').length
    const collective = natureMission(m) === 'collective'
    const voulu = m.places ?? (Number.parseInt(m.equipe, 10) || null)
    return (
      <div key={m.id} className="mairie-mission">
        <strong style={{ fontSize: 16 }}>{m.titre}</strong>
        <EnAttente table="missions" cible={m.id} texte={() => 'Pas encore envoyée : les volontaires ne sont pas prévenus.'} />
        <span className="texte-doux">
          {m.rendez_vous}
          {collective ? ` · ${m.lieu}${m.adresse ? ` (${m.adresse})` : ''}` : ' · adresse donnée par téléphone'}
          {m.duree ? ` · ${m.duree}` : ''}
        </span>
        <span className="texte-doux">
          Pour : {m.categorie ? libelleRessource(m.categorie) : 'tous les volontaires'} · {concernes} volontaire{concernes > 1 ? 's' : ''} disponible
          {concernes > 1 ? 's' : ''} de ce type
        </span>
        {collective && voulu ? (
          <div className="mairie-jauge" aria-label={`${acceptees.length} volontaires sur ${voulu}`}>
            <span style={{ width: `${Math.min(100, (acceptees.length / voulu) * 100)}%` }} />
          </div>
        ) : null}
        <span style={{ fontSize: 15 }}>
          <strong>
            {acceptees.length}
            {collective && voulu ? ` sur ${voulu}` : ''}
          </strong>{' '}
          volontaire{acceptees.length > 1 ? 's' : ''} confirmé{acceptees.length > 1 ? 's' : ''}
          {acceptees.length > 0 && ` : ${acceptees.map((r) => r.prenom || 'anonyme').join(', ')}`}
          {refusees > 0 && ` · ${refusees} indisponible${refusees > 1 ? 's' : ''}`}
        </span>
        {!collective && acceptees.length > 0 && (
          <span className="mairie-retour" style={{ margin: 0 }}>
            Appelez {acceptees[0].prenom || 'le volontaire'} pour lui donner l’adresse de l’habitant.
          </span>
        )}
        <RenfortsMission mission={m} benevoles={benevoles} />
        <button type="button" className="mairie-bouton" data-reseau="differe" style={{ alignSelf: 'flex-start' }} onClick={() => void clore(m)}>
          {collective ? 'Clore l’action' : 'Clore la mission'}
        </button>
      </div>
    )
  }

  const collectives = missions.filter((m) => natureMission(m) === 'collective')
  const personnes = missions.filter((m) => natureMission(m) === 'personne')

  const formulaire = forme && (
    <form onSubmit={proposer} className="mairie-formulaire-mission">
      <h3 style={{ margin: 0, fontSize: 18 }}>{forme === 'collective' ? 'Nouvelle action collective' : 'Nouvelle aide à une personne'}</h3>
      <p className="texte-doux" style={{ margin: 0 }}>
        {forme === 'collective'
          ? 'Un rendez-vous à un endroit, pour plusieurs volontaires : sacs de sable, distribution d’eau, nettoyage.'
          : 'Un volontaire pour un habitant précis : lui apporter de l’eau, ses médicaments, le conduire. Son adresse n’est jamais dans la mission.'}
      </p>
      {forme === 'personne' && (
        <label style={champ}>
          Pour quelle demande ? (facultatif)
          <select className="mairie-champ" value={mission.demande} onChange={(e) => setMission({ ...mission, demande: e.target.value })}>
            <option value="">Aucune demande précise</option>
            {ouvertes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.reference} · {d.prenom || 'habitant'} · {d.personnes} pers.
              </option>
            ))}
          </select>
        </label>
      )}
      <label style={champ}>
        {forme === 'collective' ? 'Que faut-il faire ?' : 'Quelle aide ?'}
        <input
          className="mairie-champ"
          value={mission.titre}
          maxLength={120}
          placeholder={forme === 'collective' ? 'Remplir des sacs de sable' : 'Apporter de l’eau potable'}
          onChange={(e) => setMission({ ...mission, titre: e.target.value })}
        />
      </label>
      <label style={champ}>
        Type d'aide demandée
        <select className="mairie-champ" value={mission.categorie} onChange={(e) => setMission({ ...mission, categorie: e.target.value })}>
          {categoriesMission.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <span className="texte-doux" style={{ fontWeight: 400 }}>
          Seuls les volontaires qui proposent ce type d'aide la reçoivent.
        </span>
      </label>
      <div className="mairie-champs-ligne">
        <label style={champ}>
          {forme === 'collective' ? 'Heure de rendez-vous' : 'Quand ?'}
          <input className="mairie-champ" value={mission.rendez_vous} maxLength={60} placeholder="15:00" onChange={(e) => setMission({ ...mission, rendez_vous: e.target.value })} />
        </label>
        {forme === 'collective' && (
          <label style={champ}>
            Volontaires recherchés
            <input className="mairie-champ" type="number" min={1} max={500} value={mission.places} onChange={(e) => setMission({ ...mission, places: e.target.value })} />
          </label>
        )}
        <label style={champ}>
          Durée estimée
          <input className="mairie-champ" value={mission.duree} maxLength={40} onChange={(e) => setMission({ ...mission, duree: e.target.value })} />
        </label>
      </div>
      {forme === 'collective' && (
        <>
          <label style={champ}>
            Point de rendez-vous
            <input className="mairie-champ" value={mission.lieu} maxLength={140} placeholder="Gymnase, parvis de la mairie…" onChange={(e) => setMission({ ...mission, lieu: e.target.value })} />
          </label>
          <ChampAdresse onChoix={setAdresse} onTexte={setTexteAdresse} libelleChamp="Adresse du rendez-vous (pour la carte et l'itinéraire)" />
        </>
      )}
      <label style={champ}>
        {forme === 'collective' ? 'Coordinateur sur place' : 'Qui appelle le volontaire ?'}
        <input className="mairie-champ" value={mission.coordinateur} maxLength={80} onChange={(e) => setMission({ ...mission, coordinateur: e.target.value })} />
      </label>
      <label style={champ}>
        Consignes de sécurité
        <textarea className="mairie-champ" value={mission.consignes} maxLength={400} onChange={(e) => setMission({ ...mission, consignes: e.target.value })} />
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="submit" className="mairie-bouton mairie-bouton--principal" disabled={!valide}>
          {horsLigne ? 'Préparer la mission' : 'Proposer aux volontaires'}
        </button>
        <button type="button" className="mairie-bouton" onClick={() => setForme(null)}>
          Annuler
        </button>
      </div>
    </form>
  )

  return (
    <>
      <section className="mairie-panneau" aria-labelledby="titre-collectives">
        <h2 id="titre-collectives">Actions collectives</h2>
        <p className="texte-doux" style={{ marginTop: -4 }}>
          Un rendez-vous à un endroit, pour plusieurs volontaires. Ajoutez-y des bénévoles de la Protection civile si besoin.
        </p>
        {collectives.length === 0 && <p className="texte-doux">Aucune action en cours.</p>}
        {collectives.map(fiche)}
        {forme === 'collective' ? (
          formulaire
        ) : (
          <button type="button" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start' }} onClick={() => ouvrir('collective')}>
            Nouvelle action collective
          </button>
        )}
      </section>
      <section className="mairie-panneau" aria-labelledby="titre-aide-personne">
        <h2 id="titre-aide-personne">Aide à une personne</h2>
        <p className="texte-doux" style={{ marginTop: -4 }}>
          Un volontaire pour un habitant précis. L'adresse n'est jamais envoyée : vous la donnez par téléphone à celui qui accepte.
          Les entreprises ne font pas de mission : sollicitez leur matériel dans « Qui peut aider ».
        </p>
        {personnes.length === 0 && <p className="texte-doux">Aucune mission en cours.</p>}
        {personnes.map(fiche)}
        {forme === 'personne' ? (
          formulaire
        ) : (
          <button type="button" className="mairie-bouton mairie-bouton--principal" style={{ alignSelf: 'flex-start' }} onClick={() => ouvrir('personne')}>
            Nouvelle aide à une personne
          </button>
        )}
      </section>
      {message && (
        <p role="status" className="mairie-retour">
          {message}
        </p>
      )}
    </>
  )
}

function PanneauJournal({ journal, lienTout = false }: { journal: Evenement[]; lienTout?: boolean }) {
  return (
    <section className="mairie-panneau" aria-labelledby="titre-journal">
      <h2 id="titre-journal">{lienTout ? 'Dernières actions' : 'Journal'}</h2>
      {journal.length === 0 && <p className="texte-doux">Aucune action enregistrée.</p>}
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {journal.map((j) => (
          <li key={j.id} style={{ fontSize: 13 }}>
            <span className="texte-doux">{heure(j.created_at)}</span> · {libelleAction[j.action] ?? j.action}
            {j.details.demande ? ` ${j.details.demande}` : ''}
            {j.details.vers ? ` → ${libelleStatut[j.details.vers as StatutDemande] ?? j.details.vers}` : ''}
            {j.details.titre && j.action !== 'statut_demande' ? ` : ${j.details.titre}` : ''}
          </li>
        ))}
      </ul>
      {lienTout && journal.length > 0 && (
        <Link to="/mairie/bilan" style={{ fontSize: 14 }}>
          Tout le journal
        </Link>
      )}
    </section>
  )
}

