import type { ExternalPluginConfig } from '@windy/interfaces';

const config: ExternalPluginConfig = {
    name: 'windy-plugin-qc-climat',
    version: '0.1.0',
    icon: '🌨️',
    title: 'Climat Québec',
    description:
        'Observations des stations du ministère de l’Environnement du Québec : précipitations 24 h et cumul annuel, neige au sol, températures max et min.',
    author: 'NTL',
    repository: 'https://github.com/NTL418/windy-plugin-qc-climat',
    desktopUI: 'rhpane',
    mobileUI: 'small',
    desktopWidth: 320,
    routerPath: '/qc-climat',
    private: true,
};

export default config;
