import React from 'react'
import Row from 'antd/es/row'
import Col from 'antd/es/col'
import Card from 'antd/es/card'
import Tooltip from 'antd/es/tooltip'
import { darkColors, accentColors, fonts } from '../theme/themeConfig'
import {
    dashboardMockViewModel,
    DEFAULT_TEMPERATURA_REFERENCIA_K,
    defaultIndicatorChartModes,
    getMunicipiosSemChuvaProgress,
    getIndicatorDisplayModel,
    getMaiorTemperaturaSemanalKelvin,
    getMaiorValorSemanalFocos,
    integridadeRedeDonutThresholds,
} from '../data/mockData'
import MiniDonutChart from './charts/MiniDonutChart'
import StackedLinearChart from './charts/StackedLinearChart'
import StandardKpiLayout from './kpi/StandardKpiLayout'
import {
    formatIntegerPtBr,
    formatPercentPtBr,
    getProgressColor,
    buildIntegridadeRedeDonutSegments,
} from './charts/indicadoresChartUtils'

const {
    municipiosTotalMt: MUNICIPIOS_TOTAL_MT,
    estacoesComChuvaPercentual: ESTACOES_COM_CHUVA_PERCENTUAL,
    estacoesAtivas: ESTACOES_ATIVAS,
    estacoesTotais: ESTACOES_TOTAIS,
    estacoesComDadosAtivos: ESTACOES_COM_DADOS_ATIVOS,
    activeShare: ACTIVE_SHARE,
    dataShare: DATA_SHARE,
    dataShareOnActive: DATA_SHARE_ON_ACTIVE,
} = dashboardMockViewModel.indicadoresMeta

const { chuvaSemanal: CHUVA_SEMANAL_SERIE } = dashboardMockViewModel.series
const { warningMin, successMin } = integridadeRedeDonutThresholds
const FOCOS_ESCALA_TOTAL = 300

function formatKelvin(value) {
    const numeric = Number(value) || 0
    return new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: Number.isInteger(numeric) ? 0 : 1,
        maximumFractionDigits: 1,
    }).format(numeric)
}

function extractFirstNumber(value) {
    const match = String(value ?? '').match(/\d+(?:[.,]\d+)?/)
    if (!match) return 0
    return Number(match[0].replace(',', '.')) || 0
}

function getFluidTypeTokens() {
    return {
        titleSm: 'clamp(10px, 0.72vw, 12px)',
        meta: 'clamp(11px, 0.82vw, 13px)',
        valueLg: 'clamp(18px, 1.15vw, 20px)',
        valueMd: 'clamp(16px, 1vw, 18px)',
        supporting: 'clamp(10px, 0.74vw, 12px)',
        textualTitle: 'clamp(11px, 0.86vw, 14px)',
    }
}

function getIndicatorKind(stat) {
    switch (stat.id) {
        case 'total_estacoes':
            return 'integridade-rede'
        case 'municipios_sem_chuva':
            return 'municipios-sem-chuva'
        case 'estacoes_com_dados_chuva':
            return 'estacoes-com-chuva'
        case 'media_pluviometrica':
            return 'media-pluviometrica'
        case 'focos_calor_detectados':
            return 'focos-calor-detectados'
        case 'temperatura_media':
            return 'temperatura-media'
        case 'regional_mais_focos':
            return 'regional-mais-focos'
        case 'intensidade_focos':
            return 'intensidade-focos'
        default:
            return 'textual'
    }
}

function getIndicatorChartMode(indicatorId, modosGraficosIndividuais = {}) {
    return modosGraficosIndividuais[indicatorId] ?? defaultIndicatorChartModes[indicatorId]
}

