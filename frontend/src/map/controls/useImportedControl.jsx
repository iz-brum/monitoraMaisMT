import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import L from 'leaflet';
import { createExtraControl } from './createExtraControl';
import { ImportPanel } from './ImportPanel';

const PANEL_Z_INDEX = 1000;
const SUPPORTED_EXTENSIONS = ['geojson', 'json', 'kml', 'gpx', 'zip'];

function getFileExtension(fileName = '') {
    const parts = String(fileName).toLowerCase().split('.');
    return parts.length > 1 ? parts.pop() : '';
}

function createImportedLayer(geojson, onFeatureClick, sourceName) {
    const featureIndexMap = new Map(
        (geojson?.features || []).map((feature, index) => [feature, index]),
    );

    return L.geoJSON(geojson, {
        style: () => ({
            color: '#1890ff',
            weight: 2,
            opacity: 0.9,
            fillColor: '#1890ff',
            fillOpacity: 0.18,
        }),
        pointToLayer: (_feature, latlng) => L.circleMarker(latlng, {
            radius: 6,
            color: '#1890ff',
            weight: 2,
            fillColor: '#52c41a',
            fillOpacity: 0.85,
        }),
        onEachFeature: (feature, layer) => {
            layer.on('click', () => {
                onFeatureClick?.({
                    properties: { ...(feature?.properties || {}) },
                    geometry: feature?.geometry || null,
                    sourceName,
                    featureIndex: featureIndexMap.get(feature) ?? -1,
                });
            });
        },
    });
}

function parseCoordinateTuple(tuple) {
    const [lon, lat] = tuple.split(',').map((value) => Number(value.trim()));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return [lon, lat];
}

function parseKmlCoordinates(text = '') {
    return text
        .trim()
        .split(/\s+/)
        .map(parseCoordinateTuple)
        .filter(Boolean);
}

function parseKmlGeometry(placemark) {
    const point = placemark.querySelector('Point coordinates');
    if (point) {
        const coords = parseKmlCoordinates(point.textContent);
        if (coords[0]) {
            return { type: 'Point', coordinates: coords[0] };
        }
    }

    const line = placemark.querySelector('LineString coordinates');
    if (line) {
        const coords = parseKmlCoordinates(line.textContent);
        if (coords.length >= 2) {
            return { type: 'LineString', coordinates: coords };
        }
    }

    const polygon = placemark.querySelector('Polygon outerBoundaryIs LinearRing coordinates');
    if (polygon) {
        const ring = parseKmlCoordinates(polygon.textContent);
        if (ring.length >= 4) {
            return { type: 'Polygon', coordinates: [ring] };
        }
    }

    return null;
}

function parseKmlToGeoJSON(text) {
    const xml = new DOMParser().parseFromString(text, 'text/xml');
    const parserError = xml.querySelector('parsererror');
    if (parserError) {
        throw new Error('Nao foi possivel interpretar o arquivo KML.');
    }

    const features = Array.from(xml.querySelectorAll('Placemark'))
        .map((placemark, index) => {
            const geometry = parseKmlGeometry(placemark);
            if (!geometry) return null;

            return {
                type: 'Feature',
                properties: {
                    name: placemark.querySelector('name')?.textContent?.trim() || `Feicao ${index + 1}`,
                    description: placemark.querySelector('description')?.textContent?.trim() || '',
                },
                geometry,
            };
        })
        .filter(Boolean);

    if (!features.length) {
        throw new Error('O arquivo KML nao possui feicoes suportadas.');
    }

    return { type: 'FeatureCollection', features };
}

function parseGpxPoints(elements) {
    return Array.from(elements)
        .map((element) => {
            const lat = Number(element.getAttribute('lat'));
            const lon = Number(element.getAttribute('lon'));
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
            return [lon, lat];
        })
        .filter(Boolean);
}

