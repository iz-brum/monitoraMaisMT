import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { createExtraControl } from './createExtraControl';
import { generateSerieHistoricaMock } from '../../data/mockData';
import { DEFAULT_SCALES } from '../../shared/constants/colorScales';

function normalizeNivelToCm(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    // Se vier em metros (mock atual 0-20), converte para cm.
    return numeric <= 30 ? numeric * 100 : numeric;
}

function getMetricValue(metric, station, serieHistorica) {
    if (metric === 'chuva') {
        const ultima = serieHistorica?.[serieHistorica.length - 1];
        return Number(station?.acumulado) || Number(ultima?.Chuva_Adotada) || 0;
    }

    if (metric === 'nivel') {
        return normalizeNivelToCm(station?.nivel) || Number(serieHistorica?.[serieHistorica.length - 1]?.Cota_Adotada) || 0;
    }

    if (metric === 'vazao') {
        const ultima = serieHistorica?.[serieHistorica.length - 1];
        return Number(station?.vazao) || Number(ultima?.Vazao_Adotada) || 0;
    }

    return 0;
}

function getMarkerColor(metric, station, serieHistorica, colorScales) {
    if (metric === 'none') return '#5d67f1';

    const semDadosColor = colorScales?.[metric]?.semDados?.color
        || DEFAULT_SCALES[metric]?.semDados?.color
        || '#6b7280';

    const ultima = serieHistorica?.[serieHistorica.length - 1];

    if (metric === 'chuva') {
        const stationValor = Number(station?.acumulado);
        const serieValor = Number(ultima?.Chuva_Adotada);
        const valor = Number.isFinite(stationValor)
            ? stationValor
            : (Number.isFinite(serieValor) ? serieValor : NaN);
        if (!Number.isFinite(valor) || ultima?.Chuva_Adotada_Status === undefined) return semDadosColor;
    }

    if (metric === 'nivel') {
        const stationValorCm = normalizeNivelToCm(station?.nivel);
        const serieValor = Number(ultima?.Cota_Adotada);
        const valor = Number.isFinite(stationValorCm) && stationValorCm > 0
            ? stationValorCm
            : (Number.isFinite(serieValor) ? serieValor : NaN);
        if (!Number.isFinite(valor) || valor <= 0) return semDadosColor;
    }

    if (metric === 'vazao') {
        const stationValor = Number(station?.vazao);
        const serieValor = Number(ultima?.Vazao_Adotada);
        const valor = Number.isFinite(stationValor)
            ? stationValor
            : (Number.isFinite(serieValor) ? serieValor : NaN);
        if (!Number.isFinite(valor) || ultima?.Vazao_Adotada_Status === undefined) return semDadosColor;
    }

    const scales = colorScales?.[metric]?.ranges || DEFAULT_SCALES?.[metric]?.ranges;
    if (!Array.isArray(scales) || scales.length === 0) return semDadosColor;

    const valor = getMetricValue(metric, station, serieHistorica);
    if (!Number.isFinite(valor)) return semDadosColor;
    for (const range of scales) {
        const min = Number(range?.min);
        const max = Number(range?.max);
        if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
        if (valor >= min && valor <= max) {
            return range?.color || semDadosColor;
        }
    }

    return scales[scales.length - 1]?.color || semDadosColor;
}

/**
 * @param {Object} station
 */
function toStationHudPayload(station = {}) {
    const id = station?.id ?? station?.codigo ?? station?.code;
    const titulo = station?.nome ?? station?.estacao ?? station?.name ?? 'Estacao ANA';
    const latitude = station?.latitude ?? station?.lat;
    const longitude = station?.longitude ?? station?.lng;
    const serieHistorica = generateSerieHistoricaMock(
        station?.codigo ?? station?.id ?? '18421000',
        24
    );

    return {
        id: String(id ?? `${titulo}-${latitude ?? 'na'}-${longitude ?? 'na'}`),
        titulo,
        dados: {
            properties: {
                codigo: station?.codigo ?? station?.id,
                nome: station?.nome ?? station?.name ?? station?.estacao,
                rio: station?.rio,
                municipio: station?.municipio,
                uf: station?.uf,
                latitude,
                longitude,
                tipo: station?.type,
                acumulado: station?.acumulado,
                nivel: station?.nivel,
                vazao: station?.vazao,
            },
            serieHistorica,
        },
    };
}

