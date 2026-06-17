import React, { useState } from 'react'
import Card from 'antd/es/card'
import Collapse from 'antd/es/collapse'
import List from 'antd/es/list'
import Row from 'antd/es/row'
import Col from 'antd/es/col'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { BsCloudRainFill, BsFire, BsListUl } from 'react-icons/bs'
import MapComponent from './MapComponent'
import {
    dashboardMockViewModel,
} from '../data/mockData'
import { darkColors, accentColors, fonts } from '../theme/themeConfig'
import { getRechartsTooltipProps } from './charts/rechartsConfig'

// KPIs por seção temática
const { chuva: chuvaKpis, focos: focosKpis } = dashboardMockViewModel.mobileKpiSections
const {
    mediaPorMunicipioHoje,
    focosDeCalorPorMunicipioHoje,
    chuvaSemanal,
    focosCalorSemanal,
} = dashboardMockViewModel.series

export default function MobileLayout({ cardStyle, cardHeadStyle, cardBodyDark, darkMode }) {
    const blue = darkMode ? accentColors.blue.dark : accentColors.blue.light
    const red = darkMode ? accentColors.orange.dark : accentColors.orange.light
    const mobileTooltipProps = getRechartsTooltipProps(darkMode, {
        contentStyle: darkMode
            ? { background: darkColors.cardHead, border: `1px solid ${darkColors.border}`, color: darkColors.text }
            : {},
    })

    const sectionCard = {
        ...cardStyle,
        marginBottom: 8,
    }

    const kpiStyle = {
        ...cardStyle,
        marginBottom: 0,
    }

    const collapseStyle = darkMode ? {
        background: darkColors.card,
        border: 'none',
        color: darkColors.text,
    } : {}

    return (
        <div className={`mobile-layout${darkMode ? ' dark-mode' : ''}`} style={{ padding: 8, overflowY: 'auto', height: '100vh', background: darkMode ? darkColors.bg : '#f0f2f5' }}>

            {/* ═══ SEÇÃO AZUL: DADOS PLUVIOMÉTRICOS 🌧️ ═══ */}
            <div className="mobile-section mobile-section-blue" style={{ marginBottom: 12, padding: 0 }}>
                <div style={{ padding: '8px 12px', fontWeight: 700, fontSize: 17, color: blue, letterSpacing: 0.5, textAlign: 'center', marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <BsCloudRainFill size={20} /> Dados Pluviométricos
                </div>

                {/* KPIs de chuva */}
                <Row gutter={[8, 8]} style={{ padding: '0 8px 8px' }}>
                    {chuvaKpis.map((stat, i) => (
                        <Col key={i} span={12}>
                            <Card style={{ ...kpiStyle, borderColor: blue, height: '100%' }} bodyStyle={{ padding: 10, height: 80, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...cardBodyDark }}>
                                <div style={{ fontFamily: fonts.label, fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: darkMode ? darkColors.textSecondary : '#666', lineHeight: 1.3 }}>{stat.title}</div>
                                <div style={{ fontFamily: fonts.value, fontSize: 17, fontWeight: 600, color: darkMode ? darkColors.text : '#222' }}>{stat.value}</div>
                            </Card>
                        </Col>
                    ))}
                </Row>

                {/* Gráfico semanal de chuva */}
                <Card style={{ ...sectionCard, margin: '0 8px 8px', borderColor: blue }} bodyStyle={{ padding: 8, ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: blue, fontSize: 13, padding: '6px 12px' }} title="Média Pluviométrica Semanal">
                    <div style={{ width: '100%', height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart layout="vertical" data={chuvaSemanal} margin={{ top: 5, right: 15, left: 5, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? darkColors.border : '#ccc'} />
                                <YAxis dataKey="name" type="category" stroke={darkMode ? darkColors.textSecondary : '#666'} tick={{ fontSize: 11 }} width={40} />
                                <XAxis type="number" stroke={darkMode ? darkColors.textSecondary : '#666'} tick={{ fontSize: 11 }} />
                                <Tooltip {...mobileTooltipProps} />
                                <Bar dataKey="value" fill={blue} radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                {/* Lista colapsável de municípios */}
                <div style={{ padding: '0 8px 8px' }}>
                    <Collapse
                        style={{ ...collapseStyle, border: `1px solid ${blue}`, borderRadius: 8 }}
                        items={[{
                            key: 'chuva-municipios',
                            label: <span style={{ fontWeight: 600, color: darkMode ? darkColors.text : '#222', display: 'flex', alignItems: 'center', gap: 6 }}><BsListUl size={16} /> Média pluv. por município ({mediaPorMunicipioHoje.length})</span>,
                            children: (
                                <List
                                    size="small"
                                    dataSource={mediaPorMunicipioHoje}
                                    renderItem={(item) => (
                                        <List.Item style={{ padding: '6px 0' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', color: darkMode ? darkColors.text : undefined }}>
                                                <span>{item.name}</span>
                                                <span style={{ fontFamily: fonts.value, fontWeight: 600, color: darkMode ? darkColors.text : '#222' }}>{item.value}</span>
                                            </div>
                                        </List.Item>
                                    )}
                                />
                            ),
                        }]}
                    />
                </div>
            </div>

            {/* ═══ SEÇÃO CENTRAL: MAPA INTERATIVO 🗺️ ═══ */}
            <Card
                title="🗺️ Mapa Interativo"
                style={{ ...sectionCard, marginBottom: 12 }}
                bodyStyle={{ padding: 0, height: 450, minHeight: 200 }}
                headStyle={{ ...cardHeadStyle, fontSize: 13, padding: '6px 12px' }}
            >
                <MapComponent />
            </Card>

            {/* ═══ SEÇÃO VERMELHA: MONITORAMENTO DE QUEIMADAS 🔥 ═══ */}
            <div className="mobile-section mobile-section-red" style={{ marginBottom: 12, padding: 0 }}>
                <div style={{ padding: '8px 12px', fontWeight: 700, fontSize: 17, color: red, letterSpacing: 0.5, textAlign: 'center', marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    <BsFire size={20} /> Dados de Queimadas
                </div>

                {/* KPIs de focos */}
                <Row gutter={[8, 8]} style={{ padding: '0 8px 8px' }}>
                    {focosKpis.map((stat, i) => (
                        <Col key={i} span={12}>
                            <Card style={{ ...kpiStyle, borderColor: red, height: '100%' }} bodyStyle={{ padding: 10, height: 80, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', ...cardBodyDark }}>
                                <div style={{ fontFamily: fonts.label, fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: darkMode ? darkColors.textSecondary : '#666', lineHeight: 1.3 }}>{stat.title}</div>
                                <div style={{ fontFamily: fonts.value, fontSize: 17, fontWeight: 600, color: darkMode ? darkColors.text : '#222' }}>{stat.value}</div>
                            </Card>
                        </Col>
                    ))}
                </Row>

                {/* Gráfico semanal de focos */}
                <Card style={{ ...sectionCard, margin: '0 8px 8px', borderColor: red }} bodyStyle={{ padding: 8, ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: red, fontSize: 13, padding: '6px 12px' }} title="Total de Focos de Calor Semanal">
                    <div style={{ width: '100%', height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart layout="vertical" data={focosCalorSemanal} margin={{ top: 5, right: 15, left: 5, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? darkColors.border : '#ccc'} />
                                <YAxis dataKey="name" type="category" stroke={darkMode ? darkColors.textSecondary : '#666'} tick={{ fontSize: 11 }} width={40} />
                                <XAxis type="number" stroke={darkMode ? darkColors.textSecondary : '#666'} tick={{ fontSize: 11 }} />
                                <Tooltip {...mobileTooltipProps} />
                                <Bar dataKey="value" fill={red} radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                {/* Lista colapsável de focos */}
                <div style={{ padding: '0 8px 8px' }}>
                    <Collapse
                        style={{ ...collapseStyle, border: `1px solid ${red}`, borderRadius: 8 }}
                        items={[{
                            key: 'focos-municipios',
                            label: <span style={{ fontWeight: 600, color: darkMode ? darkColors.text : '#222', display: 'flex', alignItems: 'center', gap: 6 }}><BsListUl size={16} /> Focos de calor por município ({focosDeCalorPorMunicipioHoje.length})</span>,
                            children: (
                                <List
                                    size="small"
                                    dataSource={focosDeCalorPorMunicipioHoje}
                                    renderItem={(item) => (
                                        <List.Item style={{ padding: '6px 0' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', color: darkMode ? darkColors.text : undefined }}>
                                                <span>{item.name}</span>
                                                <span style={{ fontFamily: fonts.value, fontWeight: 600, color: darkMode ? darkColors.text : '#222' }}>{item.value}</span>
                                            </div>
                                        </List.Item>
                                    )}
                                />
                            ),
                        }]}
                    />
                </div>
            </div>

            {/* Espaço extra para não ficar colado no bottom */}
            <div style={{ height: 60 }} />
        </div>
    )
}
