// Logique pure du plugin (pas de DOM, pas de Windy) : testable avec Node.

export type VarKey = 'tmax' | 'tmin' | 'tmoy' | 'precip' | 'rain' | 'snow' | 'snowDepth' | 'wind';
export type HourKey = 't' | 'p' | 'n' | 's' | 'w' | 'd';

export interface HourRow {
    h: string;
    t?: number;
    p?: number;
    n?: number;
    s?: number;
    /** Vent : vitesse (km/h) et direction d'où vient le vent (degrés). */
    w?: number;
    d?: number;
    q?: HourKey[];
}

/** Dernière lecture de vent. */
export interface Wind {
    /** Heure de la mesure (HNE). */
    h: string;
    /** Vitesse moyenne, km/h. */
    v: number;
    /** Vitesse maximale, km/h. */
    x?: number;
    /** Direction d'où vient le vent, degrés. */
    d?: number;
}

export interface Station {
    id: string;
    name: string;
    lat: number;
    lon: number;
    alt?: number;
    tmax?: number;
    tmin?: number;
    tmoy?: number;
    precip?: number;
    rain?: number;
    snow?: number;
    snowDepth?: number;
    wind?: Wind;
    /** Valeurs à marquer d'un astérisque. */
    q?: VarKey[];
    /** De la plus récente à la plus ancienne. */
    hours: HourRow[];
}

export interface Dataset {
    schema: number;
    generatedAt: string;
    /** Fin de la fenêtre de 24 h, en heure normale de l'Est : AAAA-MM-JJThh:mm */
    windowEnd: string;
    stations: Station[];
}

export interface VarInfo {
    key: VarKey;
    label: string;
    chip: string;
    unit: string;
    decimals: number;
    /** Arrêts de l'échelle de couleurs : [valeur, couleur hex]. */
    stops: [number, string][];
    /** Échelle par classes (comme le RSCQ) : chaque arrêt est le début d'une classe de couleur unie. */
    classes?: boolean;
    /** Étiquettes de la légende, si elles diffèrent des bornes. */
    labels?: string[];
}

/** Températures (max, min et moyenne) : bleu sous 0 °C, rouge au-dessus, 0 °C au centre. */
const TMOY_STOPS: [number, string][] = [
    [-30, '#08306b'],
    [-15, '#4292c6'],
    [0, '#f7f7f7'],
    [15, '#fc8d59'],
    [30, '#99000d'],
];

/** Précipitation, pluie (mm), neige et neige au sol (cm) : mêmes classes que l'échelle du RSCQ. Moins de 0,2 mm = classe grise (« =0 »). */
const RSCQ_STOPS: [number, string][] = [
    [0, '#e6e6e6'],
    [0.2, '#c5ee6e'],
    [2, '#9fc84c'],
    [4, '#4f9e3f'],
    [6, '#408f80'],
    [8, '#5b88f6'],
    [10, '#4060f4'],
    [15, '#2230f0'],
    [20, '#5c28ea'],
    [25, '#9a2ad9'],
    [50, '#7a20a8'],
];

/** Classes de vent de l'OGRS 2024 (km/h) : calme 0, léger 1-25, modéré 26-40, fort 41-60, extrême > 60. */
const WIND_STOPS: [number, string][] = [
    [0, '#4a90d9'],
    [0.5, '#4caf50'],
    [25.5, '#f2d024'],
    [40.5, '#e0392b'],
    [60.5, '#8e44ad'],
];

export const VARIABLES: VarInfo[] = [
    {
        key: 'tmax',
        label: 'Température maximale (24 h)',
        chip: 'Temp. max',
        unit: '°C',
        decimals: 1,
        stops: TMOY_STOPS,
    },
    {
        key: 'tmin',
        label: 'Température minimale (24 h)',
        chip: 'Temp. min',
        unit: '°C',
        decimals: 1,
        stops: TMOY_STOPS,
    },
    {
        key: 'tmoy',
        label: 'Température moyenne (24 h)',
        chip: 'Temp. moy.',
        unit: '°C',
        decimals: 1,
        stops: TMOY_STOPS,
    },
    {
        key: 'precip',
        label: 'Précipitation totale (24 h)',
        chip: 'Précip.',
        unit: 'mm',
        decimals: 1,
        stops: RSCQ_STOPS,
        classes: true,
    },
    {
        key: 'rain',
        label: 'Pluie (24 h)',
        chip: 'Pluie',
        unit: 'mm',
        decimals: 1,
        stops: RSCQ_STOPS,
        classes: true,
    },
    {
        key: 'snow',
        label: 'Neige estimée (24 h)',
        chip: 'Neige',
        unit: 'cm',
        decimals: 1,
        stops: RSCQ_STOPS,
        classes: true,
    },
    {
        key: 'snowDepth',
        label: 'Neige au sol (dernière mesure)',
        chip: 'Neige au sol',
        unit: 'cm',
        decimals: 0,
        stops: RSCQ_STOPS,
        classes: true,
    },
    {
        key: 'wind',
        label: 'Vent (dernière mesure horaire, classes OGRS)',
        chip: 'Vent',
        unit: 'km/h',
        decimals: 0,
        stops: WIND_STOPS,
        classes: true,
        labels: ['Calme', 'Léger', 'Modéré', 'Fort', 'Extrême'],
    },
];

