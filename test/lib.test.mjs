import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, buildOutput, datesBetween, lastCompleteDay, parseCell, parseDailyPage, parsePageDate, parseStationsCsv } from '../collector/lib.mjs';
import { STATIONS_CSV, bulkStations, cells, makePage } from './helpers.mjs';

test('parseCell : valeurs, statuts, manquants', () => {
    assert.deepEqual(parseCell('-2,7 I'), { v: -2.7, f: 'I' });
    assert.deepEqual(parseCell('0,0'), { v: 0, f: '' });
    assert.deepEqual(parseCell('12'), { v: 12, f: '' });
    assert.deepEqual(parseCell('−3,0'), { v: -3, f: '' }); // signe moins typographique
    assert.deepEqual(parseCell('32,6 I'), { v: 32.6, f: 'I' });
    assert.deepEqual(parseCell('—'), { v: null, f: '' });
    assert.deepEqual(parseCell('  '), { v: null, f: '' });
    assert.deepEqual(parseCell('T'), { v: 0, f: 'T' });
    assert.deepEqual(parseCell('n/d'), { v: null, f: '?' });
});

test('parsePageDate : accents, 1er, encodage cassé', () => {
    assert.equal(parsePageDate('<h2>Au Québec, le 1 décembre 2026</h2>'), '2026-12-01');
    assert.equal(parsePageDate('<h2>Au Québec, le 1er août 2026</h2>'), '2026-08-01');
    assert.equal(parsePageDate('<h2>Au QuÃ©bec, le 15 fÃ©vrier 2026</h2>'), '2026-02-15');
    assert.equal(parsePageDate('<h2>Au QuÃ©bec, le 9 dÃ©cembre 2026</h2>'), '2026-12-09');
    assert.equal(parsePageDate('<h2>Au Québec, le 3 mars 2026</h2>'), '2026-03-03');
    assert.equal(parsePageDate('<h2>Au Québec, le 3 mai 2026</h2>'), '2026-05-03');
    assert.equal(parsePageDate('<p>rien</p>'), null);
});

test('lastCompleteDay : bascule à 08h00 HNE (heure normale, toute l’année)', () => {
    const d = s => lastCompleteDay(new Date(s).getTime());
    assert.equal(d('2026-12-01T21:05:00-05:00'), '2026-11-30');
    assert.equal(d('2026-12-01T08:00:00-05:00'), '2026-11-30'); // la journée du 30 vient de finir
    assert.equal(d('2026-12-01T07:59:00-05:00'), '2026-11-29');
    assert.equal(d('2027-01-01T09:00:00-05:00'), '2026-12-31');
    // Été : 08h00 HNE = 09h00 heure locale (EDT) = 13h00 UTC
    assert.equal(d('2026-07-10T09:00:00-04:00'), '2026-07-09');
    assert.equal(d('2026-07-10T08:59:00-04:00'), '2026-07-08');
});

test('addDays / datesBetween traversent les mois et années', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
    assert.equal(datesBetween('2026-01-01', '2026-12-31').length, 365);
    assert.deepEqual(datesBetween('2026-11-30', '2026-11-30'), ['2026-11-30']);
});

test('parseStationsCsv : BOM, guillemets, coordonnées invalides', () => {
    const csv = `${STATIONS_CSV}"BAD","X","Sans coordonnées",,,\n"7099999","Y","Nom, avec virgule",46.1,-71.2,10\n`;
    const m = parseStationsCsv(csv);
    assert.equal(m.size, 7);
    assert.equal(m.get('7020828').name, 'Bonsecours');
    assert.equal(m.get('7020828').lat, 45.40109);
    assert.equal(m.get('7099999').name, 'Nom, avec virgule');
    assert.ok(!m.has('BAD'));
});

for (const variant of [0, 1, 2, 3]) {
    test(`parseDailyPage : variante de balisage ${variant}`, () => {
        const html = makePage(
            '2026-11-30',
            [
                { id: '7020828', name: 'Bonsecours', cells: cells({ x: 1.2, n: -3.4, p: 4.5, s: 12 }), flags: { 0: 'I', 5: 'I' } },
                { id: '7060082', name: 'Albanel-2', cells: cells({ x: -4.6, n: -6.7 }) },
                { id: '7100070', name: 'Akulivik', cells: cells({}) },
            ],
            variant,
        );
        const { date, rows, malformed } = parseDailyPage(html);
        assert.equal(date, '2026-11-30');
        assert.equal(malformed, 0);
        assert.equal(rows.size, 3); // le « piège » dans <script> est ignoré
        assert.ok(!rows.has('FAKE'));
        assert.deepEqual(rows.get('7020828'), { x: 1.2, n: -3.4, p: 4.5, s: 12, f: { x: 'I', p: 'I' } });
        assert.deepEqual(rows.get('7060082'), { x: -4.6, n: -6.7 });
        assert.deepEqual(rows.get('7100070'), {});
    });
}

test('parseDailyPage : ligne avec colonnes manquantes comptée comme mal formée', () => {
    const html = makePage('2026-11-30', [{ id: '7020828', name: 'Bonsecours', cells: [1, 2, 3] }]);
    const { rows, malformed } = parseDailyPage(html);
    assert.equal(rows.size, 0);
    assert.equal(malformed, 1);
});

test('buildOutput : cumul, jours manquants, stations sans donnée exclues', () => {
    const stations = parseStationsCsv(STATIONS_CSV + bulkStations(0).split('\n').slice(1).join('\n'));
    const daily = new Map([
        ['2026-01-01', new Map([['7020828', { p: 2.5 }], ['7060082', { p: 1 }]])],
        ['2026-01-02', new Map([['7020828', { p: 0, f: { p: 'T' } }]])],
        [
            '2026-01-03',
            new Map([
                ['7020828', { x: -1, n: -9, p: 3.3, s: 15, f: { p: 'I' } }],
                ['7050141', { x: 0.5, n: -2 }],
            ]),
        ],
    ]);
    const out = buildOutput({ stations, daily, lastDay: '2026-01-03', yearStart: '2026-01-01', generatedAt: 'T' });
    const byId = Object.fromEntries(out.stations.map(s => [s.id, s]));

    assert.equal(out.yearDays, 3);
    assert.equal(byId['7020828'].precipYear, 5.8);
    assert.equal(byId['7020828'].yearMissing, 0);
    assert.equal(byId['7020828'].yearFlagged, 1); // le 3 janvier est « incomplet »
    assert.equal(byId['7020828'].precip24, 3.3);
    assert.equal(byId['7020828'].snowDepth, 15);
    assert.deepEqual(byId['7020828'].flags, { p: 'I' });

    // Albanel-2 : une seule journée avec précip sur 3 -> 2 jours manquants
    assert.equal(byId['7060082'].precipYear, 1);
    assert.equal(byId['7060082'].yearMissing, 2);
    assert.equal(byId['7060082'].precip24, undefined);

    // Amqui-2 : températures seulement, pas de cumul
    assert.equal(byId['7050141'].tmax, 0.5);
    assert.equal(byId['7050141'].precipYear, undefined);

    // Akulivik : aucune donnée -> absente
    assert.ok(!byId['7100070']);
});
