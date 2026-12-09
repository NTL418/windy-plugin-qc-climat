// Logique pure du plugin (pas de DOM, pas de Windy) : testable avec Node.

export type VarKey = 'tmax' | 'tmin' | 'tmoy' | 'precip' | 'rain' | 'snow' | 'snowDepth';
export type HourKey = 't' | 'p' | 'n' | 's';

export interface HourRow {
    h: string;
    t?: number;
    p?: number;
    n?: number;
    s?: number;
    q?: HourKey[];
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
}

/** Température maximale : du rose pâle au rouge foncé. */
const TMAX_STOPS: [number, string][] = [
    [-30, '#fde0dd'],
    [0, '#fcae91'],
    [15, '#fb6a4a'],
    [25, '#de2d26'],
    [30, '#99000d'],
];

/** Température minimale : du bleu foncé (froid) au bleu pâle. */
const TMIN_STOPS: [number, string][] = [
    [-30, '#08306b'],
    [-15, '#2171b5'],
    [0, '#6baed6'],
    [15, '#c6dbef'],
    [30, '#eff3ff'],
];

/** Température moyenne : bleu sous 0 °C, rouge au-dessus, 0 °C au centre. */
const TMOY_STOPS: [number, string][] = [
    [-30, '#08306b'],
    [-15, '#4292c6'],
    [0, '#f7f7f7'],
    [15, '#fc8d59'],
    [30, '#99000d'],
];

const PRECIP_STOPS: [number, string][] = [
    [0, '#e8eef5'],
    [1, '#b7d4ea'],
    [5, '#6fa8d6'],
    [10, '#3a7fc0'],
    [25, '#2455a4'],
    [50, '#2a2f7a'],
    [100, '#4b1d6b'],
];

/** Pluie : du vert pâle au vert foncé. */
const RAIN_STOPS: [number, string][] = [
    [0, '#e5f5e0'],
    [1, '#c7e9c0'],
    [5, '#a1d99b'],
    [10, '#74c476'],
    [25, '#31a354'],
    [50, '#006d2c'],
    [100, '#00441b'],
];

/** Neige estimée : du mauve très pâle au mauve foncé. */
const SNOW_STOPS: [number, string][] = [
    [0, '#f6f0fa'],
    [1, '#e3d3f0'],
    [5, '#c8a9e0'],
    [10, '#a67cc9'],
    [25, '#7e4fa8'],
    [50, '#582a82'],
    [100, '#2e0f4f'],
];

/** Du gris foncé (0 cm) au blanc (100 cm). */
const SNOW_DEPTH_STOPS: [number, string][] = [
    [0, '#4d4d4d'],
    [10, '#7a7a7a'],
    [25, '#a3a3a3'],
    [50, '#cfcfcf'],
    [100, '#ffffff'],
];

export const VARIABLES: VarInfo[] = [
    {
        key: 'tmax',
        label: 'Température maximale (24 h)',
        chip: 'Temp. max',
        unit: '°C',
        decimals: 1,
        stops: TMAX_STOPS,
    },
    {
        key: 'tmin',
        label: 'Température minimale (24 h)',
        chip: 'Temp. min',
        unit: '°C',
        decimals: 1,
        stops: TMIN_STOPS,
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
        stops: PRECIP_STOPS,
    },
    {
        key: 'rain',
        label: 'Pluie (24 h)',
        chip: 'Pluie',
        unit: 'mm',
        decimals: 1,
        stops: RAIN_STOPS,
    },
    {
        key: 'snow',
        label: 'Neige estimée (24 h)',
        chip: 'Neige',
        unit: 'cm',
        decimals: 1,
        stops: SNOW_STOPS,
    },
    {
        key: 'snowDepth',
        label: 'Neige au sol (dernière mesure)',
        chip: 'Neige au sol',
        unit: 'cm',
        decimals: 0,
        stops: SNOW_DEPTH_STOPS,
    },
];

export const varInfo = (key: VarKey): VarInfo => {
    const info = VARIABLES.find(v => v.key === key);
    if (!info) throw new Error(`Variable inconnue : ${key}`);
    return info;
};

export function getValue(st: Station, key: VarKey): number | null {
    const v = st[key];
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

/** Cellule du tableau horaire. */
export function formatHour(row: HourRow, key: HourKey): string {
    const v = row[key];
    if (v === undefined) return '—';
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
    const [r, g, b] = colorAt(value, varInfo(key).stops);
    const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return { bg: `rgb(${r}, ${g}, ${b})`, fg: luminance > 0.35 ? '#111' : '#fff' };
}

/** Dégradé CSS de la légende. */
export function legendGradient(key: VarKey): string {
    const { stops } = varInfo(key);
    const min = stops[0][0];
    const max = stops[stops.length - 1][0];
    const parts = stops.map(([v, c]) => `${c} ${(((v - min) / (max - min)) * 100).toFixed(1)}%`);
    return `linear-gradient(to right, ${parts.join(', ')})`;
}

export function legendBounds(key: VarKey): { min: string; max: string } {
    const { stops, unit } = varInfo(key);
    return { min: `${stops[0][0]}`, max: `${stops[stops.length - 1][0]}+ ${unit}` };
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

/** Cercle (zoom éloigné) ou pastille avec la valeur (zoom rapproché). */
export function markerHtml(st: Station, key: VarKey, showValue: boolean): string | null {
    const v = getValue(st, key);
    if (v === null) return null;
    const { bg, fg } = colorFor(v, key);
    if (!showValue) return `<div class="qcc-dot" style="background:${bg}"></div>`;
    return `<div class="qcc-pill" style="background:${bg};color:${fg}">${escapeHtml(formatValue(st, key) as string)}</div>`;
}

export function popupHtml(st: Station, ds: Dataset): string {
    const rows = VARIABLES.map(v => {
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
${st.q?.length ? '<div class="qcc-note">* donnée incomplète, estimée ou forcée</div>' : ''}
<div class="qcc-note">Neige estimée : 1 mm d’eau = 1 cm</div>
<div class="qcc-note">Données préliminaires — MELCCFP</div>
</div>`;
}