function parseGpxToGeoJSON(text) {
    const xml = new DOMParser().parseFromString(text, 'text/xml');
    const parserError = xml.querySelector('parsererror');
    if (parserError) {
        throw new Error('Nao foi possivel interpretar o arquivo GPX.');
    }

    const features = [];

    Array.from(xml.querySelectorAll('wpt')).forEach((waypoint, index) => {
        const coordinates = parseGpxPoints([waypoint]);
        if (!coordinates[0]) return;
        features.push({
            type: 'Feature',
            properties: { name: waypoint.querySelector('name')?.textContent?.trim() || `Waypoint ${index + 1}` },
            geometry: { type: 'Point', coordinates: coordinates[0] },
        });
    });

    Array.from(xml.querySelectorAll('rte')).forEach((route, index) => {
        const coordinates = parseGpxPoints(route.querySelectorAll('rtept'));
        if (coordinates.length < 2) return;
        features.push({
            type: 'Feature',
            properties: { name: route.querySelector('name')?.textContent?.trim() || `Rota ${index + 1}` },
            geometry: { type: 'LineString', coordinates },
        });
    });

    Array.from(xml.querySelectorAll('trk')).forEach((track, index) => {
        const segments = Array.from(track.querySelectorAll('trkseg'))
            .map((segment) => parseGpxPoints(segment.querySelectorAll('trkpt')))
            .filter((coordinates) => coordinates.length >= 2);

        if (!segments.length) return;

        features.push({
            type: 'Feature',
            properties: { name: track.querySelector('name')?.textContent?.trim() || `Trilha ${index + 1}` },
            geometry: segments.length === 1
                ? { type: 'LineString', coordinates: segments[0] }
                : { type: 'MultiLineString', coordinates: segments },
        });
    });

    if (!features.length) {
        throw new Error('O arquivo GPX nao possui feicoes suportadas.');
    }

    return { type: 'FeatureCollection', features };
}

function normalizeGeoJSON(data) {
    if (!data || typeof data !== 'object') {
        throw new Error('Arquivo GeoJSON invalido.');
    }

    if (data.type === 'FeatureCollection') {
        return data;
    }

    if (data.type === 'Feature') {
        return { type: 'FeatureCollection', features: [data] };
    }

    if (data.type && data.coordinates) {
        return {
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: data }],
        };
    }

    throw new Error('Estrutura GeoJSON nao reconhecida.');
}

async function readImportedFile(file) {
    const extension = getFileExtension(file.name);

    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
        throw new Error(`Formato nao suportado: ${file.name}`);
    }

    if (extension === 'geojson' || extension === 'json') {
        return normalizeGeoJSON(JSON.parse(await file.text()));
    }

    if (extension === 'kml') {
        return parseKmlToGeoJSON(await file.text());
    }

    if (extension === 'gpx') {
        return parseGpxToGeoJSON(await file.text());
    }

    if (extension === 'zip') {
        throw new Error(`Shapefile compactado ainda nao e suportado: ${file.name}`);
    }

    throw new Error(`Formato nao suportado: ${file.name}`);
}