export const varInfo = (key: VarKey): VarInfo => {
    const info = VARIABLES.find(v => v.key === key);
    if (!info) throw new Error(`Variable inconnue : ${key}`);
    return info;
};

export function getValue(st: Station, key: VarKey): number | null {
    const v = key === 'wind' ? st.wind?.v : st[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Vrai si la valeur affichée doit porter un astérisque. */
export const isQuestionable = (st: Station, key: VarKey): boolean => !!st.q?.includes(key);

// Format français : virgule décimale.
export function formatNumber(v: number, decimals: number): string {
    const rounded = Number(v.toFixed(decimals));
    // Évite « -0,0 »
    const safe = Object.is(rounded, -0) ? 0 : rounded;
    return safe.toFixed(decimals).replace('.', ',');
}

export function formatValue(st: Station, key: VarKey, withUnit = false): string | null {
    const v = getValue(st, key);
    if (v === null) return null;
    const info = varInfo(key);
    const s = formatNumber(v, info.decimals) + (isQuestionable(st, key) ? '*' : '');
    return withUnit ? `${s} ${info.unit}` : s;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

/** Direction d'où vient le vent, en 8 points cardinaux. */
export const cardinal = (deg: number): string => CARDINALS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Cellule du tableau horaire. */
export function formatHour(row: HourRow, key: HourKey): string {
    const v = row[key];
    if (v === undefined) return '—';
    if (key === 'd') return cardinal(v);
    if (key === 'w') return formatNumber(v, 0);
    return formatNumber(v, key === 's' ? 0 : 1) + (row.q?.includes(key) ? '*' : '');
}


// ---------------------------------------------------------------------------
// Couleurs
// ---------------------------------------------------------------------------

const hexToRgb = (hex: string): [number, number, number] => [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
];

/** Couleur de la classe qui contient la valeur (échelle par classes). */
export function classColor(value: number, stops: [number, string][]): [number, number, number] {
    let hex = stops[0][1];
    for (const [from, color] of stops) if (value >= from) hex = color;
    return hexToRgb(hex);
}

export function colorAt(value: number, stops: [number, string][]): [number, number, number] {
    if (value <= stops[0][0]) return hexToRgb(stops[0][1]);
    const last = stops[stops.length - 1];
    if (value >= last[0]) return hexToRgb(last[1]);
    for (let i = 1; i < stops.length; i++) {
        const [v1, c1] = stops[i];
        if (value <= v1) {
            const [v0, c0] = stops[i - 1];
            const t = (value - v0) / (v1 - v0);
            const a = hexToRgb(c0);
            const b = hexToRgb(c1);
            return [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * t)) as [number, number, number];
        }
    }
    return hexToRgb(last[1]);
}

/** Fond et couleur du texte (contraste suffisant) pour une valeur. */
export function colorFor(value: number, key: VarKey): { bg: string; fg: string } {
    const info = varInfo(key);
    const [r, g, b] = info.classes ? classColor(value, info.stops) : colorAt(value, info.stops);
    const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return { bg: `rgb(${r}, ${g}, ${b})`, fg: luminance > 0.35 ? '#111' : '#fff' };
}

/** Dégradé CSS de la légende : des blocs de largeur égale pour une échelle par classes. */
export function legendGradient(key: VarKey): string {
    const { stops, classes } = varInfo(key);
    if (classes) {
        const n = stops.length;
        const parts = stops.map(([, c], i) => `${c} ${((i / n) * 100).toFixed(2)}% ${(((i + 1) / n) * 100).toFixed(2)}%`);
        return `linear-gradient(to right, ${parts.join(', ')})`;
    }
    const min = stops[0][0];
    const max = stops[stops.length - 1][0];
    const parts = stops.map(([v, c]) => `${c} ${(((v - min) / (max - min)) * 100).toFixed(1)}%`);
    return `linear-gradient(to right, ${parts.join(', ')})`;
}

/** Étiquettes sous la légende : les bornes, ou le début de chaque classe. */
export function legendLabels(key: VarKey): string[] {
    const { stops, unit, classes, labels } = varInfo(key);
    if (labels) return labels;
    const fmt = (v: number) => String(v).replace('.', ',');
    if (classes) {
        return stops.map(([v], i) => {
            if (i === 0) return '0';
            if (i === stops.length - 1) return `>${fmt(v)} ${unit}`;
            return fmt(v);
        });
    }
    return [`${stops[0][0]}`, `${stops[stops.length - 1][0]}+ ${unit}`];
}
// ---------------------------------------------------------------------------
// Dates (heure normale de l'Est, UTC-5 toute l'année)
// ---------------------------------------------------------------------------

const MONTHS_ABBR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** "2026-12-05T13:00" -> "5 déc. 13 h" */
export function hourLabel(t: string): string {
    const month = Number(t.slice(5, 7));
    const day = Number(t.slice(8, 10));
    return `${day === 1 ? '1er' : day} ${MONTHS_ABBR[month - 1]} ${Number(t.slice(11, 13))} h`;
}

/** « 4 déc. 13 h → 5 déc. 13 h » */
export function windowLabel(windowEnd: string): string {
    const start = new Date(Date.parse(`${windowEnd}:00Z`) - 24 * 3600 * 1000).toISOString().slice(0, 16);
    return `${hourLabel(start)} → ${hourLabel(windowEnd)}`;
}

/** Les données ont plus de 3 heures de retard. */
export function isStale(ds: Dataset, nowMs: number): boolean {
    return nowMs - Date.parse(`${ds.windowEnd}:00-05:00`) > 3 * 3600 * 1000;
}

// ---------------------------------------------------------------------------
// HTML (marqueurs et popup)
// ---------------------------------------------------------------------------

export function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Flèche dans le sens du déplacement du vent. Vide s'il n'y a pas de direction ou si le vent est calme. */
function windArrow(wind: Wind | undefined): string {
    if (!wind || wind.d === undefined || wind.v < 0.5) return '&nbsp;';
    return `<span class="qcc-arrow" style="transform:rotate(${Math.round(wind.d + 180)}deg)">↑</span>`;
}

/** Cercle (zoom éloigné) ou pastille avec la valeur (zoom rapproché). */
export function markerHtml(st: Station, key: VarKey, showValue: boolean): string | null {
    const v = getValue(st, key);
    if (v === null) return null;
    const { bg, fg } = colorFor(v, key);
    if (!showValue) return `<div class="qcc-dot" style="background:${bg}"></div>`;
    if (key === 'wind') return `<div class="qcc-pill" style="background:${bg};color:${fg}">${windArrow(st.wind)}</div>`;
    return `<div class="qcc-pill" style="background:${bg};color:${fg}">${escapeHtml(formatValue(st, key) as string)}</div>`;
}

function windHtml(st: Station): string {
    const w = st.wind;
    if (!w) return '';
    const hasDir = w.d !== undefined && w.v >= 0.5;
    return `<div class="qcc-sub qcc-wind-title">Vent · ${escapeHtml(hourLabel(w.h))} (HNE)</div>
<table>
<tr><td class="qcc-l">Vitesse</td><td class="qcc-v">${formatNumber(w.v, 0)} km/h</td></tr>
<tr><td class="qcc-l">Vitesse max.</td><td class="qcc-v">${w.x === undefined ? '—' : `${formatNumber(w.x, 0)} km/h`}</td></tr>
<tr><td class="qcc-l">Direction</td><td class="qcc-v">${hasDir ? cardinal(w.d as number) : '—*'}</td></tr>
</table>
${hasDir ? '' : '<div class="qcc-note">* Pas de direction (vent calme ou donnée absente) : pas de flèche sur la carte.</div>'}`;
}

export function popupHtml(st: Station, ds: Dataset): string {
    const rows = VARIABLES.filter(v => v.key !== 'wind').map(v => {
        const text = formatValue(st, v.key, true);
        return `<tr><td class="qcc-l">${v.chip}</td><td class="qcc-v">${text ? escapeHtml(text) : '—'}</td></tr>`;
    }).join('\n');

    return `<div class="qcc-popup">
<div class="qcc-title">${escapeHtml(st.name)}</div>
<div class="qcc-sub">${st.alt !== undefined ? `<b>${Math.round(st.alt)} m</b> · ` : ''}station ${escapeHtml(st.id)}</div>
<div class="qcc-sub">${escapeHtml(windowLabel(ds.windowEnd))} (HNE)</div>
<table>
${rows}
</table>
${windHtml(st)}
${st.q?.length ? '<div class="qcc-note">* donnée incomplète, estimée ou forcée</div>' : ''}
<div class="qcc-note">Neige estimée : 1 mm d’eau = 1 cm</div>
<div class="qcc-note">Données préliminaires — MELCCFP</div>
</div>`;
}
