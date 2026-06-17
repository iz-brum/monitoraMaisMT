/**
 * ============================================================
 *  App.jsx — Componente principal do Dashboard MonitoraMT+
 * ============================================================
 */

import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react'
import Layout from 'antd/es/layout'
import ConfigProvider from 'antd/es/config-provider'
import theme from 'antd/es/theme'
import Alert from 'antd/es/alert'
import Button from 'antd/es/button'
import Skeleton from 'antd/es/skeleton'
import { HUDProvider, useHUD } from './components/hud/HUDProvider'
import { dashboardMockViewModel, defaultIndicatorChartModes } from './data/mockData'
import './App.css'
import { darkColors, getCardStyle, getCardHeadStyle, getCardBodyDark, getDarkThemeTokens } from './theme/themeConfig'
import { loadSettings, saveSettings } from './utils/storage'
import useIsMobile from './hooks/useIsMobile'

const { Content } = Layout
const IndicadoresSection = lazy(() => import('./components/IndicadoresSection'))
const MapaListasSection = lazy(() => import('./components/MapaListasSection'))
const GraficosSection = lazy(() => import('./components/GraficosSection'))
const FloatingMenu = lazy(() => import('./components/FloatingMenu'))
const MobileLayout = lazy(() => import('./components/MobileLayout'))
const HUD = lazy(() => import('./components/hud/HUD'))
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api'

function normalizeStationFromApi(station = {}) {
  const latitude = station?.latitude == null ? null : Number(station.latitude)
  const longitude = station?.longitude == null ? null : Number(station.longitude)

  return {
    id: station?.id,
    anaStationId: station?.anaStationId,
    codigo: station?.codigo ?? station?.anaStationId ?? station?.id,
    nome: station?.nome ?? `Estacao ${station?.id ?? ''}`,
    name: station?.nome ?? `Estacao ${station?.id ?? ''}`,
    rio: station?.rio,
    bacia: station?.bacia,
    latitude,
    longitude,
    lat: latitude,
    lng: longitude,
    acumulado: station?.ultimaLeitura?.chuvaMm ?? null,
    nivel: station?.ultimaLeitura?.nivelM ?? null,
    vazao: station?.ultimaLeitura?.vazaoM3s ?? null,
    lastTelemetryAt: station?.ultimaLeitura?.timestamp ?? null,
    type: 'ANA',
    raw: station,
  }
}

function normalizeTelemetryRows(rows = [], hasGrouping = false) {
  if (!Array.isArray(rows)) return []

  return rows.map((item) => ({
    timestamp: hasGrouping ? item?.bucket : item?.timestamp,
    nivelM: hasGrouping ? item?.nivel_medio_m : item?.nivel_m,
    vazaoM3s: hasGrouping ? item?.vazao_media_m3s : item?.vazao_m3s,
    chuvaMm: hasGrouping ? item?.chuva_acumulada_mm : item?.chuva_mm,
    totalLeituras: hasGrouping ? item?.total_leituras : null,
    raw: item,
  }))
}

function AppSectionFallback({ darkMode }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '120px',
        color: darkMode ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.55)',
        fontSize: 14,
      }}
    >
      Carregando painel...
    </div>
  )
}

function toStationHudTab(station = {}) {
  if (station?.dados?.properties) {
    return {
      id: String(station?.id ?? station?.dados?.properties?.codigo ?? station?.dados?.properties?.nome ?? Date.now()),
      titulo: station?.titulo ?? station?.title ?? station?.dados?._tituloInterno ?? 'Estacao ANA',
      dados: station?.dados,
    }
  }

  const id = station?.id ?? station?.codigo ?? station?.code ?? Date.now()
  const titulo = station?.nome ?? station?.estacao ?? station?.name ?? 'Estacao ANA'
  const latitude = station?.latitude ?? station?.lat
  const longitude = station?.longitude ?? station?.lng

  return {
    id: String(id),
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
      },
    },
  }
}