function renderIntegridadeRedeGraphic(modoGraficoAtivo, darkMode, themeTokens) {
    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={buildIntegridadeRedeDonutSegments({
                    darkMode,
                    themeTokens,
                    estacoesAtivas: ESTACOES_ATIVAS,
                    estacoesTotais: ESTACOES_TOTAIS,
                    estacoesComDadosAtivos: ESTACOES_COM_DADOS_ATIVOS,
                    dataShareOnActive: DATA_SHARE_ON_ACTIVE,
                    warningMin,
                    successMin,
                })}
                darkMode={darkMode}
                centerPercent={DATA_SHARE_ON_ACTIVE}
            />
        )
    }

    const activeNoSignal = Math.max(ESTACOES_ATIVAS - ESTACOES_COM_DADOS_ATIVOS, 0)
    const inactive = Math.max(ESTACOES_TOTAIS - ESTACOES_ATIVAS, 0)

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={ESTACOES_TOTAIS}
            segments={[
                {
                    key: 'transmitindo',
                    value: ESTACOES_COM_DADOS_ATIVOS,
                    color: getProgressColor(DATA_SHARE_ON_ACTIVE, themeTokens, true),
                    tooltip: `${formatIntegerPtBr(ESTACOES_COM_DADOS_ATIVOS)} transmitindo (${formatPercentPtBr(DATA_SHARE_ON_ACTIVE)}% das ativas)`,
                },
                {
                    key: 'ativasSemSinal',
                    value: activeNoSignal,
                    color: darkMode ? 'rgba(203, 213, 225, 0.5)' : 'rgba(100, 116, 139, 0.45)',
                    tooltip: `${formatIntegerPtBr(activeNoSignal)} ativas sem sinal`,
                },
                {
                    key: 'inativas',
                    value: inactive,
                    color: darkMode ? 'rgba(15, 23, 42, 0.85)' : 'rgba(15, 23, 42, 0.25)',
                    tooltip: `${formatIntegerPtBr(inactive)} inativas`,
                },
            ]}
        />
    )
}

function renderMunicipiosSemChuvaGraphic(modoGraficoAtivo, value, progress, darkMode, themeTokens, progressColor) {
    const semChuva = Number(value) || 0
    const remaining = Math.max(MUNICIPIOS_TOTAL_MT - (Number(value) || 0), 0)

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'semChuva',
                        value: semChuva,
                        color: progressColor,
                        tooltip: `${value ?? 0} municipios (${formatPercentPtBr(progress)}% do teto estadual)`,
                    },
                    {
                        key: 'restante',
                        value: remaining,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: `${formatIntegerPtBr(remaining)} municipios fora da faixa`,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={progress}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={MUNICIPIOS_TOTAL_MT}
            segments={[
                {
                    key: 'semChuva',
                    value: semChuva,
                    color: progressColor,
                    tooltip: `${value ?? 0} municipios (${formatPercentPtBr(progress)}% do teto estadual)`,
                },
                {
                    key: 'restante',
                    value: remaining,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: `${formatIntegerPtBr(remaining)} municipios fora da faixa`,
                },
            ]}
        />
    )
}

function renderEstacoesComChuvaGraphic(modoGraficoAtivo, darkMode, themeTokens) {
    const withRain = Math.max(0, Math.min(ESTACOES_COM_CHUVA_PERCENTUAL, 100))
    const withoutRain = Math.max(100 - withRain, 0)

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'comDados',
                        value: withRain,
                        color: themeTokens.activeBorder,
                        tooltip: `${formatPercentPtBr(withRain)}% com dados de chuva`,
                    },
                    {
                        key: 'semDados',
                        value: withoutRain,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: `${formatPercentPtBr(withoutRain)}% sem dados de chuva`,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={withRain}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={100}
            segments={[
                {
                    key: 'comDados',
                    value: withRain,
                    color: themeTokens.activeBorder,
                    tooltip: `${formatPercentPtBr(withRain)}% com dados de chuva`,
                },
                {
                    key: 'semDados',
                    value: withoutRain,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: `${formatPercentPtBr(withoutRain)}% sem dados de chuva`,
                },
            ]}
        />
    )
}

function renderMediaPluviometricaGraphic(stat, modoGraficoAtivo, darkMode, themeTokens, regraPluviometrica) {
    const mediaAtual = Number.parseFloat(String(stat.value).replace(',', '.')) || 0

    const isRegra72h = regraPluviometrica === '72h'
    const LIMITE = isRegra72h ? 100 : 50
    const restante = Math.max(LIMITE - mediaAtual, 0)
    const percent = Math.max(0, Math.min((mediaAtual / LIMITE) * 100, 100))

    const tooltipMedido = `${formatPercentPtBr(mediaAtual, 2)} mm medidos hoje`

    const tooltipRestante = isRegra72h
        ? `${formatPercentPtBr(restante, 2)} mm para atingir nível crítico de 72h (100mm)`
        : `${formatPercentPtBr(restante, 2)} mm para atingir nível de alerta diário (50mm)`

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'mediaAtual',
                        value: mediaAtual,
                        color: themeTokens.activeBorder,
                        tooltip: tooltipMedido,
                    },
                    {
                        key: 'restante',
                        value: restante,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: tooltipRestante,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={percent}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={LIMITE}
            segments={[
                {
                    key: 'mediaAtual',
                    value: mediaAtual,
                    color: themeTokens.activeBorder,
                    tooltip: tooltipMedido,
                },
                {
                    key: 'restante',
                    value: restante,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: tooltipRestante,
                },
            ]}
        />
    )
}

