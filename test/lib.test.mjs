import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutput } from '../collector/lib.mjs';

const feature = (id, time, values = {}) => ({
    properties: { NO_STATION: id, NOM_STATION: `Station ${id}`, DATE_RECUEILLIE: time, ALTITUDE: 100, ...values },
    geometry: { type: 'Point', coordinates: [-71, 47] },
});
const hour = i => new Date(Date.UTC(2026, 11, 4, 13 + i)).toISOString().slice(0, 19).replace('T', ' ');

test('résumé sur 24 heures', () => {
    // 25 mesures : la plus ancienne (i = 0) est hors fenêtre.
    const features = Array.from({ length: 25 }, (_, i) =>
        feature('A', hour(i), {
            TMAX: i === 0 ? 99 : i,
            TMIN: -i,
            TMOY: 2,
            PREC: i === 0 ? 50 : 0.1,
            NEIGE: i === 0 ? 50 : 0.1,
            NESOL: i,
            NESOL_CS: 1,
        }),
    );
    const out = buildOutput({ features }, new Set(['A']), 'x');
    const [st] = out.stations;
    assert.deepEqual([st.lat, st.lon], [47, -71]);
    assert.equal(out.windowEnd, '2026-12-05T13:00');
    assert.equal(st.hours.length, 24);
    assert.equal(st.hours[0].h, '2026-12-05T13:00');
    assert.deepEqual([st.tmax, st.tmin, st.tmoy, st.precip, st.snow, st.snowDepth], [24, -24, 2, 2.4, 2.4, 24]);
    assert.equal(st.rain, undefined);
    assert.equal(st.q, undefined);
});

test('astérisque : valeur incomplète ou estimée, et filtre des stations', () => {
    const features = [
        feature('A', hour(24), { TMAX: 1, TMAX_CS: 1, NESOL: 5, NESOL_CS: 3, PREC: null }),
        feature('B', hour(24), { TMAX: 1 }),
    ];
    const out = buildOutput({ features }, new Set(['A']), 'x');
    assert.equal(out.stations.length, 1);
    assert.deepEqual(out.stations[0].q, ['tmax', 'snowDepth']);
    assert.equal(out.stations[0].precip, undefined);
    assert.deepEqual(out.stations[0].hours[0].q, ['s']);
});

test('vent : dernière lecture et tableau horaire', () => {
    const features = [
        feature('A', '2026-12-05 12:00:00', { VVIT: 10, VVIT_MAX: 20, VDIR: 90 }),
        // Heure la plus récente sans vitesse : on prend la lecture précédente.
        feature('A', '2026-12-05 13:00:00', {}),
        feature('B', '2026-12-05 13:00:00', { VVIT: 0 }),
        feature('C', '2026-12-05 13:00:00', { TMAX: 1 }),
    ];
    const out = buildOutput({ features }, new Set(['A', 'B', 'C']), 'x');
    const [a, b, c] = out.stations;
    assert.deepEqual(a.wind, { h: '2026-12-05T12:00', v: 10, x: 20, d: 90 });
    assert.equal(a.hours[1].w, 10);
    assert.equal(a.hours[1].d, 90);
    assert.deepEqual(b.wind, { h: '2026-12-05T13:00', v: 0 });
    assert.equal(c.wind, undefined);
});
