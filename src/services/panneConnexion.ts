// Supabase donne le même nom d'erreur (AuthRetryableFetchError) à une coupure Internet et à une panne du serveur.
// Seul le statut les sépare : 0 = aucune réponse reçue, 500 et plus = le serveur a répondu mais il est en panne
// (par exemple quand l'envoi d'e-mails est refusé).
export function panneConnexion(erreur: { name: string; status?: number } | null): 'reseau' | 'serveur' | null {
  if (erreur?.name !== 'AuthRetryableFetchError') return null
  return erreur.status ? 'serveur' : 'reseau'
}
