#!/usr/bin/env python3
"""Prépare public/risques/<département>.json : combien de fois chaque commune a été reconnue en état de
catastrophe naturelle, par type d'événement. L'app lit un petit fichier embarqué : pas de service extérieur
à interroger (Géorisques peut être en panne).

Source : « Arrêtés de catastrophe naturelle par commune », TACCT d'après la base nationale GASPAR, Licence Ouverte 2.0
https://www.data.gouv.fr/datasets/arretes-de-catastrophe-naturelle-par-commune
Mise à jour : télécharger catnat.csv depuis cette page, puis  python3 scripts/risques-communes.py catnat.csv
"""
import collections
import csv
import json
import pathlib
import sys

# Retrait-gonflement des argiles : même phénomène que la sécheresse (maisons fissurées)
TYPES = {
    'Inondations': 'inondation',
    'Mouvements de terrain': 'terrain',
    'Sécheresse': 'secheresse',
    'Retrait-gonflement des argiles': 'secheresse',
    'Cyclones / Tempêtes': 'tempete',
    'Grêle / neige': 'neige',
    'Avalanche': 'avalanche',
    'Divers': 'divers',
}

sortie = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'risques'
sortie.mkdir(parents=True, exist_ok=True)
communes = collections.defaultdict(lambda: {'nom': '', 'evenements': collections.defaultdict(set)})
dernier = ''
with open(sys.argv[1], encoding='utf-8', newline='') as f:
    for ligne in csv.reader(f, delimiter=';'):
        code, nom, type_, debut, fin, arrete = ligne[1], ligne[2], ligne[12], ligne[13][:10], ligne[14][:10], ligne[15][:10]
        communes[code]['nom'] = nom
        # Le fichier répète parfois un événement : on compte des dates différentes
        communes[code]['evenements'][TYPES[type_]].add((debut, fin))
        dernier = max(dernier, arrete)

departements = collections.defaultdict(dict)
for code, c in sorted(communes.items()):
    total = len(set().union(*c['evenements'].values()))
    types = sorted(([t, len(d), int(max(x[0] for x in d)[:4])] for t, d in c['evenements'].items()), key=lambda x: (-x[1], x[0]))
    departements[code[:3] if code.startswith('97') else code[:2]][code] = [c['nom'], total, types]

for dep, liste in departements.items():
    (sortie / f'{dep}.json').write_text(json.dumps({'jusqu': dernier, 'communes': liste}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'{len(communes)} communes, {len(departements)} départements, arrêtés jusqu’au {dernier}')
