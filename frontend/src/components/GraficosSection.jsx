import React, { useMemo, useState } from 'react'
import Row from 'antd/es/row'
import Col from 'antd/es/col'
import Card from 'antd/es/card'
import Alert from 'antd/es/alert'
import Select from 'antd/es/select'
import Skeleton from 'antd/es/skeleton'
import Space from 'antd/es/space'
import Typography from 'antd/es/typography'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { accentColors } from '../theme/themeConfig'
import { getCartesianStyles, getLegendWrapperStyle, getRechartsTooltipProps } from './charts/rechartsConfig'

const { Text } = Typography

const AGRUPAMENTO_OPTIONS = [
    { value: '1 hour', label: '1 hora' },
    { value: '6 hours', label: '6 horas' },
    { value: '1 day', label: '1 dia' },
    { value: '7 days', label: '7 dias' },
]

function formatDateLabel(value) {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)

    return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

export default function GraficosSection({
    cardStyle,
    cardHeadStyle,
    cardBodyDark,
    darkMode,
    selectedStationId = null,
    telemetryData = [],
    loadingTelemetry = false,
    onAgrupamentoChange = null,
}) {
    const [agrupamento, setAgrupamento] = useState('1 day')
    const blueAccent = darkMode ? accentColors.blue.dark : accentColors.blue.light
    const orangeAccent = darkMode ? accentColors.orange.dark : accentColors.orange.light
    const cartesianStyles = getCartesianStyles(darkMode)
    const legendWrapperStyle = getLegendWrapperStyle(darkMode)
    const chuvaTooltipProps = getRechartsTooltipProps(darkMode, {
        cursorDark: 'rgba(140, 148, 166, 0.22)',
        cursorLight: 'rgba(120, 126, 140, 0.12)',
    })
    const focosTooltipProps = getRechartsTooltipProps(darkMode, {
        itemStyle: { color: '#FF7875' },
        cursorDark: 'rgba(140, 148, 166, 0.18)',
        cursorLight: 'rgba(120, 126, 140, 0.10)',
    })

    const chartData = useMemo(() => {
        if (!Array.isArray(telemetryData)) return []

        return telemetryData.map((item) => ({
            ...item,
            name: formatDateLabel(item?.timestamp),
            nivelM: Number(item?.nivelM) || 0,
            vazaoM3s: Number(item?.vazaoM3s) || 0,
            chuvaMm: Number(item?.chuvaMm) || 0,
        }))
    }, [telemetryData])

    const handleAgrupamentoChange = (value) => {
        setAgrupamento(value)
        if (selectedStationId && onAgrupamentoChange) {
            onAgrupamentoChange(value)
        }
    }

    const showEmptyState = !loadingTelemetry && selectedStationId && chartData.length === 0
    const showSelectStationHint = !loadingTelemetry && !selectedStationId

    return (
        <Row gutter={[8, 8]} style={{ flex: '2', minHeight: 0, overflow: 'hidden' }}>
            <Col span={24}>
                <Card
                    style={{ ...cardStyle, marginBottom: 8 }}
                    bodyStyle={{ ...cardBodyDark, padding: '8px 12px' }}
                    headStyle={cardHeadStyle}
                    title='Serie temporal da estacao selecionada'
                    extra={(
                        <Space>
                            <Text type={darkMode ? 'secondary' : undefined}>Agrupamento:</Text>
                            <Select
                                value={agrupamento}
                                style={{ minWidth: 120 }}
                                options={AGRUPAMENTO_OPTIONS}
                                onChange={handleAgrupamentoChange}
                                disabled={!selectedStationId || loadingTelemetry}
                                getPopupContainer={(trigger) => trigger.parentElement}
                            />
                        </Space>
                    )}
                >
                    {showSelectStationHint && (
                        <Alert
                            type='info'
                            showIcon
                            message='Selecione uma estacao no mapa para visualizar nivel, vazao e chuva ao longo do tempo.'
                        />
                    )}
                    {showEmptyState && (
                        <Alert
                            type='warning'
                            showIcon
                            message='Nao ha telemetria para os filtros atuais desta estacao.'
                        />
                    )}
                </Card>
            </Col>
            <Col span={12} style={{ height: '100%', display: 'flex' }}>
                <Card title="Média Pluviométrica Semanal" style={{ flex: 1, display: 'flex', flexDirection: 'column', ...cardStyle, borderColor: blueAccent }} bodyStyle={{ padding: 12, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: blueAccent }}>
                    <div style={{ flex: 1, minHeight: 0 }}>
                        <Skeleton active loading={loadingTelemetry} paragraph={{ rows: 6 }} title={false}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={chartData}
                                    margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke={cartesianStyles.gridStroke} />
                                    <XAxis dataKey="name" stroke={cartesianStyles.axisStroke} minTickGap={24} />
                                    <YAxis stroke={cartesianStyles.axisStroke} />
                                    <Tooltip {...chuvaTooltipProps} />
                                    <Legend wrapperStyle={legendWrapperStyle} />
                                    <Bar dataKey="chuvaMm" name='Chuva acumulada (mm)' fill="#1890ff" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Skeleton>
                    </div>
                </Card>
            </Col>
            <Col span={12} style={{ height: '100%', display: 'flex' }}>
                <Card title="Nível e Vazão da Estação" style={{ flex: 1, display: 'flex', flexDirection: 'column', ...cardStyle, borderColor: orangeAccent }} bodyStyle={{ padding: 12, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: orangeAccent }}>
                    <div style={{ flex: 1, minHeight: 0 }}>
                        <Skeleton active loading={loadingTelemetry} paragraph={{ rows: 6 }} title={false}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                    data={chartData}
                                    margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke={cartesianStyles.gridStroke} />
                                    <XAxis dataKey="name" stroke={cartesianStyles.axisStroke} minTickGap={24} />
                                    <YAxis yAxisId='nivel' stroke={cartesianStyles.axisStroke} />
                                    <YAxis yAxisId='vazao' orientation='right' stroke={cartesianStyles.axisStroke} />
                                    <Tooltip {...focosTooltipProps} />
                                    <Legend wrapperStyle={legendWrapperStyle} />
                                    <Line yAxisId='nivel' type='monotone' dataKey='nivelM' name='Nível médio (m)' stroke='#ff4d4f' strokeWidth={2} dot={false} />
                                    <Line yAxisId='vazao' type='monotone' dataKey='vazaoM3s' name='Vazão média (m3/s)' stroke='#faad14' strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </Skeleton>
                    </div>
                </Card>
            </Col>
        </Row>
    )
}
