// Fabrique de pages synthétiques qui imitent le tableau du ministère.
// On ne connaît pas le HTML exact de la vraie page : on teste donc plusieurs
// variantes de balisage plausibles (statut dans la cellule, dans <sup>,
// dans sa propre cellule, balises fermantes omises).

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const frDate = iso => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d === 1 ? '1' : d} ${MONTHS[m - 1]} ${y}`;
};

const fmt = v => (v === null || v === undefined ? '—' : String(v).replace('.', ','));

/**
 * @param rows [{ id, name, cells: [9 valeurs ou null], flags?: {index: lettre} }]
 * @param variant 0..3 : style de balisage
 */
export function makePage(date, rows, variant = 0) {
    const body = rows
        .map(r => {
            const link = `<a href="sommaire.asp?cle=${r.id}&amp;date_selection=${date}" title="Voyez le sommaire">${r.name}</a>`;
            const tds = r.cells.map((v, i) => {
                const flag = r.flags?.[i] ?? '';
                const val = fmt(v);
                if (variant === 0) return `<td class="num">${val}${flag ? ` ${flag}` : ''}</td>`;
                if (variant === 1) return `<td class="num">${val}${flag ? `&nbsp;<sup>${flag}</sup>` : ''}</td>`;
                if (variant === 2) return `<td>${val}</td>${flag ? `<td>${flag}</td>` : ''}`;
                // variante 3 : balises fermantes omises, comme les vieilles pages ASP
                return `<td>${val}${flag ? ` ${flag}` : ''}`;
            });
            return variant === 3
                ? `<tr><td>${link}${tds.join('')}\n`
                : `<tr><td>${link}</td>${tds.join('')}</tr>`;
        })
        .join('\n');

    return `<!DOCTYPE html><html><head><title>Température moyenne</title>
<script>var x = "<tr><td><a href='sommaire.asp?cle=FAKE'>piège</a></td>";</script></head><body>
<h2>Au Québec, le ${frDate(date)}</h2>
<table><tr><th>Station</th><th>Maximale (°C)</th><th>Moyenne (°C)</th><th>Minimale (°C)</th><th>Pluie (mm)</th><th>Neige (cm)</th><th>Totale (mm)</th><th>Épaisseur</th><th>Équivalent en eau</th><th>Densité</th></tr>
${body}
</table>
<ul><li>La journée climatologique commence à 08h01 HNE</li></ul></body></html>`;
}

/** Neuf colonnes : tmax, tmoy, tmin, pluie, neige, ptot, sol, sol_eau, sol_dens */
export const cells = ({ x = null, n = null, p = null, s = null }) => [x, x === null || n === null ? null : (x + n) / 2, n, null, null, p, s, null, null];

export const STATIONS_CSV = `﻿"NO_STATION","NO_RMCQ","NOM_STATION","LAT","LONG","ALT"
"7020828","CQ1M","Bonsecours",45.40109,-72.27015,302
"7060082","CQI9","Albanel-2",48.89156,-72.45215,155
"7050141","CQF1","Amqui-2",48.42921,-67.44510,181
"7100070","CMQL","Akulivik",60.83421,-78.16956,77
"7030170","CQ1C","Angers",45.54627,-75.55508,109
"7016283","CQP1","Québec - Parc Duberger",46.81577,-71.29351,13
`;

/** Génère assez de stations bidon pour passer le seuil de 100 lignes. */
export function bulkStations(n = 120) {
    const lines = ['"NO_STATION","NO_RMCQ","NOM_STATION","LAT","LONG","ALT"'];
    for (let i = 0; i < n; i++) lines.push(`"9${String(i).padStart(6, '0')}","X${i}","Station ${i}",${45 + i / 100},${-70 - i / 100},${100 + i}`);
    return lines.join('\n') + '\n';
}
