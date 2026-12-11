// Fonctions pures du collecteur (aucun réseau ni disque), testables avec Node.

/** Nombre d'heures couvertes par le résumé. */
export const HOURS = 24;

/** Codes de statut qui donnent un astérisque : estimé (3), incomplet (4), forcé (5), inconnu (8). */
const QUESTIONABLE = new Set([3, 4, 5, 8]);

const HOUR_MS = 3600 * 1000;

/** "2026-12-05 13:00:00" ou "2026-12-05T13:00:00" -> "2026-12-05T13:00" (heure normale de l'Est). */
export const normalizeTime = s => String(s).slice(0, 16).replace(' ', 'T');

const toMs = t => Date.parse(`${t}:00Z`);
const round1 = v => Math.round(v * 10) / 10;
const isNum = v => typeof v === 'number' && Number.isFinite(v);

/** Clé de sortie -> champ du GeoJSON. La neige (mm d'eau) est affichée en cm : 1 mm = 1 cm. */
const FIELDS = {
    tmax: 'TMAX',
    tmin: 'TMIN',
    tmoy: 'TMOY',
    precip: 'PREC',
    rain: 'PLUIE',
    snow: 'NEIGE',
    snowDepth: 'NESOL',
};

const sum = values => values.reduce((a, b) => a + b, 0);

const AGGREGATE = {
    tmax: v => Math.max(...v),
    tmin: v => Math.min(...v),
    tmoy: v => sum(v) / v.length,
    precip: sum,
    rain: sum,
    snow: sum,
    snowDepth: v => v[0], // les heures sont triées de la plus récente à la plus ancienne
};

/** Résumé 24 h d'une station. `rows` : propriétés GeoJSON, de la plus récente à la plus ancienne. */
function summarize(rows) {
    const out = {};
    const q = [];
    for (const [key, field] of Object.entries(FIELDS)) {
        const valid = rows.filter(r => isNum(r[field]));
        if (!valid.length) continue;
        out[key] = round1(AGGREGATE[key](valid.map(r => r[field])));

        const used = key === 'snowDepth' ? valid.slice(0, 1) : valid;
        const flagged = used.some(r => QUESTIONABLE.has(r[`${field}_CS`]));
        const incomplete = key !== 'snowDepth' && valid.length < HOURS;
        if (flagged || incomplete) q.push(key);
    }
    if (q.length) out.q = q;
    return out;
}

/** Dernière lecture de vent : vitesse (VVIT), vitesse maximale (VVIT_MAX) et direction (VDIR) de la même heure. */
function lastWind(rows) {
    const r = rows.find(row => isNum(row.VVIT));
    if (!r) return undefined;
    const wind = { h: r.time, v: r.VVIT };
    if (isNum(r.VVIT_MAX)) wind.x = r.VVIT_MAX;
    if (isNum(r.VDIR)) wind.d = r.VDIR;
    return wind;
}

/** Une ligne du tableau horaire. */
function hourRow(r) {
    const out = { h: r.time };
    const q = [];
    for (const [short, key] of [['t', 'tmoy'], ['p', 'precip'], ['n', 'snow'], ['s', 'snowDepth']]) {
        const field = FIELDS[key];
        if (!isNum(r[field])) continue;
        out[short] = r[field];
        if (QUESTIONABLE.has(r[`${field}_CS`])) q.push(short);
    }
    if (q.length) out.q = q;
    if (isNum(r.VVIT)) out.w = r.VVIT;
    if (isNum(r.VDIR)) out.d = r.VDIR;
    return out;
}

/**
 * @param geojson contenu du fichier Horaire_GROUPER_24h.geojson
 * @param ids Set des numéros de station à conserver
 */
export function buildOutput(geojson, ids, generatedAt) {
    // La position est dans la géométrie GeoJSON ([longitude, latitude]), pas dans les propriétés.
    const all = geojson.features.map(f => ({
        ...f.properties,
        lon: f.geometry?.coordinates?.[0],
        lat: f.geometry?.coordinates?.[1],
        time: normalizeTime(f.properties.DATE_RECUEILLIE),
    }));
    if (!all.length) throw new Error('Le fichier GeoJSON est vide.');

    // La fenêtre de 24 h se termine à l'heure la plus récente du fichier.
    const windowEnd = all.reduce((max, r) => (r.time > max ? r.time : max), all[0].time);
    const start = toMs(windowEnd) - HOURS * HOUR_MS;

    const byStation = new Map();
    for (const r of all) {
        if (!ids.has(r.NO_STATION) || !(toMs(r.time) > start) || !isNum(r.lat) || !isNum(r.lon)) continue;
        if (!byStation.has(r.NO_STATION)) byStation.set(r.NO_STATION, []);
        byStation.get(r.NO_STATION).push(r);
    }

    const stations = [];
    for (const [id, rows] of byStation) {
        rows.sort((a, b) => b.time.localeCompare(a.time));
        const last = rows[0];
        stations.push({
            id,
            name: last.NOM_STATION,
            lat: last.lat,
            lon: last.lon,
            alt: last.ALTITUDE,
            ...summarize(rows),
            wind: lastWind(rows),
            hours: rows.map(hourRow),
        });
    }
    stations.sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    return { schema: 2, generatedAt, windowEnd, stations };
}
