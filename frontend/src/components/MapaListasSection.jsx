import React from 'react'
import Row from 'antd/es/row'
import Col from 'antd/es/col'
import Card from 'antd/es/card'
import List from 'antd/es/list'
import MapComponent from './MapComponent'
import { dashboardMockViewModel } from '../data/mockData'
import { accentColors, fonts } from '../theme/themeConfig'
import { normalizeName } from '../services/geoService'

const { mediaPorMunicipioHoje, focosDeCalorPorMunicipioHoje } = dashboardMockViewModel.series

export default function MapaListasSection({ cardStyle, cardHeadStyle, cardBodyDark, darkMode, selectedHighlights = [], onHighlightAdd, onHighlightRemove, stations = [], onLeafletMapReady = null, onStationClick = null, colorScales = null }) {
    const blueAccent = darkMode ? accentColors.blue.dark : accentColors.blue.light
    const orangeAccent = darkMode ? accentColors.orange.dark : accentColors.orange.light

    // Verifica se a cidade/tipo está destacada
    const isSelected = (name, type) => selectedHighlights.some(sel => normalizeName(sel.city) === normalizeName(name) && sel.type === type)

    // Estilo do item destacado
    const itemSelectedStyle = (name, type) => {
        if (!isSelected(name, type)) return {}
        const isHidro = type === 'hidro';
        const bg = isHidro
            ? (darkMode ? 'rgba(43,145,202,0.13)' : 'rgba(38,47,122,0.13)')
            : (darkMode ? 'rgba(255,85,85,0.13)' : 'rgba(211,4,4,0.13)');
        const border = isHidro
            ? (darkMode ? accentColors.blue.dark : accentColors.blue.light)
            : (darkMode ? accentColors.orange.dark : accentColors.orange.light);
        return {
            background: bg,
            borderLeft: `3px solid ${border}`,
            borderRadius: 4,
            padding: '2px 8px',
            transition: 'all 0.2s ease',
        }
    }

    // Handler de clique esquerdo: alterna destaque
    const handleLeftClick = (name, type) => {
        if (isSelected(name, type)) {
            onHighlightRemove?.({ city: name, type })
        } else {
            onHighlightAdd?.({ city: name, type })
        }
    }
    // Handler de clique direito: remove destaque se existir
    const handleRightClick = (e, name, type) => {
        e.preventDefault()
        if (isSelected(name, type)) {
            onHighlightRemove?.({ city: name, type })
        }
    }

    return (
        <Row gutter={[8, 8]} style={{ marginBottom: '8px', flex: '3', minHeight: 0, overflow: 'hidden', height: '100%' }}>
            <Col span={6} style={{ height: '100%', display: 'flex' }}>
                <Card title="Média Pluv. por Município Hoje" style={{ height: '100%', display: 'flex', flexDirection: 'column', flex: 1, ...cardStyle, borderColor: blueAccent }} bodyStyle={{ padding: '0 10px', flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: blueAccent }}>
                    <List
                        style={{ flex: 1, display: 'flex', flexDirection: 'column' }}
                        dataSource={mediaPorMunicipioHoje}
                        renderItem={(item, index) => (
                            <List.Item
                                style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '0 12px', cursor: 'pointer' }}
                                onClick={() => handleLeftClick(item.name, 'hidro')}
                                onContextMenu={e => handleRightClick(e, item.name, 'hidro')}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontFamily: fonts.label, ...itemSelectedStyle(item.name, 'hidro') }}>
                                    <span><span style={{ color: '#aaa', fontSize: 11, marginRight: 6 }}>{index + 1}.</span>{item.name}</span>
                                    <span style={{ fontFamily: fonts.value }}>{item.value}</span>
                                </div>
                            </List.Item>
                        )}
                    />
                </Card>
            </Col>
            <Col span={12} style={{ height: '100%', display: 'flex' }}>
                <Card title="Mapa Interativo" style={{ height: '100%', display: 'flex', flexDirection: 'column', flex: 1, ...cardStyle }} bodyStyle={{ flex: 1, padding: 0, minHeight: 0 }} headStyle={cardHeadStyle}>
                    <MapComponent
                        highlights={selectedHighlights}
                        stations={stations}
                        darkMode={darkMode}
                        onHighlightRemove={onHighlightRemove}
                        onMapReady={onLeafletMapReady}
                        onStationClick={onStationClick}
                        colorScales={colorScales}
                    />
                </Card>
            </Col>
            <Col span={6} style={{ height: '100%', display: 'flex' }}>
                <Card title="Focos de Calor por Município Hoje" style={{ height: '100%', display: 'flex', flexDirection: 'column', flex: 1, ...cardStyle, borderColor: orangeAccent }} bodyStyle={{ padding: '0 10px', flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', ...cardBodyDark }} headStyle={{ ...cardHeadStyle, borderBottomColor: orangeAccent }}>
                    <List
                        style={{ flex: 1, display: 'flex', flexDirection: 'column' }}
                        dataSource={focosDeCalorPorMunicipioHoje}
                        renderItem={(item, index) => (
                            <List.Item
                                style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '0 12px', cursor: 'pointer' }}
                                onClick={() => handleLeftClick(item.name, 'focos')}
                                onContextMenu={e => handleRightClick(e, item.name, 'focos')}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontFamily: fonts.label, ...itemSelectedStyle(item.name, 'focos') }}>
                                    <span><span style={{ color: '#aaa', fontSize: 11, marginRight: 6 }}>{index + 1}.</span>{item.name}</span>
                                    <span style={{ fontFamily: fonts.value }}>{item.value}</span>
                                </div>
                            </List.Item>
                        )}
                    />
                </Card>
            </Col>
        </Row>
    )
}
