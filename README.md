# windy-plugin-qc-climat

Plugin Windy (ordinateur) qui affiche les stations du Réseau de surveillance du climat du Québec (RSCQ) :
température maximale, minimale et moyenne, précipitation, pluie, neige estimée et neige au sol.

Un clic sur une station ouvre le résumé des 24 dernières heures ; le détail heure par heure s'affiche dans le panneau.

## Comment ça marche

```
GeoJSON 24 h (Données Québec) ──► GitHub Actions (chaque heure, à :30) ──► docs/stations.json
                                                                             │ GitHub Pages
                                                                             ▼
                                                                     plugin Windy (navigateur)
```

Le navigateur ne peut pas lire le GeoJSON directement (aucun en-tête CORS), d'où l'étape GitHub Actions.
GitHub peut retarder une tâche planifiée.

## Règles de calcul

- **24 h** : les 24 heures qui se terminent à la mesure la plus récente du fichier (heure normale de l'Est).
- **Tmax / Tmin** : extrêmes des valeurs horaires ; **Tmoy** : moyenne des moyennes horaires.
- **Précipitation, pluie, neige** : sommes. **Neige au sol** : dernière mesure.
- **Neige estimée** : 1 mm d'équivalent en eau = 1 cm.
- **`*`** : valeur estimée, incomplète (moins de 24 heures) ou forcée.

## Liste des stations

`collector/station-ids.json` : stations ayant transmis une neige au sol entre le 5 novembre et le 5 décembre 2026,
plus six stations choisies. Une station sans donnée depuis 24 h n'apparaît pas.

## Développement

```sh
npm install
npm start       # puis charger https://localhost:9999/plugin.js dans https://www.windy.com/developer-mode
npm test
npm run build
npm run collect # met à jour docs/stations.json (réseau requis)
```

## Source des données

RSCQ, MELCCFP, [Données Québec](https://www.donneesquebec.ca/recherche/dataset/rscq-donnees-meteorologiques-horaires-recentes),
licence CC-BY 4.0. Données préliminaires, sans garantie.
