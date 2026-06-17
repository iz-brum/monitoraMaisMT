const indicadoresMockBase = Object.freeze({
    municipiosTotalMt: 142,
    estacoesComChuvaPercentual: 83.7,
    estacoesAtivas: 996,
    estacoesTotais: 1385,
    estacoesComDadosAtivos: 546,
})

export const indicadoresMockMeta = {
    ...indicadoresMockBase,
    activeShare: indicadoresMockBase.estacoesAtivas / indicadoresMockBase.estacoesTotais * 100,
    dataShare: indicadoresMockBase.estacoesComDadosAtivos / indicadoresMockBase.estacoesTotais * 100,
    dataShareOnActive: indicadoresMockBase.estacoesComDadosAtivos / indicadoresMockBase.estacoesAtivas * 100,
}

export const integridadeRedeDonutThresholds = Object.freeze({
    warningMin: 30,
    successMin: 65,
})

export const DEFAULT_MOCK_STATIONS_COUNT = indicadoresMockMeta.estacoesComDadosAtivos
export const DEFAULT_TEMPERATURA_REFERENCIA_K = 323

const defaultThemeByCategory = Object.freeze({
    hydro: 'blue',
    fire: 'orange',
})

const indicatorDefinitions = Object.freeze([
    { id: 'total_estacoes', title: 'Total de Estações Operando', category: 'hydro', getValue: (meta) => meta.estacoesComDadosAtivos },
    { id: 'municipios_sem_chuva', title: 'Municípios Sem Registros de Chuva', category: 'hydro', value: 51 },
    { id: 'focos_calor_detectados', title: 'Focos de Calor Detectados', category: 'fire', value: 177 },
    { id: 'temperatura_media', title: 'Temperatura Média (Kelvin)', category: 'fire', value: 317.2 },
    { id: 'estacoes_com_dados_chuva', title: 'Estações Com Dados de Chuva', category: 'hydro', getValue: (meta) => `${meta.estacoesComChuvaPercentual}%` },
    { id: 'media_pluviometrica', title: 'Média Pluviométrica (mm)', category: 'hydro', value: 0.72 },
    { id: 'regional_mais_focos', title: 'Regional Com Mais Focos', category: 'fire', value: 'CR BM II (126 focos)' },
    { id: 'intensidade_focos', title: 'Intensidade dos Focos de Calor', category: 'fire', value: 'Baixa' },
])

export const mobileKpiSectionIds = Object.freeze({
    chuva: ['total_estacoes', 'municipios_sem_chuva', 'estacoes_com_dados_chuva', 'media_pluviometrica'],
    focos: ['focos_calor_detectados', 'temperatura_media', 'regional_mais_focos', 'intensidade_focos'],
})

