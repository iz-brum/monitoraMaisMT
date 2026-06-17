import React, { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
// clustering plugin
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import 'leaflet.markercluster'
import { loadGeoData, findFeature, getFeatureBounds, normalizeName } from '../services/geoService'
import Popconfirm from 'antd/es/popconfirm'
import { accentColors } from '../theme/themeConfig'
import ColorLegend from '../map/controls/ColorLegend'

// new control hooks
import { useAnaControl, useFirmsControl, useImportedControl } from '../map/controls'

// Corrigir ícones do Leaflet
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

// SVG icons para fullscreen
const EXPAND_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`
const COMPRESS_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`

// Controle customizado de fullscreen
L.Control.FullScreen = L.Control.extend({
    options: {
        position: 'topleft',
        title: 'Tela cheia',
        titleCancel: 'Sair da tela cheia',
    },

    onAdd: function (map) {
        const container = L.DomUtil.create('div', 'leaflet-control-fullscreen leaflet-bar')
        this._button = L.DomUtil.create('a', 'leaflet-control-fullscreen-btn', container)
        this._button.href = '#'
        this._button.title = this.options.title
        this._button.setAttribute('role', 'button')
        this._button.setAttribute('aria-label', this.options.title)
        this._button.innerHTML = EXPAND_ICON
        this._isFullscreen = false
        this._map = map

        // Estilos do botão
        Object.assign(this._button.style, {
            width: '30px',
            height: '30px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#333',
            backgroundColor: '#fff',
            cursor: 'pointer',
            transition: 'background-color 0.2s',
            lineHeight: '30px',
        })

        // Hover
        L.DomEvent.on(this._button, 'mouseenter', () => {
            this._button.style.backgroundColor = '#f4f4f4'
        })
        L.DomEvent.on(this._button, 'mouseleave', () => {
            this._button.style.backgroundColor = '#fff'
        })

        // Click
        L.DomEvent.on(this._button, 'click', this._toggleFullScreen, this)
        L.DomEvent.disableClickPropagation(container)

        // Listener para mudança de fullscreen (ESC key, etc)
        this._boundFullscreenChange = () => this._onFullScreenChange()
        document.addEventListener('fullscreenchange', this._boundFullscreenChange)

        return container
    },

    onRemove: function () {
        if (this._boundFullscreenChange) {
            document.removeEventListener('fullscreenchange', this._boundFullscreenChange)
        }
    },

    _toggleFullScreen: function (e) {
        L.DomEvent.preventDefault(e)
        if (!document.fullscreenElement) {
            this._map.getContainer().requestFullscreen()
        } else {
            document.exitFullscreen()
        }
    },

    _onFullScreenChange: function () {
        this._isFullscreen = !!document.fullscreenElement
        if (this._isFullscreen) {
            this._button.innerHTML = COMPRESS_ICON
            this._button.title = this.options.titleCancel
        } else {
            this._button.innerHTML = EXPAND_ICON
            this._button.title = this.options.title
        }
        // Recalcular tamanho do mapa após fullscreen
        setTimeout(() => this._map.invalidateSize(), 100)
    },
})

L.control.fullScreen = function (opts) {
    return new L.Control.FullScreen(opts)
}

// Bounds de Mato Grosso
const MT_BOUNDS = [
    [-7.35, -61.63],  // noroeste
    [-18.04, -50.22],  // sudeste
]

// camadas base agora vêm de configuração externa
import { TILE_LAYERS } from '../map/layersConfig'

// MapComponent supports:
//  - highlights: array of { city, type } to draw polygons
//  - stations: array of station objects with lat,lng,name and arbitrary extra fields
//  - internal filters for station types toggled from the ANA control
//  - toggling of the station cluster via the 'ANA' icon control
export default function MapComponent({ highlights = [], stations = [], darkMode, onHighlightRemove, onMapReady = null, onStationClick = null, colorScales = null }) {
    const mapRef = useRef(null)
    const mapInstanceRef = useRef(null)
    const [map, setMap] = useState(null)
    const [isFullscreen, setIsFullscreen] = useState(false)
    const highlightLayerRef = useRef(null)
    const wrapperRef = useRef(null)
    const [confirmState, setConfirmState] = useState({ visible: false, x: 0, y: 0, city: null, type: null })
    const onMapReadyRef = useRef(onMapReady)

    useEffect(() => {
        onMapReadyRef.current = onMapReady
    }, [onMapReady])

    const handleImportedFeatureClick = (featureData) => {
        if (!onStationClick) return
        onStationClick(importedFeatureToHudPayload(featureData))
    }

    // station logic moved to hook below (returns currently unused state)
    const { stationsVisible, colorMetric } = useAnaControl(map, darkMode, stations, onStationClick, colorScales)
    useFirmsControl(map, darkMode)
    useImportedControl(map, darkMode, handleImportedFeatureClick)

    // helper para extrair nome da feature
    const extractNameFromFeature = (feature) => {
        const props = feature?.properties || {}
        const fields = ['name', 'nome', 'NM_MUN', 'nm_mun', 'NOME', 'NAME', 'municipio']
        for (const f of fields) if (props[f] && typeof props[f] === 'string') return props[f]
        return null
    }

    // ── Inicializar mapa ─────────────────────────────────────
    useEffect(() => {
        // avoid re‑initializing if the container still has a leaflet instance id
        if (mapRef.current && !mapInstanceRef.current && !mapRef.current._leaflet_id) {
            const map = L.map(mapRef.current, {
                zoomControl: false,
                attributionControl: true,
                minZoom: 4,
                maxZoom: 18,
            })

            map.fitBounds(MT_BOUNDS, { padding: [20, 20] })

            L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map)
            L.control.fullScreen({ position: 'topleft' }).addTo(map)
            L.control.zoom({ position: 'topleft' }).addTo(map)
            // keep a reference to avoid re‑initialization and for other effects
            mapInstanceRef.current = map
            onMapReadyRef.current?.(map, false)

            const mapContainer = map.getContainer()
            const handleFullscreenChange = () => {
                const nextIsFullscreen = document.fullscreenElement === mapContainer
                setIsFullscreen(nextIsFullscreen)
                onMapReadyRef.current?.(map, nextIsFullscreen)
            }

            mapContainer.addEventListener('fullscreenchange', handleFullscreenChange)
            document.addEventListener('fullscreenchange', handleFullscreenChange)

            const baseLayers = {}
            let defaultLayer = null
            Object.entries(TILE_LAYERS).forEach(([key, config]) => {
                const layer = L.tileLayer(config.url, {
                    attribution: config.attribution,
                    maxZoom: 18,
                })
                baseLayers[config.name] = layer
                if (key === 'satellite') {
                    defaultLayer = layer
                    layer.addTo(map)
                }
            })

            const mainLayerControl = L.control.layers(baseLayers, null, {
                position: 'topright',
                collapsed: true,
            }).addTo(map)
            // swap default sprite for a real icon
            const mainToggle = mainLayerControl.getContainer().querySelector('.leaflet-control-layers-toggle');
            if (mainToggle) {
                mainToggle.style.backgroundImage = "url('/imgs/icons/layer_maps.png')";
                mainToggle.style.backgroundSize = '30px 30px';
                mainToggle.style.backgroundPosition = 'center';
                mainToggle.style.backgroundRepeat = 'no-repeat';
            }
            // expose map instance to hooks
            setMap(map)

            // Extra controls are now managed by hooks; helper exists in ../map/controls
            // (createExtraControl imported at top and used inside those hooks)
            // Layer de highlight (sempre presente, inicialmente vazio)
            highlightLayerRef.current = L.geoJSON(null, {
                style: feature => {
                    // Cor por tipo
                    const type = feature?.properties?.__highlightType || 'hidro';
                    return {
                        color: type === 'focos'
                            ? (darkMode ? accentColors.orange.dark : accentColors.orange.light)
                            : (darkMode ? accentColors.blue.dark : accentColors.blue.light),
                        weight: 3,
                        fillColor: type === 'focos'
                            ? (darkMode ? accentColors.orange.dark : accentColors.orange.light)
                            : (darkMode ? accentColors.blue.dark : accentColors.blue.light),
                        fillOpacity: 0.2,
                        dashArray: '',
                    }
                },
                onEachFeature: (feature, layer) => {
                    // Vincula clique direito (contextmenu) para abrir confirmação de remoção
                    layer.on('contextmenu', (e) => {
                        // Evita abrir menu do navegador
                        try { e.originalEvent && e.originalEvent.preventDefault() } catch (err) { }
                        try { e.originalEvent && e.originalEvent.stopPropagation && e.originalEvent.stopPropagation() } catch (err) { }
                        const type = feature?.properties?.__highlightType || 'hidro'
                        const name = extractNameFromFeature(feature)
                        if (!name) return
                        const ev = e.originalEvent || {}
                        // calcula posição relativa ao wrapper
                        const rect = wrapperRef.current?.getBoundingClientRect()
                        const x = rect ? (ev.clientX - rect.left) : (ev.clientX || 0)
                        const y = rect ? (ev.clientY - rect.top) : (ev.clientY || 0)
                        setConfirmState({ visible: true, x, y, city: name, type })
                    })
                    // Vincula clique esquerdo para extrair dados e enviar para HUD
                    layer.on('click', (e) => {
                        if (!onStationClick) return;
                        const payload = featureToHudPayload(feature);
                        onStationClick(payload);
                    });
                }
            }).addTo(map)

            // Carregar GeoJSON em background (pré-aquece o índice)
            loadGeoData()

            map.__hudFullscreenCleanup = () => {
                mapContainer.removeEventListener('fullscreenchange', handleFullscreenChange)
                document.removeEventListener('fullscreenchange', handleFullscreenChange)
            }
        }

        return () => {
            if (mapInstanceRef.current?.__hudFullscreenCleanup) {
                mapInstanceRef.current.__hudFullscreenCleanup()
            }
            onMapReadyRef.current?.(null, false)
            setIsFullscreen(false)
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove()
                mapInstanceRef.current = null
                highlightLayerRef.current = null
            }
            if (mapRef.current && mapRef.current._leaflet_id) {
                delete mapRef.current._leaflet_id
            }
        }
    }, [])

    useEffect(() => {
        if (!mapInstanceRef.current) return
        onMapReadyRef.current?.(mapInstanceRef.current, isFullscreen)
    }, [isFullscreen])


    // ── Reagir aos destaques múltiplos ──────────────────────
    // Agora: só faz ZOOM IN quando um destaque é adicionado. Nunca faz zoom out.
    useEffect(() => {
        const map = mapInstanceRef.current
        const highlightLayer = highlightLayerRef.current
        if (!map || !highlightLayer) return

        // Atualiza camadas exibidas (sem alterar zoom automaticamente)
        highlightLayer.clearLayers()
        for (const { city, type } of highlights || []) {
            const feature = findFeature(city)
            if (feature) {
                const feat = JSON.parse(JSON.stringify(feature))
                feat.properties = { ...feat.properties, __highlightType: type }
                highlightLayer.addData(feat)
            }
        }

        // Detecta quais highlights foram adicionados comparando com o anterior
        const prev = mapInstanceRef.current.__prevHighlights || []
        const prevKeys = new Set(prev.map(h => `${normalizeName(h.city)}::${h.type}`))
        const added = (highlights || []).filter(h => !prevKeys.has(`${normalizeName(h.city)}::${h.type}`))

        // Para cada destaque novo, faz apenas zoom in para esse município
        for (const { city } of added) {
            const feature = findFeature(city)
            if (!feature) continue
            const fb = getFeatureBounds(feature)
            if (!fb) continue
            try {
                const currentZoom = map.getZoom()
                const targetZoom = Math.min(10, map.getBoundsZoom(fb.bounds, false) || 10)
                if (targetZoom > currentZoom) {
                    // Centraliza e sobe o zoom (somente zoom in)
                    map.setView(fb.center, targetZoom, { animate: true })
                } else {
                    // Se targetZoom <= currentZoom, ainda podemos centralizar levemente sem dar zoom out
                    map.panTo(fb.center, { animate: true })
                }
            } catch (err) {
                console.warn('[MapComponent] falha ao aplicar zoom in:', err.message)
            }
        }

        // Armazena o estado atual para próxima comparação
        mapInstanceRef.current.__prevHighlights = (highlights || []).map(h => ({ ...h }))

    }, [highlights, darkMode])


    const handleConfirm = () => {
        if (confirmState.city && confirmState.type) {
            onHighlightRemove?.({ city: confirmState.city, type: confirmState.type })
        }
        setConfirmState({ ...confirmState, visible: false })
    }
    const handleCancelConfirm = () => setConfirmState({ ...confirmState, visible: false })

    return (
        <div ref={wrapperRef} style={{ position: 'relative', height: '100%', width: '100%' }}>
            <div ref={mapRef} style={{ height: '100%', width: '100%' }} />
            {map && (
                <ColorLegend
                    metric={stationsVisible ? colorMetric : 'none'}
                    colorScales={colorScales}
                    darkMode={darkMode}
                />
            )}
            {confirmState.visible && (
                <div style={{ position: 'absolute', left: confirmState.x, top: confirmState.y, zIndex: 2200 }}>
                    <Popconfirm
                        title={`Remover destaque de ${confirmState.city}?`}
                        description="Isso removerá apenas esse destaque específico."
                        okText="Remover"
                        cancelText="Cancelar"
                        open={true}
                        onConfirm={handleConfirm}
                        onCancel={handleCancelConfirm}
                    >
                        <span />
                    </Popconfirm>
                </div>
            )}
        </div>
    )
}

