/**
 * ============================================================
 *  geoService.js — Serviço de carregamento e busca de GeoJSON
 * ============================================================
 *
 * Carrega arquivos GeoJSON de limites administrativos e constrói
 * um índice normalizado para busca O(1) por nome de município.
 *
 * Para adicionar novas fontes GeoJSON:
 *   1. Coloque o arquivo .json em  public/assets/geo/
 *   2. Adicione a URL em GEO_SOURCES abaixo
 *   3. Se o campo de nome for diferente de "name", ajuste NAME_FIELDS
 */

// ── Configuração de fontes GeoJSON ──────────────────────────
// Adicione quantos arquivos precisar aqui.
const GEO_SOURCES = [
    '/assets/geo/limites_administrativos.json',
]

// Campos possíveis onde o nome do município pode estar nas properties.
// O serviço tenta cada um em ordem até encontrar um valor.
const NAME_FIELDS = ['name', 'nome', 'NM_MUN', 'nm_mun', 'NOME', 'NAME', 'municipio']

// ── Normalização de texto ───────────────────────────────────
/**
 * Remove acentos, converte para uppercase e trim.
 * Garante match robusto entre "Feliz Natal" ↔ "FELIZ NATAL" ↔ "feliz natal"
 */
export function normalizeName(str) {
    if (!str) return ''
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')  // remove diacríticos
        .toUpperCase()
        .trim()
}

// ── Cache interno ───────────────────────────────────────────
let _featureIndex = null   // Map<normalizedName, Feature>
let _allFeatures = null    // Feature[]
let _loadPromise = null    // Promise (singleton para evitar fetch duplo)

/**
 * Extrai o nome de uma feature tentando múltiplos campos.
 */
function extractName(feature) {
    const props = feature?.properties || {}
    for (const field of NAME_FIELDS) {
        if (props[field] && typeof props[field] === 'string') {
            return props[field]
        }
    }
    return null
}

/**
 * Carrega todos os GeoJSON configurados e constrói o índice.
 * Retorna uma Promise que resolve quando tudo estiver pronto.
 * Chamadas subsequentes retornam o cache (singleton).
 */
export function loadGeoData() {
    if (_loadPromise) return _loadPromise

    _loadPromise = Promise.all(
        GEO_SOURCES.map(url =>
            fetch(url)
                .then(res => {
                    if (!res.ok) throw new Error(`Falha ao carregar ${url}: ${res.status}`)
                    return res.json()
                })
                .catch(err => {
                    console.warn('[geoService]', err.message)
                    return { type: 'FeatureCollection', features: [] }
                })
        )
    ).then(collections => {
        const index = new Map()
        const all = []

        for (const collection of collections) {
            const features = collection?.features || []
            for (const feature of features) {
                const name = extractName(feature)
                if (name) {
                    const key = normalizeName(name)
                    // Primeira ocorrência ganha (evita duplicatas/sobreposições)
                    if (!index.has(key)) {
                        index.set(key, feature)
                    }
                }
                all.push(feature)
            }
        }

        _featureIndex = index
        _allFeatures = all
        console.log(`[geoService] ${index.size} municípios indexados de ${collections.length} fonte(s)`)
        return index
    })

    return _loadPromise
}

/**
 * Busca a feature GeoJSON de um município pelo nome.
 * Normaliza automaticamente o input para matching robusto.
 *
 * @param {string} cityName - Nome do município (qualquer casing/acento)
 * @returns {object|null} Feature GeoJSON ou null se não encontrado
 */
export function findFeature(cityName) {
    if (!_featureIndex) return null
    return _featureIndex.get(normalizeName(cityName)) || null
}

/**
 * Retorna todas as features carregadas.
 */
export function getAllFeatures() {
    return _allFeatures || []
}

/**
 * Calcula o centróide aproximado de uma feature (bounding box center).
 * Útil para posicionar o mapa na cidade.
 */
export function getFeatureBounds(feature) {
    if (!feature?.geometry) return null

    const coords = feature.geometry.type === 'MultiPolygon'
        ? feature.geometry.coordinates.flat(2)
        : feature.geometry.coordinates.flat(1)

    if (!coords.length) return null

    let minLng = Infinity, maxLng = -Infinity
    let minLat = Infinity, maxLat = -Infinity

    for (const [lng, lat] of coords) {
        if (lng < minLng) minLng = lng
        if (lng > maxLng) maxLng = lng
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
    }

    return {
        bounds: [[minLat, minLng], [maxLat, maxLng]],
        center: [(minLat + maxLat) / 2, (minLng + maxLng) / 2],
    }
}
