# Stations météo Qc

[![On GitHub's Eye View](https://img.shields.io/badge/on-GitHub's_Eye_View-39d0ff)](https://johnnythetank.github.io/githubs-eye-view/#layers=quebec-snow-depth)

**Les observations des stations météo du Québec, sur la carte de [Windy](https://www.windy.com).** Le plugin affiche
les mesures des 24 dernières heures du Réseau de surveillance du climat du Québec (RSCQ) : température, précipitation,
pluie, neige et neige au sol. Les couleurs suivent la variable choisie, et un clic sur une station ouvre son
résumé et son détail heure par heure.

## Fonctionnalités

- **Une variable à la fois sur la carte**, choisie dans le panneau : température maximale, minimale et moyenne,
  précipitation totale, pluie, neige estimée, neige au sol et vent.
- **Des échelles de couleur adaptées à chaque variable**, reprises dans la légende du panneau : les températures du bleu
  au rouge ; la précipitation, la pluie, la neige et la neige au sol selon les classes de l'échelle du RSCQ.
- **Le vent** : la puce « Vent » colore chaque station selon la classe de vitesse de l'OGRS 2024 (calme, léger, modéré,
  fort, extrême), avec une flèche qui indique le sens du déplacement du vent. La carte montre la dernière mesure
  horaire ; la fenêtre de la station donne la vitesse moyenne, la vitesse maximale et la direction d'où vient le vent
  (8 points cardinaux).
- **Un point par station** à l'échelle de la province, qui devient une pastille avec la valeur en zoomant.
- **Un résumé de 24 heures** dans la fenêtre de la station : nom, altitude, numéro de station et toutes les variables.
- **Le détail heure par heure** dans le panneau, pour la station consultée (ordinateur).
- **Un astérisque (\*)** marque une valeur estimée, incomplète (moins de 24 heures de mesures) ou forcée.

Une station sans valeur pour la variable choisie n'apparaît pas sur la carte.

## Installation

Le plugin est en test et n'est pas encore dans la galerie de Windy. Il s'installe à partir d'une adresse qui contient le
numéro de version : après chaque mise à jour, il faut installer la nouvelle adresse pour obtenir la nouvelle version.
Une fois installé, il s'ouvre depuis le menu de Windy.

## Comment ça marche

```
GeoJSON 24 h (Données Québec) ──► GitHub Actions (chaque heure, à :25) ──► docs/stations.json
                                                                             │ GitHub Pages
                                                                             ▼
                                                                     plugin Windy (navigateur)
```

Le navigateur ne peut pas lire le fichier de Données Québec directement (le serveur n'envoie pas les en-têtes CORS).
Une tâche GitHub Actions le lit chaque heure, calcule les résumés et publie `docs/stations.json`, que le plugin
charge ensuite et rafraîchit toutes les 10 minutes. Le RSCQ publie les dernières mesures environ 20 minutes après l'heure, d'où la collecte à 25 minutes. GitHub peut
retarder une tâche planifiée ; le plugin affiche un
avertissement quand la dernière mesure date de plus de 3 heures.

### Règles de calcul

- **24 heures** : les 24 heures qui se terminent à la mesure la plus récente du fichier, en heure normale de l'Est
  (HNE, UTC−5 toute l'année).
- **Tmax et Tmin** : extrêmes des valeurs horaires. **Tmoy** : moyenne des moyennes horaires.
- **Précipitation, pluie et neige** : sommes des valeurs horaires. **Neige au sol** : dernière mesure.
- **Neige estimée** : 1 mm d'équivalent en eau = 1 cm de neige.

### Stations

La liste est fixe et choisie à la main : `collector/station-ids.json` contient 190 stations. Une station sans donnée depuis 24 heures n'apparaît pas.

## Limites

- **Données préliminaires**, non validées, publiées sans garantie. Elles peuvent changer ou manquer.
- **24 heures seulement** : le plugin n'affiche ni historique, ni cumul saisonnier ou annuel, ni prévision.
- **Neige estimée, pas mesurée** : elle est déduite de la précipitation (1 mm = 1 cm) et ne tient pas compte de la
  densité réelle de la neige. Pour l'épaisseur réelle, consulter la neige au sol.
- **Vent** : seule une partie des stations le mesure. Une station sans vitesse n'apparaît pas sur la puce « Vent » ;
  sans direction (ou par vent calme), elle s'affiche sans flèche.
- **Couverture** : seules les stations de la liste fixe sont affichées, ce qui ne représente pas tout le réseau.
- **Mises à jour** : elles dépendent de GitHub Actions et de la publication des données par le ministère. Compter
  jusqu'à quelques heures de retard.
- **Ordinateur d'abord** : l'interface est conçue pour l'ordinateur. Elle fonctionne sur mobile, mais sans le tableau
  heure par heure.

## Développement

Prérequis : [Node.js](https://nodejs.org) 22 ou plus récent et npm.

```sh
npm install
npm start       # compile en continu et sert dist/ sur https://localhost:9999
npm test        # tests unitaires
npm run build   # version de production dans dist/
npm run collect # met à jour docs/stations.json (accès réseau requis)
```

Pour essayer le plugin dans Windy : ouvrir <https://localhost:9999/plugin.js> une fois pour accepter le certificat
local, puis charger cette adresse dans [windy.com/developer-mode](https://www.windy.com/developer-mode).

### Structure du projet

```
src/plugin.svelte          le panneau, les marqueurs et la fenêtre des stations
src/model.ts               la logique pure : variables, échelles de couleur, formats, HTML des marqueurs
src/pluginConfig.ts        nom, version et placement du plugin dans Windy
src/settings.ts            adresse des données, niveau de zoom, limites de la carte
collector/                 le collecteur (collect.mjs, lib.mjs) et la liste des stations
docs/stations.json         les données publiées par GitHub Pages
test/                      tests unitaires (collecteur et modèle)
.github/workflows/         update-data (données, chaque heure) et publish-plugin (publication, manuelle)
```

### Mises à jour et publication

Le workflow `update-data` s'exécute chaque heure. Pour publier le plugin : augmenter la version dans `package.json`
et dans `src/pluginConfig.ts`, puis lancer manuellement le workflow `publish-plugin` (la clé `WINDY_API_KEY` doit
être configurée dans les secrets du dépôt).

## Source des données

RSCQ, ministère de l'Environnement, de la Lutte contre les changements climatiques, de la Faune et des Parcs
(MELCCFP), [Données Québec](https://www.donneesquebec.ca/recherche/dataset/rscq-donnees-meteorologiques-horaires-recentes),
licence CC-BY 4.0. Ce plugin n'est pas affilié au ministère.