function parseHtmlTable(htmlString) {
    const properties = {};
    if (!htmlString) return properties;

    const doc = new DOMParser().parseFromString(htmlString, 'text/html');
    const rows = doc.querySelectorAll('table table tr');

    rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length >= 2) {
            const key = cells[0].textContent.trim();
            const value = cells[1].textContent.trim();
            if (key) properties[key] = value;
        }
    });

    return properties;
}

function featureToHudPayload(feature) {
    const props = feature?.properties || {};
    const name = props.name || props.nome || props.NM_MUN || '';

    // Extrai dados da tabela HTML se existir
    const htmlProperties = parseHtmlTable(props.description?.value || '');

    // Mescla com propriedades diretas (exclui description e styleUrl)
    const directProperties = {};
    for (const [key, value] of Object.entries(props)) {
        if (key === 'description' || key === 'styleUrl' || typeof value === 'object') continue;
        directProperties[key] = value;
    }

    // Prioriza dados da tabela HTML, fallback para propriedades diretas
    const mergedProperties = { ...directProperties, ...htmlProperties };

    return {
        id: `municipio-${name}`,
        titulo: name || 'Município',
        dados: {
            properties: mergedProperties,
        },
    };
}

function normalizeHudProperties(properties = {}) {
    const normalized = {};

    for (const [key, value] of Object.entries(properties)) {
        if (value == null || ['string', 'number', 'boolean'].includes(typeof value)) {
            normalized[key] = value;
        }
    }

    return normalized;
}

function importedFeatureToHudPayload(featureData) {
    const properties = normalizeHudProperties(featureData?.properties || {});
    const name = properties.name || properties.nome || properties.title || featureData?.sourceName || 'Feição importada';
    const sourceName = String(featureData?.sourceName || 'sem-origem');
    const featureIndex = Number.isInteger(featureData?.featureIndex) ? featureData.featureIndex : -1;

    return {
        id: `importado-${sourceName}-${featureIndex}`,
        titulo: name,
        dados: {
            properties,
        },
    };
}
