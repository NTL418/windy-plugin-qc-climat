# windy-plugin-qc-climat

Plugin Windy qui affiche, pour les stations du ministère de l'Environnement du Québec :

- précipitations totales (mm) des dernières 24 h
- précipitations totales (mm) depuis le 1er janvier
- épaisseur de neige au sol (cm)
- température maximale et minimale (°C) des dernières 24 h

Un clic sur une station ouvre une fenêtre avec les cinq valeurs.

## Comment ça marche

```
Pages du ministère ──► collecteur (GitHub Actions, toutes les 3 h) ──► docs/stations.json
                                                                          │ GitHub Pages
                                                                          ▼
                                                                  plugin Windy (navigateur)
```

Le plugin ne lit pas directement le site du ministère : un navigateur ne peut pas le faire sans que le site autorise
les requêtes depuis un autre domaine. Le collecteur lit les pages et la liste des stations avec coordonnées
(`Liste_Stations.csv`, données ouvertes), garde un cache par jour dans `data/daily/` et publie un seul petit fichier JSON.

### « Dernières 24 h »

Le ministère découpe ses journées de **08h01 à 08h00 HNE** (heure normale de l'Est toute l'année, donc 09h00 en été).
La journée en cours est incomplète (toutes ses valeurs sont marquées « I »). Le plugin affiche donc le **dernier cycle
de 24 h terminé**, et la fenêtre exacte est écrite dans le panneau et dans le popup.

### Astérisque `*`

Placé après une valeur dont le statut du ministère est incomplet, estimé, douteux ou forcé (I, E, K, D, F, Q).
Pour le cumul annuel, il signale des jours sans donnée ou incomplets depuis le 1er janvier (le nombre est indiqué dans le popup).
Les stations sans valeur pour la variable choisie sont masquées.

## Mise en route

1. Créer un dépôt GitHub nommé `windy-plugin-qc-climat` et y pousser ce dossier.
2. Remplacer `YOUR_GITHUB_USER` et `YOUR_NAME` dans :
   `src/settings.ts` (adresse des données), `src/pluginConfig.ts` et `package.json`.
3. Dépôt > **Settings > Pages** : source « Deploy from a branch », branche `main`, dossier `/docs`.
4. Dépôt > **Actions > update-data > Run workflow**. Le premier passage télécharge ~330 pages (quelques minutes)
   et crée `docs/stations.json`. Les passages suivants ne retéléchargent que les 3 derniers jours.
5. Si le premier passage échoue, ouvrir l'artefact `pages-en-echec` : il contient la page brute à comparer
   avec l'analyseur (`collector/lib.mjs`, fonction `parseDailyPage`).

## Tester le plugin dans Windy

```sh
npm install
npm start
```

Ouvrir <https://www.windy.com/developer-mode> et charger `https://localhost:9999/plugin.js`.

## Publier (pour l'utiliser depuis le téléphone)

Le gabarit officiel fournit le workflow `.github/workflows/publish-plugin.yml`, qui envoie le plugin à Windy.
Il demande un secret de dépôt `WINDY_API_KEY`. Voir <https://docs.windy-plugins.com/>.

## Développement

```sh
npm test            # 22 tests : analyseur, agrégation, collecteur, logique du plugin
npm run build       # produit dist/plugin.js
npm run collect     # lance le collecteur (réseau requis)
```

## Source des données

Ministère de l'Environnement, de la Lutte contre les changements climatiques, de la Faune et des Parcs (MELCCFP) :
<https://www.environnement.gouv.qc.ca/climat/donnees/OQtableau.asp>. Ces données ne sont pas officielles.
Pour des données historiques ou officielles, contacter Info-Climat.
