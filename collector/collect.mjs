#!/usr/bin/env node
// Point d'entrée : node collector/collect.mjs
// Télécharge le GeoJSON des 24 dernières heures et produit docs/stations.json.

import { readFile, writeFile } from 'node:fs/promises';

import { buildOutput } from './lib.mjs';

const SOURCE_URL =
    'https://stqc380donopppdtce01.blob.core.windows.net/donnees-ouvertes/Climat/Observations/Recentes/Horaire/GEOJSON/Horaire_GROUPER_24h.geojson';

/** En dessous de ce nombre de stations, le fichier est jugé suspect et on garde l'ancien. */
const MIN_STATIONS = 100;

const outFile = new URL('../docs/stations.json', import.meta.url);
const idsFile = new URL('./station-ids.json', import.meta.url);

const res = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(120_000) });
if (!res.ok) throw new Error(`HTTP ${res.status} pour ${SOURCE_URL}`);

const ids = new Set(Object.keys(JSON.parse(await readFile(idsFile, 'utf8'))));
const output = buildOutput(await res.json(), ids, new Date().toISOString());
if (output.stations.length < MIN_STATIONS) {
    throw new Error(`Seulement ${output.stations.length} stations : fichier non remplacé.`);
}

// On n'écrit pas si seule l'heure de génération change.
const strip = o => JSON.stringify({ ...o, generatedAt: undefined });
const previous = await readFile(outFile, 'utf8').then(JSON.parse, () => null);
if (previous && strip(previous) === strip(output)) {
    console.log('Rien de nouveau.');
} else {
    await writeFile(outFile, `${JSON.stringify(output)}\n`);
    console.log(`${output.stations.length} stations, données jusqu'au ${output.windowEnd} (HNE).`);
}
