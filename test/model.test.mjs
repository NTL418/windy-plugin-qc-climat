import assert from 'node:assert/strict';
import { test } from 'node:test';

import { colorFor, formatHour, formatValue, isStale, markerHtml, popupHtml, windowLabel } from '../src/model.ts';

const station = { id: '1', name: 'Test <x>', lat: 47, lon: -71, snowDepth: 100, tmax: -3.45, q: ['tmax'], hours: [] };
const ds = { schema: 2, generatedAt: 'x', windowEnd: '2026-12-05T13:00', stations: [station] };

test('formats', () => {
    assert.equal(formatValue(station, 'snowDepth', true), '100 cm');
    assert.match(formatValue(station, 'tmax'), /^-3,[45]\*$/);
    assert.equal(formatHour({ h: ds.windowEnd, p: 0.5 }, 'p'), '0,5');
    assert.equal(formatHour({ h: ds.windowEnd }, 's'), '—');
    assert.equal(windowLabel(ds.windowEnd), '4 déc. 13 h → 5 déc. 13 h');
});

test('couleurs de la neige au sol : gris foncé à blanc', () => {
    assert.equal(colorFor(0, 'snowDepth').bg, 'rgb(77, 77, 77)');
    assert.equal(colorFor(100, 'snowDepth').bg, 'rgb(255, 255, 255)');
});

test('chaque variable a sa propre échelle', () => {
    const keys = ['tmax', 'tmin', 'tmoy', 'precip', 'rain', 'snow', 'snowDepth'];
    const at = k => colorFor(10, k).bg;
    assert.equal(new Set(keys.map(at)).size, keys.length);
    assert.equal(colorFor(0, 'tmoy').bg, 'rgb(247, 247, 247)');
});

test('marqueurs, popup et retard', () => {
    assert.equal(markerHtml(station, 'rain', true), null);
    assert.match(popupHtml(station, ds), /Test &lt;x&gt;/);
    const end = Date.parse('2026-12-05T18:00:00Z');
    assert.equal(isStale(ds, end + 3600e3), false);
    assert.equal(isStale(ds, end + 4 * 3600e3), true);
});
