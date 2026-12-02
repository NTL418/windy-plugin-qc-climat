// Teste la logique pure du plugin (src/model.ts) directement avec Node (suppression des types intégrée).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    VARIABLES,
    colorFor,
    escapeHtml,
    formatNumber,
    formatValue,
    isQuestionable,
    isStale,
    lastCompleteDay,
    legendGradient,
    markerHtml,
    popupHtml,
    shortDate,
    windowLabel,
} from '../src/model.ts';

const station = {
    id: '7020828',
    name: 'Bonsecours <test>',
    lat: 45.4,
    lon: -72.27,
    alt: 302,
    tmax: 1.2,
    tmin: -3.45,
    precip24: 4.5,
    snowDepth: 12,
    precipYear: 845.2,
    yearMissing: 3,
    yearFlagged: 0,
    flags: { x: 'I', s: 'T' },
};
const ds = { schema: 1, generatedAt: 'x', lastCompleteDay: '2026-11-30', yearStart: '2026-01-01', yearDays: 334, stations: [station] };

test('formatNumber : virgule, pas de -0', () => {
    assert.equal(formatNumber(4.5, 1), '4,5');
    assert.equal(formatNumber(-0.04, 1), '0,0');
    assert.equal(formatNumber(845.2, 0), '845');
    assert.equal(formatNumber(-12.34, 1), '-12,3');
});

test('astérisque : statut douteux ou jours manquants, pas pour T (trace)', () => {
    assert.equal(isQuestionable(station, 'tmax'), true); // flag I
    assert.equal(isQuestionable(station, 'snowDepth'), false); // flag T = trace
    assert.equal(isQuestionable(station, 'tmin'), false);
    assert.equal(isQuestionable(station, 'precipYear'), true); // 3 jours manquants
    assert.equal(isQuestionable({ ...station, yearMissing: 0 }, 'precipYear'), false);
    assert.equal(isQuestionable({ ...station, yearMissing: 0, yearFlagged: 2 }, 'precipYear'), true);
});

test('formatValue : unité, astérisque, valeur absente', () => {
    assert.equal(formatValue(station, 'tmax'), '1,2*');
    assert.equal(formatValue(station, 'tmax', true), '1,2* °C');
    assert.equal(formatValue(station, 'precipYear', true), '845* mm');
    assert.equal(formatValue({ ...station, snowDepth: undefined }, 'snowDepth'), null);
});

test('couleurs : bornes, interpolation, contraste', () => {
    for (const v of VARIABLES) {
        const lo = colorFor(v.stops[0][0] - 1000, v.key);
        const hi = colorFor(v.stops[v.stops.length - 1][0] + 1000, v.key);
        assert.match(lo.bg, /^rgb\(\d+, \d+, \d+\)$/);
        assert.match(hi.bg, /^rgb\(\d+, \d+, \d+\)$/);
    }
    // Neige claire -> texte foncé ; très profonde -> texte clair
    assert.equal(colorFor(0, 'snowDepth').fg, '#111');
    assert.equal(colorFor(300, 'snowDepth').fg, '#fff');
    // Froid -> bleu (b > r), chaud -> rouge (r > b)
    const cold = colorFor(-25, 'tmin').bg.match(/\d+/g).map(Number);
    const hot = colorFor(28, 'tmax').bg.match(/\d+/g).map(Number);
    assert.ok(cold[2] > cold[0]);
    assert.ok(hot[0] > hot[2]);
    // Interpolation à mi-chemin entre deux arrêts
    assert.notEqual(colorFor(7.5, 'precip24').bg, colorFor(5, 'precip24').bg);
    assert.match(legendGradient('tmax'), /^linear-gradient\(to right, #4b2e83 0\.0%/);
});

test('marqueurs : point au loin, pastille près, rien sans valeur, HTML échappé', () => {
    assert.match(markerHtml(station, 'tmax', false), /qcc-dot/);
    assert.match(markerHtml(station, 'tmax', true), />1,2\*<\/div>$/);
    assert.equal(markerHtml({ ...station, tmax: undefined }, 'tmax', true), null);
    assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('popup : cinq valeurs, jours manquants, légende, nom échappé', () => {
    const html = popupHtml(station, ds);
    assert.ok(html.includes('Bonsecours &lt;test&gt;'));
    assert.ok(!html.includes('<test>'));
    assert.ok(html.includes('4,5 mm'));
    assert.ok(html.includes('1,2* °C'));
    assert.ok(html.includes('-3,5 °C') || html.includes('-3,4 °C'));
    assert.ok(html.includes('12 cm'));
    assert.ok(html.includes('845* mm'));
    assert.ok(html.includes('3 jours sans donnée depuis le 1er janv.'));
    assert.ok(html.includes('30 nov. 08 h → 1er déc. 08 h'));
    assert.ok(html.includes('* donnée incomplète'));
    assert.ok(html.includes('302 m'));
    // Station sans neige au sol : tiret, pas « undefined »
    const noSnow = popupHtml({ ...station, snowDepth: undefined }, ds);
    assert.ok(!noSnow.includes('undefined'));
    assert.ok(noSnow.includes('Neige au sol</td><td class="qcc-v">—'));
});

test('dates : jour complet et retard', () => {
    const at = s => new Date(s).getTime();
    assert.equal(lastCompleteDay(at('2026-12-01T21:05:00-05:00')), '2026-11-30');
    assert.equal(lastCompleteDay(at('2026-12-01T07:59:00-05:00')), '2026-11-29');
    assert.equal(shortDate('2026-12-01'), '1er déc.');
    assert.equal(windowLabel('2026-12-31'), '31 déc. 08 h → 1er janv. 08 h');
    assert.equal(isStale(ds, at('2026-12-01T21:05:00-05:00')), false);
    assert.equal(isStale(ds, at('2026-12-02T09:00:00-05:00')), false); // attendu : 1er déc., on a 30 nov. -> 1 jour de retard toléré
    assert.equal(isStale(ds, at('2026-12-03T09:00:00-05:00')), true);
});
