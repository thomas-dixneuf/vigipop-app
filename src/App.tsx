import { useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import AccesProtege from './components/AccesProtege.tsx'
import Accueil from './screens/Accueil.tsx'
import Aider from './screens/Aider.tsx'
import Code from './screens/Code.tsx'
import Connexion from './screens/Connexion.tsx'
import Confirmation from './screens/Confirmation.tsx'
import Lancement from './screens/Lancement.tsx'
import MairieApp from './mairie/MairieApp.tsx'
import Inscription from './screens/Inscription.tsx'
import Mission from './screens/Mission.tsx'
import Pourquoi from './screens/Pourquoi.tsx'
import Plan from './screens/Plan.tsx'
import Preparer from './screens/Preparer.tsx'
import Profil from './screens/Profil.tsx'
import MesInfos from './screens/MesInfos.tsx'
import Carte from './screens/Carte.tsx'
import Entraide from './screens/Entraide.tsx'
import Notifications from './screens/Notifications.tsx'
import Notifieur from './components/Notifieur.tsx'
import BandeauDemo from './components/BandeauDemo.tsx'
import { serveurLocal } from './services/serveur.ts'
import BandeauHorsLigne from './components/BandeauHorsLigne.tsx'
import Signaler from './screens/Signaler.tsx'
import Relais from './screens/Relais.tsx'
import { ecouterPartage, reprendreMairie } from './relais/relais.ts'
import { relaisDisponible } from './relais/transport.ts'

// dansPresentation : la vue côte à côte affiche déjà le bandeau « Démonstration » dans son en-tête
export default function App({ dansPresentation = false }: { dansPresentation?: boolean }) {
  const navigate = useNavigate()
  // SMS partagé vers VigiPop par un agent de la mairie : l'écran du relais le montre avant de le transmettre
  useEffect(() => {
    if (!relaisDisponible) return
    reprendreMairie()
    return ecouterPartage(() => navigate('/relais'))
  }, [navigate])
  return (
    <>
    {serveurLocal && !dansPresentation && <BandeauDemo />}
    <Notifieur />
    <BandeauHorsLigne />
    <Routes>
      <Route path="/" element={<Lancement />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/code" element={<Code />} />
      <Route path="/pourquoi/:etape" element={<Pourquoi />} />
      {/* Sans compte : accessible seulement en mode crise, pour ne jamais bloquer un appel à l'aide */}
      <Route path="/accueil" element={<AccesProtege><Accueil /></AccesProtege>} />
      <Route path="/signaler" element={<AccesProtege><Signaler /></AccesProtege>} />
      <Route path="/demande" element={<AccesProtege><Confirmation /></AccesProtege>} />
      {/* La carte des secours reste consultable sans compte, avant même une crise */}
      <Route path="/carte" element={<Carte />} />
      {/* Se préparer : ouvert à tous, sans compte ; tout reste sur le téléphone */}
      <Route path="/preparer" element={<Preparer />} />
      <Route path="/preparer/plan" element={<Plan />} />
      {/* Entraide : visible en crise sans compte (pour inviter à en créer un), proposer son aide exige un compte */}
      <Route path="/entraide" element={<AccesProtege><Entraide /></AccesProtege>} />
      <Route path="/profil" element={<AccesProtege><Profil /></AccesProtege>} />
      <Route path="/profil/infos" element={<AccesProtege compteObligatoire><MesInfos /></AccesProtege>} />
      {/* Relais entre téléphones sans Internet (Android) : ouvert à tous, il ne montre aucune donnée */}
      <Route path="/relais" element={<Relais />} />
      <Route path="/notifications" element={<AccesProtege><Notifications /></AccesProtege>} />
      {/* Se proposer comme volontaire demande toujours un compte : la mairie doit savoir qui vient */}
      <Route path="/aider" element={<AccesProtege compteObligatoire><Aider /></AccesProtege>} />
      <Route path="/mission" element={<AccesProtege compteObligatoire><Mission /></AccesProtege>} />
      {/* Espace mairie : tableau de bord des coordinateurs (compte e-mail + mot de passe) */}
      <Route path="/mairie/*" element={<MairieApp />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}