// Hook encapsulating all logic for the ANA control and its station markers
export function useAnaControl(map, darkMode, stations = [], onStationClick = null, colorScales = null) {
    const [stationsVisible, setStationsVisible] = useState(true);
    const [showConfig, setShowConfig] = useState(false);
    const [clusterEnabled, setClusterEnabled] = useState(true);
    const [stationTypeFilter, setStationTypeFilter] = useState([]);
    const [colorMetric, setColorMetric] = useState('none');
    const ctrlRef = useRef(null);
    const panelRef = useRef(null);
    const seriesCacheRef = useRef(new Map());
    const stationList = Array.isArray(stations) ? stations : [];

    useEffect(() => {
        // Limpa cache ao trocar lote de estacoes para evitar dados obsoletos.
        seriesCacheRef.current.clear();
    }, [stationList]);

    // create control & panel when map becomes available
    useEffect(() => {
        if (!map) return;

        const panel = L.DomUtil.create('div', 'ana-config-panel');
        panel.style.display = 'none';
        panel.style.position = 'absolute';
        panel.style.top = '0px';
        panel.style.right = '50px';
        panel.style.background = darkMode ? '#333' : '#fff';
        panel.style.color = darkMode ? '#eee' : '#000';
        panel.style.padding = '8px';
        panel.style.border = '1px solid #ccc';
        panel.style.borderRadius = '4px';
        panel.style.zIndex = 700;
        panel.style.minWidth = '160px';
        panelRef.current = panel;

        const ctrl = createExtraControl('ANA', '/imgs/icons/layer_hidro.png', () => {
            setShowConfig(v => !v);
        });
        ctrlRef.current = ctrl;
        ctrl._configPanel = panel;
        ctrl.addTo(map);
        ctrl.setActive(stationsVisible);
        const container = ctrl.getContainer();
        if (container) container.appendChild(panel);

        return () => {
            if (map && ctrl) map.removeControl(ctrl);
        };
    }, [map, darkMode]);

    // update panel contents when relevant state changes
    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        panel.innerHTML = '';
        const visLabel = document.createElement('label');
        visLabel.style.display = 'block';
        const visChk = document.createElement('input');
        visChk.type = 'checkbox';
        visChk.checked = stationsVisible;
        visChk.style.marginRight = '4px';
        visChk.onchange = () => setStationsVisible(visChk.checked);
        visLabel.appendChild(visChk);
        visLabel.appendChild(document.createTextNode('Mostrar estações'));
        panel.appendChild(visLabel);

        // cluster toggle (below "Mostrar estações")
        const clusterLabel = document.createElement('label');
        clusterLabel.style.display = 'block';
        clusterLabel.style.marginTop = '6px';
        const clusterChk = document.createElement('input');
        clusterChk.type = 'checkbox';
        clusterChk.checked = clusterEnabled;
        clusterChk.style.marginRight = '4px';
        clusterChk.disabled = !stationsVisible;
        clusterChk.onchange = () => setClusterEnabled(clusterChk.checked);
        clusterLabel.appendChild(clusterChk);
        clusterLabel.appendChild(document.createTextNode('Agrupar marcadores (cluster)'));
        panel.appendChild(clusterLabel);

        const types = Array.from(new Set(stationList.map(s => s.type).filter(Boolean)));
        if (types.length) {
            const title = document.createElement('div');
            title.style.marginTop = '6px';
            title.style.fontWeight = 'bold';
            title.textContent = 'Tipos:';
            panel.appendChild(title);
            types.forEach(t => {
                const lbl = document.createElement('label');
                lbl.style.display = 'block';
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.value = t;
                chk.checked = stationTypeFilter.includes(t);
                chk.style.marginRight = '4px';
                chk.onchange = () => {
                    setStationTypeFilter(prev => {
                        if (chk.checked) return [...prev, t];
                        return prev.filter(x => x !== t);
                    });
                };
                lbl.appendChild(chk);
                lbl.appendChild(document.createTextNode(t));
                panel.appendChild(lbl);
            });
        }

        // Seletor de metrica para coloracao
        const metricTitle = document.createElement('div');
        metricTitle.style.marginTop = '8px';
        metricTitle.style.fontWeight = 'bold';
        metricTitle.textContent = 'Categorizar por:';
        panel.appendChild(metricTitle);

        const metrics = [
            { key: 'none', label: 'Nenhum (padrão)' },
            { key: 'chuva', label: 'Chuva' },
            { key: 'nivel', label: 'Nível/Cota' },
            { key: 'vazao', label: 'Vazão' },
        ];

        metrics.forEach((m) => {
            const lbl = document.createElement('label');
            lbl.style.display = 'block';
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'ana-color-metric';
            radio.value = m.key;
            radio.checked = colorMetric === m.key;
            radio.style.marginRight = '4px';
            radio.onchange = () => setColorMetric(m.key);
            lbl.appendChild(radio);
            lbl.appendChild(document.createTextNode(m.label));
            panel.appendChild(lbl);
        });
    }, [stationList, stationTypeFilter, stationsVisible, clusterEnabled, colorMetric]);

    // show / hide panel
    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        panel.style.display = showConfig ? 'block' : 'none';
    }, [showConfig]);

    // close when clicking outside
    useEffect(() => {
        if (!showConfig) return;
        const handler = (e) => {
            const panel = panelRef.current;
            if (!panel) return;
            // also ignore clicks on the control toggle/container to avoid
            // the mousedown -> click ordering issue where the outside
            // handler closes the panel before the toggle's click runs
            const ctrlContainer = ctrlRef.current && typeof ctrlRef.current.getContainer === 'function'
                ? ctrlRef.current.getContainer()
                : null;
            if (ctrlContainer && ctrlContainer.contains(e.target)) return;
            if (!panel.contains(e.target)) setShowConfig(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [showConfig]);

    // update colors if theme changes
    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        panel.style.background = darkMode ? '#333' : '#fff';
        panel.style.color = darkMode ? '#eee' : '#000';
    }, [darkMode]);

    // marker layer management
    useEffect(() => {
        if (!map) return;
        // choose cluster group or simple layer group based on toggle
        const createLayer = () => {
            if (clusterEnabled) {
                return L.markerClusterGroup({
                    chunkedLoading: true,
                    maxClusterRadius: 50,
                    spiderfyOnMaxZoom: false,
                    showCoverageOnHover: false,
                });
            }
            return L.layerGroup();
        };

        const layer = createLayer();
        if (stationsVisible) map.addLayer(layer);

        const render = () => {
            layer.clearLayers();
            if (!stationsVisible) return;
            let list = stationList;
            if (stationTypeFilter.length) list = list.filter(st => stationTypeFilter.includes(st.type));
            list.forEach(st => {
                const lat = st?.lat ?? st?.latitude;
                const lng = st?.lng ?? st?.longitude;
                if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;

                const stationKey = String(st?.codigo ?? st?.id ?? `${lat}-${lng}`);
                if (!seriesCacheRef.current.has(stationKey)) {
                    seriesCacheRef.current.set(stationKey, generateSerieHistoricaMock(st?.codigo ?? st?.id, 24));
                }
                const serieHistorica = seriesCacheRef.current.get(stationKey);
                const color = getMarkerColor(colorMetric, st, serieHistorica, colorScales);
                const icon = L.divIcon({
                    className: 'custom-station-marker',
                    html: `<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-sizing:border-box;"></div>`,
                    iconSize: [12, 12],
                    iconAnchor: [6, 6],
                });

                const m = L.marker([lat, lng], { icon });
                m.bindTooltip(st?.name ?? st?.nome ?? st?.estacao ?? 'Estacao ANA', { direction: 'top', offset: [0, -6], permanent: false });
                m.on('click', (event) => {
                    try {
                        event?.originalEvent?.preventDefault?.();
                        event?.originalEvent?.stopPropagation?.();
                        L.DomEvent.stopPropagation(event);
                    } catch {
                        // fail silently: click on marker still works without HUD callback
                    }

                    if (!onStationClick) return;
                    onStationClick?.(toStationHudPayload(st));
                });
                layer.addLayer(m);
            });
        };

        render();
        // watch deps
        const deps = [stationList, stationTypeFilter, stationsVisible, darkMode, clusterEnabled, onStationClick];
        // rerun render when any of these change
        deps.forEach(dep => {
            // no direct listener; just leverage React effect above below
        });

        return () => {
            if (map && layer) map.removeLayer(layer);
        };
    }, [map, stationList, stationTypeFilter, stationsVisible, darkMode, clusterEnabled, colorMetric, onStationClick, colorScales]);

    return { stationsVisible, setStationsVisible, stationTypeFilter, setStationTypeFilter, showConfig, setShowConfig, colorMetric, setColorMetric };
}
