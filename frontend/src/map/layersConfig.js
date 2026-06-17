// configuração centralizada das camadas base do mapa
// cada entrada contém url, attribution e nome exibido no layer switcher.

export const TILE_LAYERS = {
    osm: {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        name: 'OpenStreetMap',
    },
    satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: '&copy; <a href="https://www.esri.com/">Esri</a>',
        name: 'Satélite (Esri)',
    },
    topo: {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
        name: 'Topográfico (OpenTopoMap)',
    },
    carto_darkmatter: {
        url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; <a href="http://carto.com/attributions">CARTO</a> &amp; <a href="http://openstreetmap.org">OpenStreetMap</a>',
        name: 'Dark Matter (CartoDB)',
    },
    carto_positron: {
        url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        attribution: '&copy; <a href="http://carto.com/attributions">CARTO</a> &amp; <a href="http://openstreetmap.org">OpenStreetMap</a>',
        name: 'Positron (CartoDB)',
    },
};
