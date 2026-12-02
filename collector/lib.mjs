// Fonctions pures du collecteur : aucune entrée/sortie réseau ou disque ici,
// pour pouvoir les tester avec des fixtures.

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Ajoute n jours à une date ISO (AAAA-MM-JJ), en UTC. */
export function addDays(iso, n) {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/** Liste inclusive des dates ISO entre a et b. */
export function datesBetween(a, b) {
    const out = [];
    for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
    return out;
}

/**
 * Dernière journée climatologique COMPLÈTE.
 * La journée D va de D 08h01 à D+1 08h00 HNE (heure normale de l'Est,
 * UTC-5 toute l'année, même en été). 08h00 HNE = 13h00 UTC.
 * La journée D est complète quand now >= (D+1) 13:00 UTC.
 */
export function lastCompleteDay(nowMs) {
    const shifted = new Date(nowMs - 13 * 3600 * 1000).toISOString().slice(0, 10);
    return addDays(shifted, -1);
}

const MONTH_PREFIXES = [
    [/^jan/, 1],
    [/^f/, 2],
    [/^mar/, 3],
    [/^avr/, 4],
    [/^mai/, 5],
    [/^juin/, 6],
    [/^juil/, 7],
    [/^ao/, 8],
    [/^sep/, 9],
    [/^oct/, 10],
    [/^nov/, 11],
    [/^d/, 12],
];

function monthFromFrench(word) {
    const w = word.toLowerCase();
    for (const [re, n] of MONTH_PREFIXES) if (re.test(w)) return n;
    return null;
}

// ---------------------------------------------------------------------------
// CSV des stations
// ---------------------------------------------------------------------------

export function parseCsv(text) {
    const s = text.replace(/^﻿/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (inQuotes) {
            if (c === '"') {
                if (s[i + 1] === '"') {
                    field += '"';
                    i++;
                } else inQuotes = false;
            } else field += c;
        } else if (c === '"') inQuotes = true;
        else if (c === ',') {
            row.push(field);
            field = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && s[i + 1] === '\n') i++;
            row.push(field);
            field = '';
            if (row.length > 1 || row[0] !== '') rows.push(row);
            row = [];
        } else field += c;
    }
    if (field !== '' || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

/** Liste_Stations.csv -> Map(id -> {id,name,lat,lon,alt}) */
export function parseStationsCsv(text) {
    const rows = parseCsv(text);
    if (!rows.length) return new Map();
    const header = rows[0].map(h => h.trim().toUpperCase());
    const col = name => header.indexOf(name);
    const iId = col('NO_STATION');
    const iName = col('NOM_STATION');
    const iLat = col('LAT');
    const iLon = col('LONG');
    const iAlt = col('ALT');
    if ([iId, iName, iLat, iLon].some(i => i < 0)) {
        throw new Error(`En-tête inattendu dans Liste_Stations.csv : ${rows[0].join(',')}`);
    }
    const out = new Map();
    for (const r of rows.slice(1)) {
        const lat = Number.parseFloat(r[iLat]);
        const lon = Number.parseFloat(r[iLon]);
        const id = (r[iId] || '').trim();
        if (!id || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const alt = iAlt >= 0 ? Number.parseFloat(r[iAlt]) : NaN;
        out.set(id, {
            id,
            name: (r[iName] || '').trim(),
            lat,
            lon,
            alt: Number.isFinite(alt) ? alt : null,
        });
    }
    return out;
}

// ---------------------------------------------------------------------------
// Page quotidienne du ministère (OQtableau.asp)
// ---------------------------------------------------------------------------

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(s) {
    return s
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
        .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function toText(html) {
    return decodeEntities(html.replace(/<[^>]*>/g, ' '))
        .replace(/[\s ]+/g, ' ')
        .trim();
}

/** Codes de statut des données du ministère. */
const FLAG_LETTERS = 'CEIQDFKT';
const LONE_FLAG = new RegExp(`^[${FLAG_LETTERS}]$`);

/**
 * Une cellule du tableau : "-2,7 I", "0,0", "—", "T"...
 * Retourne { v: nombre|null, f: lettre de statut ou '' }.
 */
export function parseCell(raw) {
    const t = raw
        .replace(/[\s ]+/g, ' ')
        .trim()
        .replace(/−/g, '-');
    if (t === '' || /^[—–-]+$/.test(t)) return { v: null, f: '' };
    const m = new RegExp(`^(-?\\d+(?:[.,]\\d+)?)\\s*([${FLAG_LETTERS}])?$`).exec(t);
    if (m) return { v: Number.parseFloat(m[1].replace(',', '.')), f: m[2] || '' };
    if (t === 'T') return { v: 0, f: 'T' };
    return { v: null, f: '?' };
}

/** "Au Québec, le 1 décembre 2026" -> "2026-12-01" (ou null). */
export function parsePageDate(text) {
    const flat = toText(text);
    // On part de « Au Québec » (robuste à l'encodage) pour ne pas lire une autre date de la page.
    const start = Math.max(flat.search(/Au Qu/i), 0);
    const m = /\ble\s+(\d{1,2})(?:er)?\s+([^\s\d]+)\s+(\d{4})/i.exec(flat.slice(start));
    if (!m) return null;
    const month = monthFromFrench(m[2]);
    if (!month) return null;
    return `${m[3]}-${String(month).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
}

/** Colonnes du tableau, dans l'ordre. */
export const COLUMNS = ['tmax', 'tmoy', 'tmin', 'pluie', 'neige', 'ptot', 'sol', 'sol_eau', 'sol_dens'];

/**
 * Lit la page. Tolérant : le HTML des vieilles pages ASP omet souvent les
 * balises fermantes, on découpe donc sur les ouvertures plutôt que sur des paires.
 *
 * Retourne { date, rows: Map(id -> record), malformed }
 * record = { x: tmax, n: tmin, p: précip totale mm, s: neige au sol cm, f: {x?,n?,p?,s?} }
 */
export function parseDailyPage(html) {
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    const date = parsePageDate(text);
    const rows = new Map();
    let malformed = 0;

    for (const chunk of text.split(/<tr\b[^>]*>/i).slice(1)) {
        const idMatch = /sommaire\.asp\?[^"'>\s]*?\bcle=([0-9A-Za-z]+)/i.exec(chunk);
        if (!idMatch) continue;

        const cells = chunk.split(/<t[dh]\b[^>]*>/i).slice(1);
        const stationIdx = cells.findIndex(c => /sommaire\.asp/i.test(c));
        if (stationIdx < 0) continue;

        const values = [];
        for (const raw of cells.slice(stationIdx + 1)) {
            const t = toText(raw);
            // Statut dans sa propre cellule : on le rattache à la valeur précédente.
            const prev = values[values.length - 1];
            if (LONE_FLAG.test(t) && prev && prev.v !== null && prev.f === '') {
                prev.f = t;
                continue;
            }
            values.push(parseCell(t));
            if (values.length === COLUMNS.length) break;
        }
        if (values.length < COLUMNS.length) {
            malformed++;
            continue;
        }
        rows.set(idMatch[1], toRecord(values));
    }
    return { date, rows, malformed };
}

function toRecord(values) {
    const pick = [
        ['x', 0],
        ['n', 2],
        ['p', 5],
        ['s', 6],
    ];
    const rec = {};
    const flags = {};
    for (const [key, i] of pick) {
        const c = values[i];
        if (c.v === null) continue;
        rec[key] = c.v;
        if (c.f) flags[key] = c.f;
    }
    if (Object.keys(flags).length) rec.f = flags;
    return rec;
}

/** Un enregistrement est utile s'il contient au moins une valeur. */
export function hasData(rec) {
    return rec.x !== undefined || rec.n !== undefined || rec.p !== undefined || rec.s !== undefined;
}

// ---------------------------------------------------------------------------
// Agrégation
// ---------------------------------------------------------------------------

const round1 = v => Math.round(v * 10) / 10;
const QUESTIONABLE = /[IEKDFQ]/;

/**
 * @param stations Map(id -> station)
 * @param daily Map(date ISO -> Map(id -> record))
 * @param lastDay dernière journée complète
 * @param yearStart 1er janvier de l'année de lastDay
 */
export function buildOutput({ stations, daily, lastDay, yearStart, generatedAt }) {
    const dates = datesBetween(yearStart, lastDay);
    const lastRows = daily.get(lastDay) ?? new Map();
    const list = [];

    for (const st of stations.values()) {
        const last = lastRows.get(st.id) ?? {};

        let sum = 0;
        let withData = 0;
        let flagged = 0;
        for (const d of dates) {
            const r = daily.get(d)?.get(st.id);
            if (r?.p === undefined) continue;
            sum += r.p;
            withData++;
            if (r.f?.p && QUESTIONABLE.test(r.f.p)) flagged++;
        }

        const item = { id: st.id, name: st.name, lat: st.lat, lon: st.lon };
        if (st.alt !== null) item.alt = st.alt;
        if (last.x !== undefined) item.tmax = last.x;
        if (last.n !== undefined) item.tmin = last.n;
        if (last.p !== undefined) item.precip24 = last.p;
        if (last.s !== undefined) item.snowDepth = last.s;
        if (withData > 0) {
            item.precipYear = round1(sum);
            item.yearMissing = dates.length - withData;
            item.yearFlagged = flagged;
        }
        if (last.f) item.flags = last.f;

        const hasValue = ['tmax', 'tmin', 'precip24', 'snowDepth', 'precipYear'].some(k => item[k] !== undefined);
        if (hasValue) list.push(item);
    }

    list.sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));

    return {
        schema: 1,
        generatedAt,
        source: 'https://www.environnement.gouv.qc.ca/climat/donnees/OQtableau.asp',
        notice: 'Données non officielles du ministère de l’Environnement du Québec (MELCCFP).',
        lastCompleteDay: lastDay,
        yearStart,
        yearDays: dates.length,
        stations: list,
    };
}
