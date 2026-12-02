// Logique pure du plugin (pas de DOM, pas de Windy) : testable avec Node.

export type VarKey = 'precip24' | 'precipYear' | 'snowDepth' | 'tmax' | 'tmin';

export interface StationFlags {
    x?: string;
    n?: string;
    p?: string;
    s?: string;
}

export interface Station {
    id: string;
    name: string;
    lat: number;
    lon: number;
    alt?: number;
    tmax?: number;
    tmin?: number;
    precip24?: number;
    snowDepth?: number;
    precipYear?: number;
    yearMissing?: number;
    yearFlagged?: number;
    flags?: StationFlags;
}

export interface Dataset {
    schema: number;
    generatedAt: string;
    lastCompleteDay: string;
    yearStart: string;
    yearDays: number;
    notice?: string;
    stations: Station[];
}

export interface VarInfo {
    key: VarKey;
    label: string;
    chip: string;
    unit: string;
    decimals: number;
    flagKey: keyof StationFlags | null;
    /** Arrêts de l'échelle de couleurs : [valeur, couleur hex]. */
    stops: [number, string][];
}

export const VARIABLES: VarInfo[] = [
    {
        key: 'precip24',
        label: 'Précipitations des dernières 24 h',
        chip: 'Précip. 24 h',
        unit: 'mm',
        decimals: 1,
        flagKey: 'p',
        stops: [
            [0, '#e8eef5'],
            [1, '#b7d4ea'],
            [5, '#6fa8d6'],
            [10, '#3a7fc0'],
            [25, '#2455a4'],
            [50, '#2a2f7a'],
            [100, '#4b1d6b'],
        ],
    },
    {
        key: 'precipYear',
        label: 'Précipitations totales depuis le 1er janvier',
        chip: 'Cumul annuel',
        unit: 'mm',
        decimals: 0,
        flagKey: null,
        stops: [
            [0, '#e8eef5'],
            [300, '#b7d4ea'],
            [600, '#6fa8d6'],
            [900, '#3a7fc0'],
            [1200, '#2455a4'],
            [1600, '#2a2f7a'],
            [2200, '#4b1d6b'],
        ],
    },
    {
        key: 'snowDepth',
        label: 'Épaisseur de neige au sol',
        chip: 'Neige au sol',
        unit: 'cm',
        decimals: 0,
        flagKey: 's',
        stops: [
            [0, '#f2f2f2'],
            [1, '#d6ecf5'],
            [10, '#9fd0e8'],
            [30, '#5fa8d3'],
            [60, '#3a7fc0'],
            [100, '#2f55a8'],
            [200, '#4b1d6b'],
        ],
    },
    {
        key: 'tmax',
        label: 'Température maximale (24 h)',
        chip: 'Temp. max',
        unit: '°C',
        decimals: 1,
        flagKey: 'x',
        stops: [
            [-30, '#4b2e83'],
            [-20, '#2f5fc4'],
            [-10, '#4aa3df'],
            [-2, '#b9e3f5'],
            [0, '#f4f4f4'],
            [2, '#ffe08a'],
            [10, '#fca64b'],
            [20, '#e8553a'],
            [30, '#9c1b2e'],
        ],
    },
    {
        key: 'tmin',
        label: 'Température minimale (24 h)',
        chip: 'Temp. min',
        unit: '°C',
        decimals: 1,
        flagKey: 'n',
        stops: [
            [-30, '#4b2e83'],
            [-20, '#2f5fc4'],
            [-10, '#4aa3df'],
            [-2, '#b9e3f5'],
            [0, '#f4f4f4'],
            [2, '#ffe08a'],
            [10, '#fca64b'],
            [20, '#e8553a'],
            [30, '#9c1b2e'],
        ],
    },
];

export const varInfo = (key: VarKey): VarInfo => {
    const info = VARIABLES.find(v => v.key === key);
    if (!info) throw new Error(`Variable inconnue : ${key}`);
    return info;
};

/** Statuts du ministère qui rendent une valeur moins fiable : incomplet, estimé, douteux, forcé, inconnu. */
const QUESTIONABLE = /[IEKDFQ]/;

export function getValue(st: Station, key: VarKey): number | null {
    const v = st[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Vrai si la valeur affichée doit porter un astérisque. */
export function isQuestionable(st: Station, key: VarKey): boolean {
    if (key === 'precipYear') return (st.yearMissing ?? 0) > 0 || (st.yearFlagged ?? 0) > 0;
    const fk = varInfo(key).flagKey;
    const flag = fk ? st.flags?.[fk] : undefined;
    return !!flag && QUESTIONABLE.test(flag);
}

// Format français : virgule décimale, espace fine avant l'unité non nécessaire ici.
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
// Dates (jour climatologique : 08h01 -> 08h00 HNE, HNE = UTC-5 toute l'année)
// ---------------------------------------------------------------------------

const MONTHS_ABBR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function addDays(iso: string, n: number): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

export function lastCompleteDay(nowMs: number): string {
    return addDays(new Date(nowMs - 13 * 3600 * 1000).toISOString().slice(0, 10), -1);
}

export function shortDate(iso: string): string {
    const [, m, d] = iso.split('-').map(Number);
    return `${d === 1 ? '1er' : d} ${MONTHS_ABBR[m - 1]}`;
}

/** « 30 nov. 08 h → 1er déc. 08 h » */
export function windowLabel(lastDay: string): string {
    return `${shortDate(lastDay)} 08 h → ${shortDate(addDays(lastDay, 1))} 08 h`;
}

/** Les données ont plus d'un jour de retard sur ce qu'on attend. */
export function isStale(ds: Dataset, nowMs: number): boolean {
    return ds.lastCompleteDay < addDays(lastCompleteDay(nowMs), -1);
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
    const row = (label: string, key: VarKey, extra = ''): string => {
        const text = formatValue(st, key, true);
        return `<tr><td class="qcc-l">${label}</td><td class="qcc-v">${text ? escapeHtml(text) : '—'}${extra}</td></tr>`;
    };

    const missing = st.yearMissing ?? 0;
    const yearNote = missing > 0 ? `<div class="qcc-note">${missing} jour${missing > 1 ? 's' : ''} sans donnée depuis le ${shortDate(ds.yearStart)}</div>` : '';

    const anyFlag = (['precip24', 'precipYear', 'snowDepth', 'tmax', 'tmin'] as VarKey[]).some(k => getValue(st, k) !== null && isQuestionable(st, k));

    return `<div class="qcc-popup">
<div class="qcc-title">${escapeHtml(st.name)}</div>
<div class="qcc-sub">${st.alt !== undefined ? `${Math.round(st.alt)} m · ` : ''}station ${escapeHtml(st.id)}</div>
<div class="qcc-sub">Journée du ${escapeHtml(windowLabel(ds.lastCompleteDay))} (HNE)</div>
<table>
${row('Précip. 24 h', 'precip24')}
${row('Temp. max', 'tmax')}
${row('Temp. min', 'tmin')}
${row('Neige au sol', 'snowDepth')}
${row(`Cumul depuis le ${shortDate(ds.yearStart)}`, 'precipYear')}
</table>
${yearNote}
${anyFlag ? '<div class="qcc-note">* donnée incomplète, estimée ou douteuse</div>' : ''}
<div class="qcc-note">Données non officielles — MELCCFP</div>
</div>`;
}
