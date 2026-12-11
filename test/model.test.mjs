import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cardinal, colorFor, legendLabels, formatHour, formatValue, isStale, markerHtml, popupHtml, windowLabel } from '../src/model.ts';

const station = { id: '1', name: 'Test <x>', lat: 47, lon: -71, snowDepth: 100, tmax: -3.45, q: ['tmax'], hours: [] };
const ds = { schema: 2, generatedAt: 'x', windowEnd: '2026-12-05T13:00', stations: [station] };

test('formats', () => {
    assert.equal(formatValue(station, 'snowDepth', true), '100 cm');
    assert.match(formatValue(station, 'tmax'), /^-3,[45]\*$/);
    assert.equal(formatHour({ h: ds.windowEnd, p: 0.5 }, 'p'), '0,5');
    assert.equal(formatHour({ h: ds.windowEnd }, 's'), '—');
    assert.equal(windowLabel(ds.windowEnd), '4 déc. 13 h → 5 déc. 13 h');
});

test('chaque variable a sa propre échelle', () => {
    // Les températures partagent une échelle ; précipitation, pluie, neige et neige au sol, celle du RSCQ.
    assert.notEqual(colorFor(10, 'tmoy').bg, colorFor(10, 'precip').bg);
    for (const k of ['rain', 'snow', 'snowDepth']) assert.equal(colorFor(10, k).bg, colorFor(10, 'precip').bg);
    assert.equal(colorFor(10, 'tmax').bg, colorFor(10, 'tmoy').bg);
    assert.equal(colorFor(10, 'tmin').bg, colorFor(10, 'tmoy').bg);
    assert.equal(colorFor(0, 'tmoy').bg, 'rgb(247, 247, 247)');
});

test('précipitation, pluie, neige et neige au sol : classes du RSCQ', () => {
    assert.equal(colorFor(0, 'precip').bg, 'rgb(230, 230, 230)');
    assert.equal(colorFor(0.1, 'rain').bg, 'rgb(230, 230, 230)');
    assert.equal(colorFor(0.2, 'precip').bg, 'rgb(197, 238, 110)');
    assert.equal(colorFor(1.9, 'precip').bg, 'rgb(197, 238, 110)');
    assert.equal(colorFor(2, 'rain').bg, 'rgb(159, 200, 76)');
    assert.equal(colorFor(80, 'precip').bg, 'rgb(122, 32, 168)');
    assert.equal(colorFor(0, 'snowDepth').bg, 'rgb(230, 230, 230)');
    assert.equal(colorFor(30, 'snow').bg, 'rgb(154, 42, 217)');
    assert.deepEqual(legendLabels('snow'), ['0', '0,2', '2', '4', '6', '8', '10', '15', '20', '25', '>50 cm']);
    assert.deepEqual(legendLabels('precip'), ['0', '0,2', '2', '4', '6', '8', '10', '15', '20', '25', '>50 mm']);
});

test('marqueurs, popup et retard', () => {
    assert.equal(markerHtml(station, 'rain', true), null);
    assert.match(popupHtml(station, ds), /Test &lt;x&gt;/);
    const end = Date.parse('2026-12-05T18:00:00Z');
    assert.equal(isStale(ds, end + 3600e3), false);
    assert.equal(isStale(ds, end + 4 * 3600e3), true);
});

test('vent : classes OGRS, flèche et direction', () => {
    const wind = (v, d) => ({ ...station, wind: { h: '2026-12-05T13:00', v, d } });
    const bg = v => colorFor(v, 'wind').bg;
    assert.equal(new Set([0, 1, 26, 41, 61].map(bg)).size, 5);
    assert.equal(bg(1), bg(25));
    assert.equal(bg(26), bg(40));
    assert.equal(bg(41), bg(60));
    // Vent du nord (0°) : la flèche pointe vers le sud (180°).
    assert.match(markerHtml(wind(10, 0), 'wind', true), /rotate\(180deg\)/);
    // Sans direction, ou vent calme : pastille sans flèche.
    assert.doesNotMatch(markerHtml(wind(10, undefined), 'wind', true), /qcc-arrow/);
    assert.doesNotMatch(markerHtml(wind(0, 90), 'wind', true), /qcc-arrow/);
    // Sans vitesse : masquée.
    assert.equal(markerHtml(station, 'wind', true), null);
    assert.deepEqual(['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO', 'N'].map((_, i) => cardinal(i * 45)), ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO', 'N']);
    assert.equal(cardinal(350), 'N');
    assert.equal(formatHour({ h: 'x', d: 225 }, 'd'), 'SO');
    assert.match(popupHtml(wind(12, 270), ds), /<td class="qcc-v">O<\/td>/);
    assert.match(popupHtml(wind(12, undefined), ds), /—\*/);
});
