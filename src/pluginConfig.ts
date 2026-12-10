import type { ExternalPluginConfig } from '@windy/interfaces';

const config: ExternalPluginConfig = {
    name: 'windy-plugin-qc-climat',
    version: '0.2.3',
    icon: '🌨️',
    title: 'Climat Québec',
    description:
        'Observations des stations du ministère de l’Environnement du Québec : températures, précipitations, pluie, neige et neige au sol des 24 dernières heures.',
    author: 'NTL418',
    repository: 'https://github.com/NTL418/windy-plugin-qc-climat',
    desktopUI: 'rhpane',
    mobileUI: 'small',
    desktopWidth: 320,
    routerPath: '/qc-climat',
    private: true,
};

export default config;