function renderIntegridadeRede(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const displayModel = getIndicatorDisplayModel(stat, dashboardMockViewModel.indicadoresMeta)
    const graphic = renderIntegridadeRedeGraphic(modoGraficoAtivo, darkMode, themeTokens)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={displayModel.title}
            headerMeta={displayModel.headerMeta}
            value={stat.value}
            valueComplement={displayModel.valueComplement}
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
            titleStyle={{ whiteSpace: 'nowrap', textWrap: 'nowrap' }}
        />
    )
}

function getThemeTokens(darkMode, themeKey = 'blue') {
    const themeAccent = accentColors[themeKey] ?? accentColors.blue
    const activeBorder = darkMode ? themeAccent.dark : themeAccent.light

    return {
        title: darkMode ? darkColors.text : 'rgba(15, 23, 42, 0.88)',
        value: darkMode ? darkColors.text : 'rgba(15, 23, 42, 0.96)',
        muted: darkMode ? darkColors.textSecondary : 'rgba(71, 85, 105, 0.88)',
        softTrack: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.1)',
        glowTrack: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15, 23, 42, 0.06)',
        alert: darkMode ? '#fbbf24' : '#f59e0b',
        radial: darkMode ? '#38bdf8' : '#0f766e',
        radialTrack: darkMode ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 118, 110, 0.16)',
        dryAccent: darkMode ? '#f59e0b' : '#d97706',
        activeBorder,
    }
}

function renderMunicipiosSemChuva(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const displayModel = getIndicatorDisplayModel(stat, dashboardMockViewModel.indicadoresMeta)
    const progress = getMunicipiosSemChuvaProgress(stat.value)
    const progressColor = getProgressColor(progress, themeTokens)
    const graphic = renderMunicipiosSemChuvaGraphic(modoGraficoAtivo, stat.value, progress, darkMode, themeTokens, progressColor)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={displayModel.title}
            headerMeta={displayModel.headerMeta}
            value={stat.value}
            valueComplement={displayModel.valueComplement}
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderEstacoesComChuva(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const displayModel = getIndicatorDisplayModel(stat, dashboardMockViewModel.indicadoresMeta)

    // Mantém o padrão exato do seu gráfico original atual
    const graphic = renderEstacoesComChuvaGraphic(modoGraficoAtivo, darkMode, themeTokens)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={displayModel.title}
            // 1. Substitui o headerMeta padrão pelo seu novo formato com a constante real de 546
            headerMeta={`de ${formatIntegerPtBr(ESTACOES_COM_DADOS_ATIVOS)} transmitindo`}
            value={stat.value}
            // 2. Substitui o valueComplement padrão pelo seu sufixo estático
            valueComplement="das estações"
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderMediaPluviometrica(stat, darkMode, themeTokens, modoGraficoAtivo, regraPluviometrica) {
    const typeTokens = getFluidTypeTokens()
    const displayModel = getIndicatorDisplayModel(stat, dashboardMockViewModel.indicadoresMeta, regraPluviometrica)
    const graphic = renderMediaPluviometricaGraphic(stat, modoGraficoAtivo, darkMode, themeTokens, regraPluviometrica)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={displayModel.title}
            headerMeta={displayModel.headerMeta}
            value={stat.value}
            valueComplement={displayModel.valueComplement}
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderFocosCalorGraphic(modoGraficoAtivo, focosDetectados, darkMode, themeTokens, totalScale = FOCOS_ESCALA_TOTAL) {
    const total = Math.max(Number(totalScale) || 0, 1)
    const focos = Math.max(Number(focosDetectados) || 0, 0)
    const restante = Math.max(total - focos, 0)
    const percent = Math.max(0, Math.min((focos / total) * 100, 100))

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'focos',
                        value: focos,
                        color: themeTokens.activeBorder,
                        tooltip: `${formatIntegerPtBr(focos)} focos detectados`,
                    },
                    {
                        key: 'restante',
                        value: restante,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: `${formatIntegerPtBr(restante)} focos até a escala máxima`,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={percent}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={total}
            segments={[
                {
                    key: 'focos',
                    value: focos,
                    color: themeTokens.activeBorder,
                    tooltip: `${formatIntegerPtBr(focos)} focos detectados`,
                },
                {
                    key: 'restante',
                    value: restante,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: `${formatIntegerPtBr(restante)} focos até a escala máxima`,
                },
            ]}
        />
    )
}

function renderTemperaturaMediaGraphic(modoGraficoAtivo, temperatura, darkMode, themeTokens, totalScale = DEFAULT_TEMPERATURA_REFERENCIA_K) {
    const total = Math.max(Number(totalScale) || 0, 1)
    const tempAtual = Math.max(Number(temperatura) || 0, 0)
    const restante = Math.max(total - tempAtual, 0)
    const percent = Math.max(0, Math.min((tempAtual / total) * 100, 100))

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'tempAtual',
                        value: tempAtual,
                        color: themeTokens.activeBorder,
                        tooltip: `${formatPercentPtBr(tempAtual, 1)} K observados`,
                    },
                    {
                        key: 'restante',
                        value: restante,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: `${formatPercentPtBr(restante, 1)} K até o limite de referência`,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={percent}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={total}
            segments={[
                {
                    key: 'tempAtual',
                    value: tempAtual,
                    color: themeTokens.activeBorder,
                    tooltip: `${formatPercentPtBr(tempAtual, 1)} K observados`,
                },
                {
                    key: 'restante',
                    value: restante,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: `${formatPercentPtBr(restante, 1)} K até o limite de referência`,
                },
            ]}
        />
    )
}

function renderIntensidadeFocosGraphic(modoGraficoAtivo, intensidadeLabel, darkMode, themeTokens) {
    const label = String(intensidadeLabel || '').toLowerCase()
    const intensidadeScore = label.includes('alta') ? 90 : label.includes('media') ? 60 : 30
    const restante = Math.max(100 - intensidadeScore, 0)

    if (modoGraficoAtivo === 'pizza') {
        return (
            <MiniDonutChart
                segments={[
                    {
                        key: 'intensidade',
                        value: intensidadeScore,
                        color: themeTokens.activeBorder,
                        tooltip: `Intensidade atual: ${intensidadeLabel}`,
                    },
                    {
                        key: 'restante',
                        value: restante,
                        color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                        tooltip: `${restante}% restante da escala`,
                    },
                ]}
                darkMode={darkMode}
                centerPercent={intensidadeScore}
            />
        )
    }

    return (
        <StackedLinearChart
            darkMode={darkMode}
            total={100}
            segments={[
                {
                    key: 'intensidade',
                    value: intensidadeScore,
                    color: themeTokens.activeBorder,
                    tooltip: `Intensidade atual: ${intensidadeLabel}`,
                },
                {
                    key: 'restante',
                    value: restante,
                    color: darkMode ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.10)',
                    tooltip: `${restante}% restante da escala`,
                },
            ]}
        />
    )
}