export const indicatorChartModeOptions = Object.freeze({
    total_estacoes: Object.freeze([
        { key: 'camadas', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    municipios_sem_chuva: Object.freeze([
        { key: 'progresso', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    estacoes_com_dados_chuva: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    media_pluviometrica: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    focos_calor_detectados: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    temperatura_media: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    regional_mais_focos: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
    intensidade_focos: Object.freeze([
        { key: 'barra-horizontal', label: 'Barra Empilhada' },
        { key: 'pizza', label: 'Donut' },
    ]),
})

export const defaultIndicatorChartModes = Object.freeze(
    Object.fromEntries(
        Object.entries(indicatorChartModeOptions).map(([indicatorId, options]) => [indicatorId, options[0]?.key])
    )
)

function createIndicatorStat({ id, title, value, category, selected = true, themeKey }) {
    return {
        id,
        title,
        value,
        category,
        themeKey: themeKey ?? defaultThemeByCategory[category] ?? 'blue',
        selected,
    }
}

function formatIntegerPtBr(value) {
    return new Intl.NumberFormat('pt-BR').format(Number(value) || 0)
}

function toNumericValue(value) {
    const normalized = String(value ?? '')
        .replace('%', '')
        .replace(',', '.')
        .trim()

    return Number(normalized) || 0
}

const defaultGenericIndicators = Object.freeze(
    Array.from({ length: 10 }, (_, idx) => createIndicatorStat({
        id: `unused-${idx}`,
        title: `Indicador Genérico ${idx + 1}`,
        value: 'N/A',
        category: idx < 5 ? 'hydro' : 'fire',
        selected: false,
    }))
)

export function createGenericIndicators() {
    return defaultGenericIndicators.map((indicator) => ({ ...indicator }))
}

export function getMaiorValorSemanalFocos(serieSemanal = dashboardMockViewModel.series.focosCalorSemanal) {
    const values = (serieSemanal || []).map((item) => Number(item?.value) || 0)
    return values.length ? Math.max(...values) : 0
}

export function getMaiorTemperaturaSemanalKelvin(serieSemanal = dashboardMockViewModel.series.temperaturaSemanalKelvin) {
    const values = (serieSemanal || []).map((item) => Number(item?.value) || 0)
    return values.length ? Math.max(...values) : DEFAULT_TEMPERATURA_REFERENCIA_K
}

export function getIndicatorDisplayModel(
    indicator,
    indicadoresMeta = dashboardMockViewModel.indicadoresMeta,
    regraPluviometrica = 'diario'
) {
    if (!indicator) {
        return {
            title: '',
            headerMeta: '',
            valueComplement: '',
        }
    }

    const numericValue = toNumericValue(indicator.value)

    switch (indicator.id) {
        case 'total_estacoes':
            return {
                title: 'STATUS DAS ESTAÇÕES',
                headerMeta: `${formatIntegerPtBr(indicadoresMeta.estacoesAtivas)} Ativas | ${formatIntegerPtBr(indicadoresMeta.estacoesTotais)} Total`,
                valueComplement: 'Transmitindo dados',
            }

        case 'municipios_sem_chuva': {
            const progress = (numericValue / (Number(indicadoresMeta.municipiosTotalMt) || 1)) * 100
            return {
                title: 'MUNICÍPIOS SEM REGISTROS DE CHUVA',
                headerMeta: `de ${formatIntegerPtBr(indicadoresMeta.municipiosTotalMt)}`,
                valueComplement: `(${progress.toFixed(1)}% do teto estadual)`,
            }
        }

        case 'estacoes_com_dados_chuva':
            return {
                title: String(indicator.title || '').toUpperCase(),
                headerMeta: 'de 100%',
                valueComplement: 'com dados de chuva',
            }

        case 'media_pluviometrica':
            return {
                title: String(indicator.title || '').toUpperCase(),
                headerMeta: regraPluviometrica === '72h' ? 'de 100mm' : 'de 50mm',
                valueComplement: 'média registrada hoje',
            }

        case 'focos_calor_detectados': {
            const maiorValorSemanal = getMaiorValorSemanalFocos()
            return {
                title: String(indicator.title || '').toUpperCase(),
                headerMeta: `de ${formatIntegerPtBr(maiorValorSemanal)}`,
                valueComplement: '',
            }
        }

        default:
            return {
                title: String(indicator.title || '').toUpperCase(),
                headerMeta: '',
                valueComplement: '',
            }
    }
}

function buildIndicadoresStats(meta) {
    return indicatorDefinitions.map((definition) => createIndicatorStat({
        ...definition,
        value: definition.getValue ? definition.getValue(meta) : definition.value,
    }))
}

function pickStatsByIds(sourceStats, ids = []) {
    const statsMap = new Map(sourceStats.map((stat) => [stat.id, stat]))
    return ids.map((id) => statsMap.get(id)).filter(Boolean)
}

export const dashboardMockRaw = Object.freeze({
    indicadores: indicadoresMockBase,
    series: Object.freeze({
        mediaPorMunicipioHoje: [
            { name: 'Feliz Natal', value: '33.00 mm' },
            { name: 'Lucas do Rio Verde', value: '4.40 mm' },
            { name: 'Paranatinga', value: '3.76 mm' },
            { name: 'Sorriso', value: '3.20 mm' },
            { name: 'Santa Rita do Trivelato', value: '1.80 mm' },
            { name: 'Nova Mutum', value: '1.80 mm' },
            { name: 'Sapezal', value: '1.70 mm' },
            { name: 'Campo Novo do Parecis', value: '1.55 mm' },
            { name: 'Campos de Júlio', value: '0.94 mm' },
            { name: 'Tesouro', value: '0.80 mm' },
        ],
        focosDeCalorPorMunicipioHoje: [
            { name: 'Itiquira', value: '102 focos' },
            { name: 'Guiratinga', value: '13 focos' },
            { name: 'Nova Ubiratã', value: '11 focos' },
            { name: 'Colniza', value: '10 focos' },
            { name: 'Nova Brasilândia', value: '9 focos' },
            { name: 'Nova Bandeirantes', value: '7 focos' },
            { name: 'Aripuanã', value: '5 focos' },
            { name: 'Apiacás', value: '4 focos' },
            { name: 'Pontes e Lacerda', value: '4 focos' },
            { name: 'Feliz Natal', value: '2 focos' },
        ],
        chuvaSemanal: [
            { name: '15/10', value: 0.00 },
            { name: '16/10', value: 0.00 },
            { name: '17/10', value: 1.20 },
            { name: '18/10', value: 12.50 },
            { name: '19/10', value: 8.30 },
            { name: '20/10', value: 0.50 },
            { name: '21/10', value: 0.72 },
        ],
        focosCalorSemanal: [
            { name: '15/10', value: 850 },
            { name: '16/10', value: 1100 },
            { name: '17/10', value: 450 },
            { name: '18/10', value: 42 },
            { name: '19/10', value: 85 },
            { name: '20/10', value: 210 },
            { name: '21/10', value: 580 },
        ],
        temperaturaSemanalKelvin: [
            { name: '15/10', value: 314.8 },
            { name: '16/10', value: 316.2 },
            { name: '17/10', value: 315.1 },
            { name: '18/10', value: 318.7 },
            { name: '19/10', value: 320.3 },
            { name: '20/10', value: 319.4 },
            { name: '21/10', value: 317.2 },
        ],
    }),
})

export function buildDashboardViewModel(raw = dashboardMockRaw) {
    const indicadoresMeta = {
        ...raw.indicadores,
        activeShare: raw.indicadores.estacoesAtivas / raw.indicadores.estacoesTotais * 100,
        dataShare: raw.indicadores.estacoesComDadosAtivos / raw.indicadores.estacoesTotais * 100,
        dataShareOnActive: raw.indicadores.estacoesComDadosAtivos / raw.indicadores.estacoesAtivas * 100,
    }

    const stats = buildIndicadoresStats(indicadoresMeta)

    return {
        indicadoresMeta,
        stats,
        defaultMockStationsCount: indicadoresMeta.estacoesComDadosAtivos,
        mobileKpiSections: {
            chuva: pickStatsByIds(stats, mobileKpiSectionIds.chuva),
            focos: pickStatsByIds(stats, mobileKpiSectionIds.focos),
        },
        series: raw.series,
    }
}

export const dashboardMockViewModel = buildDashboardViewModel()

export function getMunicipiosSemChuvaProgress(value, total = dashboardMockViewModel.indicadoresMeta.municipiosTotalMt) {
    return (Number(value) || 0) / total * 100
}


// utils to help build fake station payloads
function randomType() {
    const types = ['pluviométrica', 'fluviométrica']
    return types[Math.floor(Math.random() * types.length)]
}

function randomAcumulado() {
    // chuva acumulada em mm
    return parseFloat((Math.random() * 150).toFixed(1))
}

function randomNivel() {
    // nível em metros (só exemplo)
    return parseFloat((Math.random() * 20).toFixed(2))
}

function randomVazao() {
    // vazão em m³/s com faixa ampla para alimentar todas as classes de cor
    return parseFloat((Math.random() * 700).toFixed(2))
}

// simples gerador aleatório sem GeoJSON, usado como fallback se houver falha
function generateStations(count = dashboardMockViewModel.defaultMockStationsCount) {
    const stations = []
    // limites aproximados de Mato Grosso para geração rápida
    const latMin = -18.04, latMax = -7.35
    const lngMin = -61.63, lngMax = -50.22
    while (stations.length < count) {
        const lat = latMin + Math.random() * (latMax - latMin)
        const lng = lngMin + Math.random() * (lngMax - lngMin)
        stations.push({
            id: stations.length + 1,
            name: 'Estação ANA',
            lat: parseFloat(lat.toFixed(6)),
            lng: parseFloat(lng.toFixed(6)),
            type: randomType(),
            acumulado: randomAcumulado(),
            nivel: randomNivel(),
            vazao: randomVazao(),
        })
    }
    return stations
}

// verifica se ponto está dentro de um polígono usando ray-casting
function pointInPolygon(point, polygon) {
    const [x, y] = point
    let inside = false
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0], yi = polygon[i][1]
        const xj = polygon[j][0], yj = polygon[j][1]
        const intersect = ((yi > y) !== (yj > y)) &&
            (x < (xj - xi) * (y - yi) / (yj - yi) + xi)
        if (intersect) inside = !inside
    }
    return inside
}

// Geração assíncrona usando limites administrativos reais
export async function generateStationsInMT(count = dashboardMockViewModel.defaultMockStationsCount) {
    // busca o GeoJSON pelo path público
    const res = await fetch('/assets/geo/limites_administrativos.json')
    const geo = await res.json()
    // extrai anéis exteriores de todos os municípios
    const munPolygons = []
    for (const feat of geo.features || []) {
        if (!feat.geometry) continue
        if (feat.geometry.type === 'Polygon') {
            const ring = feat.geometry.coordinates[0]
            munPolygons.push(ring)
        } else if (feat.geometry.type === 'MultiPolygon') {
            const ring = feat.geometry.coordinates[0][0]
            munPolygons.push(ring)
        }
    }
    if (!munPolygons.length) {
        console.warn('Nenhum polígono municipal encontrado no GeoJSON');
        return generateStations(count);
    }

    // computa bbox para cada município para amostragem eficiente
    const muniBboxes = munPolygons.map(ring => {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
        ring.forEach(([lng, lat]) => {
            if (lng < minX) minX = lng
            if (lng > maxX) maxX = lng
            if (lat < minY) minY = lat
            if (lat > maxY) maxY = lat
        })
        return { minX, maxX, minY, maxY, ring }
    })

    const stations = []
    while (stations.length < count) {
        // escolhe muni aleatório
        const idx = Math.floor(Math.random() * muniBboxes.length)
        const { minX, maxX, minY, maxY, ring } = muniBboxes[idx]
        const lng = minX + Math.random() * (maxX - minX)
        const lat = minY + Math.random() * (maxY - minY)
        if (pointInPolygon([lng, lat], ring)) {
            stations.push({
                id: stations.length + 1,
                name: 'Estação ANA',
                lat: parseFloat(lat.toFixed(6)),
                lng: parseFloat(lng.toFixed(6)),
                // propriedades simuladas que depois virão da API
                type: randomType(),
                acumulado: randomAcumulado(),
                nivel: randomNivel(),
                vazao: randomVazao(),
            })
        }
    }
    return stations
}

function formatDateBase(date) {
    const yyyy = date.getFullYear()
    const mm = String(date.getMonth() + 1).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    const hh = String(date.getHours()).padStart(2, '0')
    const mi = String(date.getMinutes()).padStart(2, '0')
    const ss = String(date.getSeconds()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`
}

function formatApiUpdatedAt(date) {
    const ms = String(date.getMilliseconds()).padStart(3, '0')
    return `${formatDateBase(date)}.${ms}`
}

function formatApiMeasuredAt(date) {
    return `${formatDateBase(date)}.0`
}

/**
 * Gera serie historica mockada no formato exato da API HidroWeb/ANA.
 * @param {string} codigoEstacao - Codigo da estacao (ex: "18421000")
 * @param {number} horas - Quantas horas para tras gerar (default 24)
 * @returns {Array} Array de medicoes no formato da API real
 */
export function generateSerieHistoricaMock(codigoEstacao = '18421000', horas = 24) {
    const now = new Date()
    const items = []

    // Valores base com pequena variacao para simular oscilacao real
    let cotaBase = 552.0
    let vazaoBase = 230.5

    for (let i = horas * 4; i >= 0; i--) {
        const dataMedicao = new Date(now.getTime() - i * 15 * 60 * 1000)
        const dataAtualizacao = new Date(dataMedicao.getTime() + 39 * 60 * 1000 + 377)

        // Pequena oscilacao aleatoria nos valores
        const oscilacaoCota = (Math.random() - 0.5) * 2.0
        const oscilacaoVazao = (Math.random() - 0.5) * 1.5
        cotaBase = Math.round((cotaBase + oscilacaoCota) * 100) / 100
        vazaoBase = Math.round((vazaoBase + oscilacaoVazao) * 100) / 100

        // Mantem dentro de faixas realistas
        cotaBase = Math.max(550, Math.min(555, cotaBase))
        vazaoBase = Math.max(228, Math.min(233, vazaoBase))

        // Chuva: maior probabilidade entre 10h-18h
        const hora = dataMedicao.getHours()
        const chuvaProb = (hora >= 10 && hora <= 18) ? 0.3 : 0.05
        const chuva = Math.random() < chuvaProb ? (Math.random() * 0.4).toFixed(2) : '0.00'

        const chuvaStatus = Math.random() < 0.3 ? '1' : '0'
        const cotaStatus = Math.random() < 0.15 ? '1' : '0'
        const vazaoStatus = Math.random() < 0.15 ? '1' : '0'

        items.push({
            Chuva_Adotada: chuva,
            Chuva_Adotada_Status: chuvaStatus,
            Cota_Adotada: cotaBase.toFixed(2),
            Cota_Adotada_Status: cotaStatus,
            Data_Atualizacao: formatApiUpdatedAt(dataAtualizacao),
            Data_Hora_Medicao: formatApiMeasuredAt(dataMedicao),
            Vazao_Adotada: vazaoBase.toFixed(2),
            Vazao_Adotada_Status: vazaoStatus,
            codigoestacao: String(codigoEstacao),
        })
    }

    return items
}
