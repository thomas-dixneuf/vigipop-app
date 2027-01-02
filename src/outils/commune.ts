// Commune choisie à l'inscription : « Cholet (49300) » → « Cholet »
export function nomDeCommune(libelle: string): string {
  return libelle.replace(/\s*\(.*\)\s*$/, '').trim()
}

const cle = (nom: string) =>
  nomDeCommune(nom)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[-'’\s]+/g, ' ')
    .trim()
    .toLowerCase()

export function memeCommune(a: string, b: string): boolean {
  return cle(a) !== '' && cle(a) === cle(b)
}

// Commune inventée de la démonstration (ou nom entre crochets) : toute commune choisie y est rattachée
export const communeFictive = (nom: string) => nom.trim().startsWith('[') || memeCommune(nom, 'Rivebelle')

// La mairie qui utilise VigiPop est-elle celle de l'habitant ? Commune non renseignée (ancien compte) : oui, comme avant.
export function rattacheA(habitant: { commune: string; pays?: string }, nomPartenaire: string): boolean {
  if (!habitant.commune || communeFictive(nomPartenaire)) return true
  return (habitant.pays ?? 'FR') === 'FR' && memeCommune(habitant.commune, nomPartenaire)
}
