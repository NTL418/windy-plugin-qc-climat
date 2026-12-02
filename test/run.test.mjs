import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { STATIONS_URL, run } from '../collector/run.mjs';
import { STATIONS_CSV, bulkStations, cells, makePage } from './helpers.mjs';

const NOW = new Date('2026-12-01T21:05:00-05:00').getTime();
const DAY = 24 * 3600 * 1000;
const MISSING_DAYS = new Set(['2026-02-01', '2026-02-02', '2026-02-03', '2026-02-04', '2026-02-05', '2026-02-06', '2026-02-07', '2026-02-08', '2026-02-09', '2026-02-10']);

const CSV = STATIONS_CSV + bulkStations(120).split('\n').slice(1).join('\n');

function pageFor(date) {
    const rows = [];
    for (let i = 0; i < 120; i++) {
        rows.push({ id: `9${String(i).padStart(6, '0')}`, name: `Station ${i}`, cells: cells({ x: -5, n: -10, p: 1, s: 20 }) });
    }
    rows.push({
        id: '7020828',
        name: 'Bonsecours',
        cells: cells({ x: 1, n: -2, p: 1, s: 10 }),
        flags: date === '2026-11-30' ? { 0: 'I' } : {},
    });
    rows.push({ id: '7060082', name: 'Albanel-2', cells: cells({ x: -4, n: -6, p: MISSING_DAYS.has(date) ? null : 1 }) });
    rows.push({ id: '7050141', name: 'Amqui-2', cells: cells({ x: 0, n: -3 }) });
    rows.push({ id: '7100070', name: 'Akulivik', cells: cells({}) });
    rows.push({ id: '8888888', name: 'Hors liste', cells: cells({ x: 9, n: 9, p: 9, s: 9 }) });
    return makePage(date, rows, Number(date.slice(-2)) % 4);
}

function makeEnv(overrides = {}) {
    const calls = [];
    const fetchText = async url => {
        calls.push(url);
        if (url === STATIONS_URL) return CSV;
        const date = new URL(url).searchParams.get('date_selection');
        if (overrides[date]) return overrides[date];
        return pageFor(date);
    };
    return { calls, fetchText };
}

async function sandbox(name) {
    const dir = path.join(import.meta.dirname, '..', 'tmp', `test-${name}-${process.pid}`);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    return { dir, dataDir: path.join(dir, 'data'), outFile: path.join(dir, 'docs', 'stations.json'), debugDir: path.join(dir, 'debug') };
}

const quiet = () => {};
const base = { log: quiet, sleep: async () => {}, delayMs: 0 };

test('passage complet, puis passage incrémental, puis lendemain', async () => {
    const sb = await sandbox('full');
    try {
        // --- 1er passage : tout est téléchargé (1er janvier -> 30 novembre = 334 jours)
        const env1 = makeEnv();
        const r1 = await run({ ...base, ...sb, now: NOW, fetchText: env1.fetchText });
        assert.equal(r1.fetched, 334);
        assert.equal(env1.calls.length, 335);
        assert.equal((await readdir(path.join(sb.dataDir, 'daily'))).length, 334);

        const out1 = JSON.parse(await readFile(sb.outFile, 'utf8'));
        assert.equal(out1.lastCompleteDay, '2026-11-30');
        assert.equal(out1.yearStart, '2026-01-01');
        assert.equal(out1.yearDays, 334);
        const by = Object.fromEntries(out1.stations.map(s => [s.id, s]));

        assert.equal(by['7020828'].precipYear, 334);
        assert.equal(by['7020828'].yearMissing, 0);
        assert.equal(by['7020828'].precip24, 1);
        assert.equal(by['7020828'].tmax, 1);
        assert.equal(by['7020828'].snowDepth, 10);
        assert.deepEqual(by['7020828'].flags, { x: 'I' });
        assert.equal(by['7060082'].precipYear, 324);
        assert.equal(by['7060082'].yearMissing, 10);
        assert.equal(by['7050141'].precipYear, undefined);
        assert.ok(!by['7100070'], 'station sans aucune donnée exclue');
        assert.ok(!by['8888888'], 'station absente de la liste des coordonnées exclue');
        assert.equal(out1.stations.length, 120 + 3);

        // --- 2e passage, même heure : seuls les 3 derniers jours sont retéléchargés, fichier inchangé
        const env2 = makeEnv();
        const r2 = await run({ ...base, ...sb, now: NOW, fetchText: env2.fetchText });
        assert.equal(r2.fetched, 3);
        assert.equal(r2.written, false);

        // --- Lendemain soir : un nouveau jour complet (1er décembre), cumul +1
        const env3 = makeEnv();
        const r3 = await run({ ...base, ...sb, now: NOW + DAY, fetchText: env3.fetchText });
        assert.equal(r3.fetched, 3);
        assert.equal(r3.output.lastCompleteDay, '2026-12-01');
        const by3 = Object.fromEntries(r3.output.stations.map(s => [s.id, s]));
        assert.equal(by3['7020828'].precipYear, 335);
        assert.equal(r3.written, true);
    } finally {
        await rm(sb.dir, { recursive: true, force: true });
    }
});

test('un ancien jour illisible est sauté sans bloquer le reste', async () => {
    const sb = await sandbox('skip');
    try {
        // La page du 3 mars renvoie en fait la page d'un autre jour : on la rejette.
        const env = makeEnv({ '2026-03-03': pageFor('2026-03-04') });
        const r = await run({ ...base, ...sb, now: NOW, fetchText: env.fetchText });
        const by = Object.fromEntries(r.output.stations.map(s => [s.id, s]));
        assert.equal(by['7020828'].yearMissing, 1);
        assert.equal(by['7020828'].precipYear, 333);
        assert.ok(!(await readdir(path.join(sb.dataDir, 'daily'))).includes('2026-03-03.json'), 'rien de faux dans le cache');
    } finally {
        await rm(sb.dir, { recursive: true, force: true });
    }
});

test('si la page du dernier jour est illisible : erreur, et l’HTML est conservé', async () => {
    const sb = await sandbox('fail');
    try {
        const env = makeEnv({ '2026-11-30': '<html><body><h2>Au Québec, le 30 novembre 2026</h2><p>Maintenance</p></body></html>' });
        await assert.rejects(run({ ...base, ...sb, now: NOW, fetchText: env.fetchText }), /30|Impossible/);
        const saved = await readdir(sb.debugDir);
        assert.deepEqual(saved, ['failed-2026-11-30.html']);
        await assert.rejects(readFile(sb.outFile), 'aucune sortie écrite en cas d’échec');
    } finally {
        await rm(sb.dir, { recursive: true, force: true });
    }
});

test('liste de stations trop courte : erreur', async () => {
    const sb = await sandbox('stations');
    try {
        const fetchText = async url => (url === STATIONS_URL ? STATIONS_CSV : pageFor('2026-11-30'));
        await assert.rejects(run({ ...base, ...sb, now: NOW, fetchText }), /Liste de stations suspecte/);
    } finally {
        await rm(sb.dir, { recursive: true, force: true });
    }
});