export function useImportedControl(map, darkMode, onFeatureClick) {
    const [visible, setVisible] = useState(false);
    const [importedLayers, setImportedLayers] = useState([]);
    const [errorMessage, setErrorMessage] = useState('');
    const ctrlRef = useRef(null);
    const inputRef = useRef(null);
    const panelRootRef = useRef(null);
    const panelContainerRef = useRef(null);
    const importedLayersRef = useRef([]);
    const onFeatureClickRef = useRef(onFeatureClick);

    useEffect(() => {
        importedLayersRef.current = importedLayers;
    }, [importedLayers]);

    useEffect(() => {
        onFeatureClickRef.current = onFeatureClick;
    }, [onFeatureClick]);

    useEffect(() => {
        if (!map) return undefined;

        const mapContainer = map.getContainer();
        if (getComputedStyle(mapContainer).position === 'static') {
            mapContainer.style.position = 'relative';
        }

        const panelContainer = document.createElement('div');
        panelContainer.style.position = 'absolute';
        panelContainer.style.top = '0';
        panelContainer.style.right = '0';
        panelContainer.style.pointerEvents = 'none';
        panelContainer.style.zIndex = `${PANEL_Z_INDEX}`;
        mapContainer.appendChild(panelContainer);
        panelContainerRef.current = panelContainer;
        panelRootRef.current = createRoot(panelContainer);

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.multiple = true;
        fileInput.accept = '.geojson,.json,.kml,.gpx,.zip';
        fileInput.style.display = 'none';
        mapContainer.appendChild(fileInput);
        inputRef.current = fileInput;

        const handleOpenPicker = () => {
            setVisible(true);
            setErrorMessage('');
        };

        const ctrl = createExtraControl('Importados', '/imgs/icons/layer_import.png', handleOpenPicker);
        ctrl.addTo(map);
        ctrlRef.current = ctrl;

        return () => {
            importedLayersRef.current.forEach((entry) => {
                if (map.hasLayer(entry.layer)) {
                    map.removeLayer(entry.layer);
                }
            });
            if (inputRef.current) {
                inputRef.current.remove();
                inputRef.current = null;
            }
            if (panelRootRef.current) {
                panelRootRef.current.unmount();
                panelRootRef.current = null;
            }
            if (panelContainerRef.current) {
                panelContainerRef.current.remove();
                panelContainerRef.current = null;
            }
            if (map && ctrl) {
                map.removeControl(ctrl);
            }
        };
    }, [map]);

    useEffect(() => {
        if (!map || !inputRef.current) return undefined;

        const handleFileSelection = async (event) => {
            const files = Array.from(event.target.files || []);
            if (!files.length) return;

            const nextEntries = [];
            const errors = [];

            for (const file of files) {
                try {
                    const geojson = await readImportedFile(file);
                    const layer = createImportedLayer(
                        geojson,
                        (featureData) => onFeatureClickRef.current?.(featureData),
                        file.name,
                    );
                    layer.addTo(map);

                    nextEntries.push({
                        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        name: file.name,
                        layer,
                        visible: true,
                    });
                } catch (error) {
                    errors.push(error instanceof Error ? error.message : `Falha ao importar ${file.name}`);
                }
            }

            if (nextEntries.length) {
                setImportedLayers((current) => [...current, ...nextEntries]);
                setVisible(true);

                const bounds = L.featureGroup(nextEntries.map((entry) => entry.layer)).getBounds();
                if (bounds.isValid()) {
                    map.fitBounds(bounds, { padding: [24, 24] });
                }
            }

            setErrorMessage(errors.join(' '));
            event.target.value = '';
        };

        inputRef.current.addEventListener('change', handleFileSelection);
        return () => {
            inputRef.current?.removeEventListener('change', handleFileSelection);
        };
    }, [map]);

    useEffect(() => {
        if (ctrlRef.current) {
            const hasActiveLayers = importedLayers.some((entry) => entry.visible);
            ctrlRef.current.setActive(visible || hasActiveLayers);
            if (ctrlRef.current._toggleElem) {
                ctrlRef.current._toggleElem.style.filter = hasActiveLayers
                    ? 'drop-shadow(0 0 4px rgba(24,144,255,0.75))'
                    : 'none';
            }
        }
    }, [visible, importedLayers]);

    useEffect(() => {
        if (!panelRootRef.current) return;

        panelRootRef.current.render(
            <ImportPanel
                darkMode={darkMode}
                visible={visible}
                importedLayers={importedLayers}
                errorMessage={errorMessage}
                onClose={() => setVisible(false)}
                onOpenPicker={() => {
                    setVisible(true);
                    setErrorMessage('');
                    if (inputRef.current) {
                        inputRef.current.value = '';
                        inputRef.current.click();
                    }
                }}
                onToggleVisibility={(id) => {
                    setImportedLayers((current) => current.map((entry) => {
                        if (entry.id !== id) return entry;

                        const nextVisible = !entry.visible;
                        if (nextVisible) {
                            entry.layer.addTo(map);
                        } else if (map.hasLayer(entry.layer)) {
                            map.removeLayer(entry.layer);
                        }

                        return { ...entry, visible: nextVisible };
                    }));
                }}
                onRemoveLayer={(id) => {
                    setImportedLayers((current) => {
                        const target = current.find((entry) => entry.id === id);
                        if (target && map.hasLayer(target.layer)) {
                            map.removeLayer(target.layer);
                        }
                        return current.filter((entry) => entry.id !== id);
                    });
                }}
            />
        );
    }, [darkMode, errorMessage, importedLayers, map, visible]);

    return { visible, setVisible };
}
