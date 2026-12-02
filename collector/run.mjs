// Orchestration : télécharge les pages manquantes, met à jour le cache
// quotidien, produit docs/stations.json. Le réseau et le temps sont injectés
// pour pouvoir tester sans accès Internet.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { addDays, buildOutput, datesBetween, hasData, lastCompleteDay, parseDailyPage, parseStationsCsv } from './lib.mjs';

export const STATIONS_URL =
    'https://stqc380donopppdtce01.blob.core.windows.net/donnees-ouvertes/Climat/Observations/Recentes/Horaire/Liste_Stations.csv';
export const pageUrl = date => `https://www.environnement.gouv.qc.ca/climat/donnees/OQtableau.asp?date_selection=${date}`;

/** Nombre minimal de stations pour considérer qu'une page est bien lue. */
const MIN_ROWS = 100;
/** Les 3 derniers jours complets sont retéléchargés à chaque passage (révisions, stations en retard). */
const REFRESH_DAYS = 3;

const exists = p =>
    readFile(p).then(
        () => true,
        () => false,
    );

async function readJson(p) {
    try {
        return JSON.parse(await readFile(p, 'utf8'));
    } catch {
        return null;
    }
}

const toMap = obj => new Map(Object.entries(obj));

async function fetchWithRetry(fetchText, url, { attempts = 3, sleep }) {
    let lastError;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fetchText(url);
        } catch (err) {
            lastError = err;
            if (i < attempts - 1) await sleep(2000 * (i + 1) ** 2);
        }
    }
    throw lastError;
}

export async function run({
    fetchText,
    now = Date.now(),
    dataDir,
    outFile,
    debugDir = null,
    log = console.log,
    delayMs = 350,
    sleep = ms => new Promise(r => setTimeout(r, ms)),
}) {
    // 1. Stations
    const stations = parseStationsCsv(await fetchWithRetry(fetchText, STATIONS_URL, { sleep }));
    if (stations.size < MIN_ROWS) throw new Error(`Liste de stations suspecte : ${stations.size} lignes.`);
    log(`Stations avec coordonnées : ${stations.size}`);

    // 2. Fenêtre de dates
    const lastDay = lastCompleteDay(now);
    const yearStart = `${lastDay.slice(0, 4)}-01-01`;
    const dates = datesBetween(yearStart, lastDay);
    const refreshFrom = addDays(lastDay, -(REFRESH_DAYS - 1));
    log(`Dernière journée complète : ${lastDay} (cumul depuis ${yearStart}, ${dates.length} jours)`);

    await mkdir(path.join(dataDir, 'daily'), { recursive: true });

    // 3. Pages quotidiennes
    const daily = new Map();
    let fetched = 0;
    for (const date of dates) {
        const cacheFile = path.join(dataDir, 'daily', `${date}.json`);
        const cached = await readJson(cacheFile);
        const mustFetch = !cached || date >= refreshFrom;

        if (!mustFetch) {
            daily.set(date, toMap(cached.stations));
            continue;
        }

        let html = null;
        try {
            if (fetched > 0) await sleep(delayMs);
            fetched++;
            html = await fetchWithRetry(fetchText, pageUrl(date), { sleep });
            const page = parseDailyPage(html);

            if (page.date !== date) {
                throw new Error(`La page demandée pour ${date} annonce la date ${page.date ?? 'inconnue'}.`);
            }
            if (page.rows.size < MIN_ROWS) {
                throw new Error(
                    `Seulement ${page.rows.size} stations lues pour ${date} (${page.malformed} lignes mal formées).`,
                );
            }

            const stationsObj = {};
            for (const [id, rec] of page.rows) if (hasData(rec)) stationsObj[id] = rec;
            await writeFile(cacheFile, `${JSON.stringify({ date, stations: stationsObj })}\n`);
            daily.set(date, new Map(Object.entries(stationsObj)));

            if (page.malformed > 0) log(`  ${date} : ${page.malformed} lignes ignorées (colonnes manquantes)`);
        } catch (err) {
            // Garde l'HTML brut pour diagnostiquer (le workflow le publie en artefact).
            if (debugDir && html) {
                await mkdir(debugDir, { recursive: true });
                await writeFile(path.join(debugDir, `failed-${date}.html`), html);
            }
            if (date === lastDay) throw new Error(`Impossible de lire la page du ${date} : ${err.message}`);
            log(`  ${date} ignoré : ${err.message}`);
            if (cached) daily.set(date, toMap(cached.stations));
        }
    }
    log(`Pages téléchargées : ${fetched}, jours disponibles : ${daily.size}/${dates.length}`);

    // 4. Sortie (on n'écrit pas si seul generatedAt change : moins de commits inutiles)
    const output = buildOutput({
        stations,
        daily,
        lastDay,
        yearStart,
        generatedAt: new Date(now).toISOString(),
    });
    const previous = await readJson(outFile);
    const strip = o => JSON.stringify({ ...o, generatedAt: undefined });
    let written = false;
    if (!previous || strip(previous) !== strip(output)) {
        await mkdir(path.dirname(outFile), { recursive: true });
        await writeFile(outFile, `${JSON.stringify(output)}\n`);
        written = true;
    }
    log(`${output.stations.length} stations en sortie${written ? ' (fichier mis à jour)' : ' (inchangé)'}`);
    return { output, written, fetched };
}