function DesktopDashboard({
  darkMode,
  cardStyle,
  cardHeadStyle,
  cardBodyDark,
  modalVisible,
  onThemeChange,
  onOpenModal,
  onCloseModal,
  selectedHighlights,
  onHighlightAdd,
  onHighlightRemove,
  stations,
  loadingStations,
  apiError,
  onRetryStations,
  onLeafletMapReady,
  leafletMap,
  mapIsFullscreen,
  onStationSelect,
  selectedStationId,
  selectedStationTelemetry,
  loadingTelemetry,
  onRetryTelemetry,
  modoGrafico,
  modosGraficosIndividuais,
  modosGraficosIndividuaisSalvos,
  indicators,
  onIndicatorsChange,
  onModoGraficoChange,
  onModoGraficoIndicadorChange,
  onModoGraficoIndicadorPreviewChange,
  onModoGraficoIndicadorPreviewDiscard,
  regraPluviometrica,
  onRegraPluviometricaChange,
  colorScales,
  onColorScalesChange,
}) {
  const { addTab } = useHUD()

  const handleStationClick = useCallback((station) => {
    if (!station) return

    onStationSelect?.(station)

    try {
      addTab(toStationHudTab(station))
    } catch (error) {
      console.error('[App] Falha ao abrir aba de estacao no HUD:', error)
    }
  }, [addTab, onStationSelect])

  return (
    <Layout
      className={darkMode ? 'dark-mode' : ''}
      style={{
        minHeight: '100vh',
        maxHeight: '100vh',
        background: darkMode ? darkColors.bg : '#f0f2f5',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      <Suspense fallback={null}>
        <FloatingMenu
          darkMode={darkMode}
          onThemeChange={onThemeChange}
          modalVisible={modalVisible}
          onOpenModal={onOpenModal}
          onCloseModal={onCloseModal}
          indicators={indicators}
          modosGraficosIndividuais={modosGraficosIndividuais}
          modosGraficosIndividuaisSalvos={modosGraficosIndividuaisSalvos}
          onModoGraficoIndicadorChange={onModoGraficoIndicadorChange}
          onModoGraficoIndicadorPreviewChange={onModoGraficoIndicadorPreviewChange}
          onModoGraficoIndicadorPreviewDiscard={onModoGraficoIndicadorPreviewDiscard}
          regraPluviometrica={regraPluviometrica}
          onRegraPluviometricaChange={onRegraPluviometricaChange}
          modoGrafico={modoGrafico}
          onModoGraficoChange={onModoGraficoChange}
          colorScales={colorScales}
          onColorScalesChange={onColorScalesChange}
        />
      </Suspense>

      <Content
        style={{
          padding: '8px',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: darkMode ? darkColors.content : undefined,
        }}
      >
        <Suspense fallback={<AppSectionFallback darkMode={darkMode} />}>
          {apiError && (
            <Alert
              type='error'
              showIcon
              style={{ marginBottom: 8 }}
              message='Nao foi possivel carregar dados da API.'
              description={apiError}
              action={(
                <Button size='small' onClick={onRetryStations}>
                  Tentar novamente
                </Button>
              )}
            />
          )}

          <IndicadoresSection
            cardStyle={cardStyle}
            cardBodyDark={cardBodyDark}
            darkMode={darkMode}
            indicators={indicators}
            modosGraficosIndividuais={modosGraficosIndividuais}
            regraPluviometrica={regraPluviometrica}
            stations={stations}
          />
          <Skeleton
            active
            loading={loadingStations}
            paragraph={{ rows: 10 }}
            title={{ width: '30%' }}
            style={{ marginBottom: 8 }}
          >
            <MapaListasSection
              cardStyle={cardStyle}
              cardHeadStyle={cardHeadStyle}
              cardBodyDark={cardBodyDark}
              darkMode={darkMode}
              selectedHighlights={selectedHighlights}
              onHighlightAdd={onHighlightAdd}
              onHighlightRemove={onHighlightRemove}
              stations={stations}
              onLeafletMapReady={onLeafletMapReady}
              onStationClick={handleStationClick}
              colorScales={colorScales}
            />
          </Skeleton>
          <GraficosSection
            cardStyle={cardStyle}
            cardHeadStyle={cardHeadStyle}
            cardBodyDark={cardBodyDark}
            darkMode={darkMode}
            telemetryData={selectedStationTelemetry}
            loadingTelemetry={loadingTelemetry}
            selectedStationId={selectedStationId}
            onAgrupamentoChange={(agrupamento) => onStationSelect?.(selectedStationId, agrupamento)}
          />

          {selectedStationId && loadingTelemetry && (
            <Skeleton active paragraph={{ rows: 4 }} title={{ width: '40%' }} style={{ marginTop: 8 }} />
          )}

          {selectedStationId && !loadingTelemetry && apiError && (
            <Alert
              type='warning'
              showIcon
              style={{ marginTop: 8 }}
              message={`Falha ao carregar telemetria da estacao ${selectedStationId}.`}
              description={apiError}
              action={(
                <Button size='small' onClick={onRetryTelemetry}>
                  Recarregar historico
                </Button>
              )}
            />
          )}
        </Suspense>
      </Content>

      <Suspense fallback={null}>
        <HUD leafletMap={leafletMap} isFullscreen={mapIsFullscreen} modoGrafico={modoGrafico} />
      </Suspense>

      <Suspense fallback={null}>
        <FloatingMenu
          darkMode={darkMode}
          onThemeChange={onThemeChange}
          modalVisible={modalVisible}
          onOpenModal={onOpenModal}
          onCloseModal={onCloseModal}
          modoGrafico={modoGrafico}
          onModoGraficoChange={onModoGraficoChange}
          indicators={indicators}
          onIndicatorsChange={onIndicatorsChange}
          modosGraficosIndividuais={modosGraficosIndividuais}
          modosGraficosIndividuaisSalvos={modosGraficosIndividuaisSalvos}
          onModoGraficoIndicadorChange={onModoGraficoIndicadorChange}
          onModoGraficoIndicadorPreviewChange={onModoGraficoIndicadorPreviewChange}
          onModoGraficoIndicadorPreviewDiscard={onModoGraficoIndicadorPreviewDiscard}
          regraPluviometrica={regraPluviometrica}
          onRegraPluviometricaChange={onRegraPluviometricaChange}
          colorScales={colorScales}
          onColorScalesChange={onColorScalesChange}
        />
      </Suspense>
    </Layout>
  )
}

export default function App() {
  const initialSettings = loadSettings();
  const [modalVisible, setModalVisible] = useState(false);
  const [darkMode, setDarkMode] = useState(() => initialSettings.darkMode ?? false);
  // Múltiplos destaques: cada um { city, type }
  const [selectedHighlights, setSelectedHighlights] = useState([]);
  const [stations, setStations] = useState([]);
  const [selectedStationTelemetry, setSelectedStationTelemetry] = useState([]);
  const [loadingStations, setLoadingStations] = useState(false);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [stationsReloadKey, setStationsReloadKey] = useState(0);
  const [leafletMap, setLeafletMap] = useState(null);
  const [mapIsFullscreen, setMapIsFullscreen] = useState(false);
  const [selectedStationId, setSelectedStationId] = useState(null);
  const [modoGrafico, setModoGrafico] = useState('graficos-empilhados');
  const [modosGraficosIndividuais, setModosGraficosIndividuais] = useState(() => ({
    ...defaultIndicatorChartModes,
    ...(initialSettings.modosGraficosIndividuais ?? {}),
  }));
  const [previewModosGraficosIndividuais, setPreviewModosGraficosIndividuais] = useState(null);
  const [regraPluviometrica, setRegraPluviometrica] = useState(() => initialSettings.regraPluviometrica ?? 'diario');
  const [colorScales, setColorScales] = useState(() => initialSettings.colorScales ?? null);

  // Carrega as estacoes reais da API ao montar e quando houver retry manual.
  useEffect(() => {
    const controller = new AbortController()

    async function fetchStations() {
      setLoadingStations(true)
      setApiError(null)

      try {
        const response = await fetch(`${API_BASE_URL}/estacoes`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        const payload = await response.json()
        const parsedStations = Array.isArray(payload)
          ? payload.map(normalizeStationFromApi)
          : []

        setStations(parsedStations)
      } catch (error) {
        if (error?.name === 'AbortError') return

        setApiError(error?.message || 'Erro inesperado ao buscar estacoes.')
        setStations([])
      } finally {
        if (!controller.signal.aborted) {
          setLoadingStations(false)
        }
      }
    }

    void fetchStations()
    return () => controller.abort()
  }, [stationsReloadKey]);

  const handleSelectStation = useCallback(async (stationId, agrupamento = '1 day', options = {}) => {
    if (!stationId) return []

    const params = new URLSearchParams()
    const hasGrouping = Boolean(agrupamento)

    if (agrupamento) params.set('agrupamento', agrupamento)
    if (options?.inicio) params.set('inicio', options.inicio)
    if (options?.fim) params.set('fim', options.fim)

    setLoadingTelemetry(true)
    setApiError(null)

    try {
      const query = params.toString()
      const endpoint = `${API_BASE_URL}/estacoes/${encodeURIComponent(stationId)}/telemetria${query ? `?${query}` : ''}`
      const response = await fetch(endpoint, {
        signal: options?.signal,
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const payload = await response.json()
      const normalized = normalizeTelemetryRows(payload?.data, hasGrouping)

      setSelectedStationTelemetry(normalized)

      return normalized
    } catch (error) {
      if (error?.name === 'AbortError') return []

      setApiError(error?.message || 'Erro inesperado ao buscar telemetria.')
      setSelectedStationTelemetry([])
      return []
    } finally {
      if (!options?.signal?.aborted) {
        setLoadingTelemetry(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!selectedStationId) return

    const controller = new AbortController()
    void handleSelectStation(selectedStationId, '1 day', { signal: controller.signal })
    return () => controller.abort()
  }, [handleSelectStation, selectedStationId])

  const handleRetryStations = useCallback(() => {
    setStationsReloadKey((prev) => prev + 1)
  }, [])

  const handleStationSelect = useCallback((stationOrStationId, agrupamento = '1 day') => {
    const stationId = typeof stationOrStationId === 'object'
      ? Number(stationOrStationId?.id ?? stationOrStationId?.dados?.properties?.codigo)
      : Number(stationOrStationId)

    if (!Number.isFinite(stationId)) return

    setSelectedStationId(stationId)
    void handleSelectStation(stationId, agrupamento)
  }, [handleSelectStation])

  const handleRetryTelemetry = useCallback(() => {
    if (!selectedStationId) return
    void handleSelectStation(selectedStationId, '1 day')
  }, [handleSelectStation, selectedStationId])

  const isMobile = useIsMobile();

  // indicators state: visible/ordered indicators for the dashboard
  const [indicators, setIndicators] = useState(() => dashboardMockViewModel.stats.map((stat) => ({ ...stat })));

  useEffect(() => {
    saveSettings({ darkMode, colorScales, modosGraficosIndividuais, regraPluviometrica });
  }, [darkMode, colorScales, modosGraficosIndividuais, regraPluviometrica]);

  const modosGraficosIndividuaisEfetivos = previewModosGraficosIndividuais ?? modosGraficosIndividuais

  const handleThemeChange = useCallback((checked) => {
    setDarkMode(checked);
  }, []);

  const cardStyle = getCardStyle(darkMode);
  const cardHeadStyle = getCardHeadStyle(darkMode);
  const cardBodyDark = getCardBodyDark(darkMode);

  // Adiciona destaque se não existir
  const handleHighlightAdd = useCallback(({ city, type }) => {
    setSelectedHighlights(prev => {
      const exists = prev.some(h => h.city && h.type && h.city.toLowerCase() === city.toLowerCase() && h.type === type)
      if (exists) return prev
      return [...prev, { city, type }]
    })
  }, [])

  // Remove destaque específico
  const handleHighlightRemove = useCallback(({ city, type }) => {
    setSelectedHighlights(prev => prev.filter(h => !(h.city && h.type && h.city.toLowerCase() === city.toLowerCase() && h.type === type)))
  }, [])

  const handleLeafletMapReady = useCallback((mapInstance, isFullscreen = false) => {
    setLeafletMap(mapInstance || null)
    setMapIsFullscreen(Boolean(isFullscreen))
  }, [])

  const handleModoGraficoIndicadorChange = useCallback((indicatorId, nextMode) => {
    if (typeof indicatorId === 'object' && indicatorId !== null && nextMode === undefined) {
      setModosGraficosIndividuais(indicatorId)
      setPreviewModosGraficosIndividuais(null)
      return
    }

    setModosGraficosIndividuais((prev) => ({
      ...prev,
      [indicatorId]: nextMode,
    }))
    setPreviewModosGraficosIndividuais(null)
  }, [])

  const handleModoGraficoIndicadorPreviewChange = useCallback((nextModes) => {
    setPreviewModosGraficosIndividuais(nextModes)
  }, [])

  const handleModoGraficoIndicadorPreviewDiscard = useCallback(() => {
    setPreviewModosGraficosIndividuais(null)
  }, [])

  const handleRegraPluviometricaChange = useCallback((nextRegra) => {
    setRegraPluviometrica(nextRegra === '72h' ? '72h' : 'diario')
  }, [])

  return (
    <ConfigProvider
      theme={{
        algorithm: darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: getDarkThemeTokens(darkMode),
      }}
    >
      {isMobile ? (
        /* ═══ LAYOUT MOBILE ═══ */
        <Suspense fallback={<AppSectionFallback darkMode={darkMode} />}>
          <>
            <MobileLayout
              cardStyle={cardStyle}
              cardHeadStyle={cardHeadStyle}
              cardBodyDark={cardBodyDark}
              darkMode={darkMode}
            />
            <FloatingMenu
              darkMode={darkMode}
              onThemeChange={handleThemeChange}
              modalVisible={modalVisible}
              onOpenModal={() => setModalVisible(true)}
              onCloseModal={() => setModalVisible(false)}
              modoGrafico={modoGrafico}
              onModoGraficoChange={setModoGrafico}
              indicators={indicators}
              modosGraficosIndividuais={modosGraficosIndividuaisEfetivos}
              modosGraficosIndividuaisSalvos={modosGraficosIndividuais}
              onModoGraficoIndicadorChange={handleModoGraficoIndicadorChange}
              onModoGraficoIndicadorPreviewChange={handleModoGraficoIndicadorPreviewChange}
              onModoGraficoIndicadorPreviewDiscard={handleModoGraficoIndicadorPreviewDiscard}
              regraPluviometrica={regraPluviometrica}
              onRegraPluviometricaChange={handleRegraPluviometricaChange}
              colorScales={colorScales}
              onColorScalesChange={setColorScales}
            />
          </>
        </Suspense>
      ) : (
        /* ═══ LAYOUT DESKTOP ═══ */
        <HUDProvider>
          <DesktopDashboard
            darkMode={darkMode}
            cardStyle={cardStyle}
            cardHeadStyle={cardHeadStyle}
            cardBodyDark={cardBodyDark}
            modalVisible={modalVisible}
            onThemeChange={handleThemeChange}
            onOpenModal={() => setModalVisible(true)}
            onCloseModal={() => setModalVisible(false)}
            selectedHighlights={selectedHighlights}
            onHighlightAdd={handleHighlightAdd}
            onHighlightRemove={handleHighlightRemove}
            stations={stations}
            loadingStations={loadingStations}
            apiError={apiError}
            onRetryStations={handleRetryStations}
            onLeafletMapReady={handleLeafletMapReady}
            leafletMap={leafletMap}
            mapIsFullscreen={mapIsFullscreen}
            onStationSelect={handleStationSelect}
            selectedStationId={selectedStationId}
            selectedStationTelemetry={selectedStationTelemetry}
            loadingTelemetry={loadingTelemetry}
            onRetryTelemetry={handleRetryTelemetry}
            modoGrafico={modoGrafico}
            modosGraficosIndividuais={modosGraficosIndividuaisEfetivos}
            modosGraficosIndividuaisSalvos={modosGraficosIndividuais}
            indicators={indicators}
            onIndicatorsChange={setIndicators}
            onModoGraficoChange={setModoGrafico}
            onModoGraficoIndicadorChange={handleModoGraficoIndicadorChange}
            onModoGraficoIndicadorPreviewChange={handleModoGraficoIndicadorPreviewChange}
            onModoGraficoIndicadorPreviewDiscard={handleModoGraficoIndicadorPreviewDiscard}
            regraPluviometrica={regraPluviometrica}
            onRegraPluviometricaChange={handleRegraPluviometricaChange}
            colorScales={colorScales}
            onColorScalesChange={setColorScales}
          />
        </HUDProvider>
      )}
    </ConfigProvider>
  )
}
