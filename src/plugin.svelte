{#if isMobileOrTablet}
    <section class="qcc qcc--mobile">
        <div class="qcc-chips qcc-chips--scroll">
            {#each VARIABLES as v}
                <div
                    class="button size-s clickable"
                    class:button--variant-orange={selected === v.key}
                    on:click={() => select(v.key)}
                >
                    {v.chip}
                </div>
            {/each}
        </div>
        <div class="qcc-legend">
            <div class="qcc-legend__bar" style:background={legend} />
            <div class="qcc-legend__labels">
                {#each labels as l}<span>{l}</span>{/each}
            </div>
        </div>
        <div class="qcc-status size-xs">{statusText}</div>
    </section>
{:else}
    <section class="plugin__content qcc">
        <div
            class="plugin__title plugin__title--chevron-back"
            on:click={() => bcast.emit('rqstOpen', 'menu')}
        >
            {title}
        </div>

        <div class="qcc-chips">
            {#each VARIABLES as v}
                <div
                    class="button size-s clickable"
                    class:button--variant-orange={selected === v.key}
                    on:click={() => select(v.key)}
                >
                    {v.chip}
                </div>
            {/each}
        </div>

        <div class="size-s mb-5">{info.label}</div>
        <div class="qcc-legend">
            <div class="qcc-legend__bar" style:background={legend} />
            <div class="qcc-legend__labels">
                {#each labels as l}<span>{l}</span>{/each}
            </div>
        </div>

        <div class="qcc-status size-s mt-15">{statusText}</div>
        {#if status === 'error'}
            <div class="button button--variant-orange size-s mt-10" on:click={load}>Réessayer</div>
        {/if}
        {#if stale && dataset}
            <div class="qcc-warn size-s mt-10">
                Les données ont du retard : dernière mesure le {hourLabel(dataset.windowEnd)}.
            </div>
        {/if}

        {#if detail}
            <div class="size-s mt-15"><b>{detail.name}</b> · heure par heure (HNE)</div>
            <table class="qcc-hours size-xs">
                <thead>
                    <tr>
                        <th>Heure</th>
                        <th>Temp. moy. °C</th>
                        <th>Précip. mm</th>
                        <th>Neige cm</th>
                        <th>Au sol cm</th>
                        <th>Vent km/h</th>
                        <th>Dir.</th>
                    </tr>
                </thead>
                <tbody>
                    {#each detail.hours as row}
                        <tr>
                            <td>{hourLabel(row.h)}</td>
                            <td>{formatHour(row, 't')}</td>
                            <td>{formatHour(row, 'p')}</td>
                            <td>{formatHour(row, 'n')}</td>
                            <td>{formatHour(row, 's')}</td>
                            <td>{formatHour(row, 'w')}</td>
                            <td>{formatHour(row, 'd')}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/if}

        <div class="size-xs mt-20 qcc-foot">
            Cliquez sur une station pour voir le résumé et le détail horaire.<br />
            * donnée incomplète, estimée ou forcée.<br />
            Neige estimée : 1 mm d’eau = 1 cm.<br />
            Vent (OGRS) : calme 0, léger 1–25, modéré 26–40, fort 41–60, extrême plus de 60 km/h. La flèche indique le sens
            du déplacement du vent.<br />
            Mesures publiées par le RSCQ environ 20 minutes après l’heure, reçues ici vers :25 (peut être retardé).<br />
            Source : RSCQ, MELCCFP (Données Québec, CC-BY 4.0). Données préliminaires.
        </div>
    </section>
{/if}

<script lang="ts">
    import bcast from '@windy/broadcast';
    import { map } from '@windy/map';
    import { isMobileOrTablet } from '@windy/rootScope';

    import { onDestroy, onMount } from 'svelte';

    import config from './pluginConfig';
    import { DATA_URL, QUEBEC_BOUNDS, QUEBEC_CENTER, QUEBEC_ZOOM, VALUE_ZOOM } from './settings';
    import {
        VARIABLES,
        formatHour,
        hourLabel,
        isStale,
        legendLabels,
        legendGradient,
        markerHtml,
        popupHtml,
        windowLabel,
        varInfo,
    } from './model';

    // IMPORTANT : les types doivent être importés avec `import type`
    import type { Dataset, Station, VarKey } from './model';

    interface Entry {
        station: Station;
        marker: L.Marker | null;
        html: string | null;
    }

    const { title } = config;
    const STORAGE_KEY = 'windy-plugin-qc-climat.variable';
    const REFRESH_MS = 10 * 60 * 1000;

    let dataset: Dataset | null = null;
    let loadedAt = 0;
    let timer: ReturnType<typeof setInterval>;
    let detail: Station | null = null;
    let status: 'idle' | 'loading' | 'error' | 'ready' = 'idle';
    let stale = false;
    let shown = 0;
    let selected: VarKey = readSelected();

    let entries: Entry[] = [];
    let popup: L.Popup | null = null;
    let lastShowValue: boolean | null = null;

    $: info = varInfo(selected);
    $: legend = legendGradient(selected);
    $: labels = legendLabels(selected);
    $: statusText = describe(status, dataset, shown);

    function describe(s: typeof status, ds: Dataset | null, n: number): string {
        if (s === 'loading') return 'Chargement des données…';
        if (s === 'error') return 'Impossible de charger les données.';
        if (!ds) return '';
        return `${windowLabel(ds.windowEnd)} (HNE) · ${n} station${n > 1 ? 's' : ''}`;
    }

    function readSelected(): VarKey {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved && VARIABLES.some(v => v.key === saved)) return saved as VarKey;
        } catch {
            /* stockage indisponible : on garde la valeur par défaut */
        }
        return 'precip';
    }

    const select = (key: VarKey) => {
        selected = key;
        try {
            localStorage.setItem(STORAGE_KEY, key);
        } catch {
            /* sans conséquence */
        }
        render();
    };

    const currentZoom = (): number => {
        try {
            return map.getZoom();
        } catch {
            return QUEBEC_ZOOM;
        }
    };

    /**
     * Ferme la fenêtre de station et indique si elle était encore ouverte.
     * La carte de Windy lève une erreur si on retire une fenêtre déjà fermée.
     */
    const closePopup = (): boolean => {
        const current = popup;
        popup = null;
        if (!current) return false;
        try {
            current.remove();
            return true;
        } catch {
            return false;
        }
    };

    const openPopup = (entry: Entry) => {
        if (!dataset) return;
        closePopup();
        const { station } = entry;
        detail = station;
        popup = new L.Popup({ autoClose: false, closeOnClick: false, maxWidth: 260 })
            .setLatLng([station.lat, station.lon])
            .setContent(popupHtml(station, dataset))
            .openOn(map);
    };

    const removeMarkers = () => {
        closePopup();
        for (const e of entries) {
            e.marker?.remove();
            e.marker = null;
            e.html = null;
        }
    };

    function render() {
        if (!dataset) return;
        const showValue = currentZoom() >= VALUE_ZOOM;
        lastShowValue = showValue;
        let n = 0;

        for (const entry of entries) {
            const html = markerHtml(entry.station, selected, showValue);

            if (html === null) {
                // Pas de valeur pour cette variable : la station est masquée.
                entry.marker?.remove();
                entry.marker = null;
                entry.html = null;
                continue;
            }
            n++;
            if (entry.marker && entry.html === html) continue;

            const icon = L.divIcon({
                className: 'qcc-marker',
                html,
                iconSize: showValue ? [48, 20] : [12, 12],
                iconAnchor: showValue ? [24, 10] : [6, 6],
            });

                        entry.marker?.remove();
            const marker = new L.Marker([entry.station.lat, entry.station.lon], { icon });
            marker.on('click', () => openPopup(entry));
            marker.addTo(map);
            entry.marker = marker;
            entry.html = html;
        }
        shown = n;
    }

    const onZoomEnd = () => {
        // Le contenu des marqueurs ne change qu'au passage du seuil de zoom.
        if (currentZoom() >= VALUE_ZOOM !== lastShowValue) render();
    };

    async function load() {
        if (!dataset) status = 'loading';
        try {
            const res = await fetch(DATA_URL, { cache: 'no-cache' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const ds = (await res.json()) as Dataset;
            if (ds.schema !== 2 || !Array.isArray(ds.stations)) throw new Error('Format inattendu');

            loadedAt = Date.now();
            stale = isStale(ds, loadedAt);
            status = 'ready';
            // Rien de neuf : on ne redessine pas.
            if (ds.generatedAt === dataset?.generatedAt) return;

            const popupWasOpen = closePopup();
            removeMarkers();
            dataset = ds;
            entries = ds.stations.map(station => ({ station, marker: null, html: null }));
            render();

            // La station consultée reste affichée avec ses nouvelles valeurs.
            const entry = entries.find(e => e.station.id === detail?.id);
            detail = entry?.station ?? null;
            if (entry && popupWasOpen) openPopup(entry);
        } catch (err) {
            console.error('[qc-climat]', err);
            // Si des données sont déjà affichées, on les garde.
            if (!dataset) status = 'error';
        }
    }

    const centerOnQuebecIfNeeded = () => {
        try {
            if (!map.getBounds().intersects(L.latLngBounds(QUEBEC_BOUNDS))) {
                map.setView(QUEBEC_CENTER, QUEBEC_ZOOM);
            }
        } catch {
            /* on laisse la carte où elle est */
        }
    };

    export const onopen = (_params: unknown) => {
        centerOnQuebecIfNeeded();
        if (!dataset || Date.now() - loadedAt > REFRESH_MS) load();
        else render();
    };

    onMount(() => {
        map.on('zoomend', onZoomEnd);
        timer = setInterval(load, REFRESH_MS);
    });

    onDestroy(() => {
        map.off('zoomend', onZoomEnd);
        clearInterval(timer);
        removeMarkers();
        entries = [];
    });
</script>

<style lang="less">
    .qcc {
        padding-top: 5px;
    }
    .qcc-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 10px 0 14px;
        &--scroll {
            flex-wrap: nowrap;
            overflow-x: auto;
            margin: 4px 0 8px;
            .button {
                flex: 0 0 auto;
                white-space: nowrap;
            }
        }
    }
    .qcc--mobile {
        padding: 4px 10px;
    }
    .qcc-legend {
        &__bar {
            height: 10px;
            border-radius: 5px;
            border: 1px solid rgba(0, 0, 0, 0.35);
        }
        &__labels {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            margin-top: 2px;
            opacity: 0.8;
        }
    }
    .qcc-hours {
        width: 100%;
        margin-top: 6px;
        border-collapse: collapse;
        th,
        td {
            padding: 2px 3px;
            text-align: right;
            white-space: nowrap;
        }
        th {
            white-space: normal;
            vertical-align: bottom;
        }
        th:first-child,
        td:first-child {
            text-align: left;
        }
    }
    .qcc-warn {
        color: #f5a623;
    }
    .qcc-foot {
        opacity: 0.7;
        line-height: 1.5;
    }

    // Les marqueurs et le popup vivent dans le DOM de la carte, hors de ce composant.
    :global(.qcc-marker) {
        background: transparent;
        border: none;
        text-align: center;
    }
    :global(.qcc-arrow) {
        display: inline-block;
        font-size: 14px;
        line-height: 18px;
    }
    :global(.qcc-popup .qcc-wind-title) {
        margin-top: 8px;
    }
    :global(.qcc-dot) {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        border: 1px solid rgba(0, 0, 0, 0.55);
        box-sizing: border-box;
        cursor: pointer;
    }
    :global(.qcc-pill) {
        display: inline-block;
        min-width: 30px;
        height: 20px;
        padding: 0 6px;
        border-radius: 10px;
        border: 1px solid rgba(0, 0, 0, 0.55);
        box-sizing: border-box;
        font: 600 11px/18px sans-serif;
        white-space: nowrap;
        cursor: pointer;
    }
    :global(.qcc-popup) {
        color: #111;
        min-width: 200px;
        font: 12px/1.4 sans-serif;
    }
    :global(.qcc-popup .qcc-title) {
        font-weight: 700;
        font-size: 14px;
    }
    :global(.qcc-popup .qcc-sub) {
        opacity: 0.7;
    }
    :global(.qcc-popup table) {
        margin: 8px 0 4px;
        border-collapse: collapse;
        width: 100%;
    }
    :global(.qcc-popup .qcc-l) {
        padding: 2px 10px 2px 0;
    }
    :global(.qcc-popup .qcc-v) {
        padding: 2px 0;
        text-align: right;
        font-weight: 600;
        white-space: nowrap;
    }
    :global(.qcc-popup .qcc-note) {
        font-size: 11px;
        opacity: 0.7;
        margin-top: 2px;
    }
</style>
