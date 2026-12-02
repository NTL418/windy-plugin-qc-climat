// À modifier une seule fois : l'adresse du fichier produit par le collecteur
// (GitHub Pages sert docs/stations.json avec les en-têtes CORS nécessaires).
export const DATA_URL = 'https://NTL418.github.io/windy-plugin-qc-climat/stations.json';

/** Au-dessus de ce niveau de zoom, on affiche la valeur dans une pastille plutôt qu'un simple point. */
export const VALUE_ZOOM = 6;

/** Étendue approximative du Québec habité : si la carte est ailleurs, on la recentre à l'ouverture. */
export const QUEBEC_BOUNDS: [[number, number], [number, number]] = [
    [45, -79.5],
    [62.5, -57],
];
export const QUEBEC_CENTER: [number, number] = [48.5, -71.5];
export const QUEBEC_ZOOM = 5;