function renderFocosCalorDetectados(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const displayModel = getIndicatorDisplayModel(stat, dashboardMockViewModel.indicadoresMeta)
    const maiorValorSemanal = getMaiorValorSemanalFocos()
    const escalaTotal = Math.max(maiorValorSemanal, 1)
    const focos = Number(stat.value) || 0
    const percent = Math.max(0, Math.min((focos / escalaTotal) * 100, 100))
    const graphic = renderFocosCalorGraphic(modoGraficoAtivo, focos, darkMode, themeTokens, escalaTotal)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={displayModel.title}
            headerMeta={displayModel.headerMeta}
            value={formatIntegerPtBr(focos)}
            valueComplement={`(${formatPercentPtBr(percent)}% da escala)`}
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderTemperaturaMedia(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const maiorTemperaturaSemanal = getMaiorTemperaturaSemanalKelvin()
    const escalaTotal = Math.max(maiorTemperaturaSemanal, 1)
    const tempAtual = Number(stat.value) || 0
    const graphic = renderTemperaturaMediaGraphic(modoGraficoAtivo, tempAtual, darkMode, themeTokens, escalaTotal)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={String(stat.title || '').toUpperCase()}
            headerMeta={`de ${formatKelvin(escalaTotal)}K`}
            value={formatPercentPtBr(tempAtual, 1)}
            valueComplement="temperatura observada"
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderRegionalMaisFocos(stat, darkMode, themeTokens, modoGraficoAtivo, totalFocosDetectados) {
    const typeTokens = getFluidTypeTokens()
    const totalAtual = Math.max(Number(totalFocosDetectados) || 0, 1)
    const focosRegional = extractFirstNumber(stat.value)
    const percent = Math.max(0, Math.min((focosRegional / totalAtual) * 100, 100))
    const graphic = renderFocosCalorGraphic(modoGraficoAtivo, focosRegional, darkMode, themeTokens, totalAtual)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={String(stat.title || '').toUpperCase()}
            headerMeta={`de ${formatIntegerPtBr(totalAtual)} focos`}
            value={formatIntegerPtBr(focosRegional)}
            valueComplement={`(${formatPercentPtBr(percent)}% da escala)`}
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderIntensidadeFocos(stat, darkMode, themeTokens, modoGraficoAtivo) {
    const typeTokens = getFluidTypeTokens()
    const graphic = renderIntensidadeFocosGraphic(modoGraficoAtivo, stat.value, darkMode, themeTokens)
    const hasSideGraphic = modoGraficoAtivo === 'pizza'
    const hasFooterGraphic = !hasSideGraphic

    return (
        <StandardKpiLayout
            title={String(stat.title || '').toUpperCase()}
            headerMeta="escala de 0 a 100"
            value={stat.value}
            valueComplement="nível atual"
            graphic={graphic}
            hasSideGraphic={hasSideGraphic}
            hasFooterGraphic={hasFooterGraphic}
            darkMode={darkMode}
            themeTokens={themeTokens}
            typeTokens={typeTokens}
        />
    )
}

function renderTextualCard(stat, darkMode, themeTokens) {
    const typeTokens = getFluidTypeTokens()
    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, height: '100%', minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: fonts.label, fontWeight: 'bold', fontSize: typeTokens.textualTitle, textTransform: 'uppercase', color: themeTokens.title }}>
                    {stat.title}
                </div>
                <div style={{ fontFamily: fonts.value, fontSize: typeTokens.valueMd, color: themeTokens.value }}>
                    {stat.value}
                </div>
            </div>
            <div style={{ fontSize: 20, flex: '0 0 auto' }}>{stat.icon}</div>
        </div>
    )
}

export default function IndicadoresSection({ cardStyle, cardBodyDark, darkMode, indicators = [], modosGraficosIndividuais = {}, regraPluviometrica = 'diario' }) {
    const visibleIndicators = indicators.filter((indicator) => indicator?.selected !== false)
    const totalFocosDetectadosAtual = extractFirstNumber(
        visibleIndicators.find((indicator) => indicator?.id === 'focos_calor_detectados')?.value
    )

    return (
        <Row gutter={[8, 8]} style={{ marginBottom: '8px', flex: '0 0 auto' }}>
            {visibleIndicators.map((stat, index) => {
                const themeAccent = accentColors[stat.themeKey] ?? accentColors.blue
                const accent = darkMode ? themeAccent.dark : themeAccent.light
                const themeTokens = getThemeTokens(darkMode, stat.themeKey)
                const indicatorKind = getIndicatorKind(stat)
                const modoGraficoAtivo = getIndicatorChartMode(stat.id, modosGraficosIndividuais)

                let content = renderTextualCard(stat, darkMode, themeTokens)

                if (indicatorKind === 'integridade-rede') {
                    content = renderIntegridadeRede(stat, darkMode, themeTokens, modoGraficoAtivo)
                } else if (indicatorKind === 'municipios-sem-chuva') {
                    content = renderMunicipiosSemChuva(stat, darkMode, themeTokens, modoGraficoAtivo)
                } else if (indicatorKind === 'estacoes-com-chuva') {
                    content = renderEstacoesComChuva(stat, darkMode, themeTokens, modoGraficoAtivo)
                } else if (indicatorKind === 'media-pluviometrica') {
                    content = renderMediaPluviometrica(stat, darkMode, themeTokens, modoGraficoAtivo, regraPluviometrica)
                } else if (indicatorKind === 'focos-calor-detectados') {
                    content = renderFocosCalorDetectados(stat, darkMode, themeTokens, modoGraficoAtivo)
                } else if (indicatorKind === 'temperatura-media') {
                    content = renderTemperaturaMedia(stat, darkMode, themeTokens, modoGraficoAtivo)
                } else if (indicatorKind === 'regional-mais-focos') {
                    content = renderRegionalMaisFocos(stat, darkMode, themeTokens, modoGraficoAtivo, totalFocosDetectadosAtual)
                } else if (indicatorKind === 'intensidade-focos') {
                    content = renderIntensidadeFocos(stat, darkMode, themeTokens, modoGraficoAtivo)
                }

                return (
                    <Col key={stat.id ?? index} span={6}>
                        <Card
                            style={{ textAlign: 'left', height: '86px', display: 'flex', flexDirection: 'column', ...cardStyle, borderColor: darkMode ? themeAccent.dark : themeAccent.light }}
                            bodyStyle={{ padding: '8px 10px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...cardBodyDark }}
                        >
                            {content}
                        </Card>
                    </Col>
                )
            })}
        </Row>
    )
}
