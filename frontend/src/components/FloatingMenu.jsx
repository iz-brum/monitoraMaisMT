import React, { Suspense, lazy, useEffect, useState, useMemo, useRef } from 'react'
import Button from 'antd/es/button'
import Modal from 'antd/es/modal'
import Tabs from 'antd/es/tabs'
import Radio from 'antd/es/radio'
import Switch from 'antd/es/switch'
import Input from 'antd/es/input'
import Select from 'antd/es/select'
import Space from 'antd/es/space'
import List from 'antd/es/list'
import Card from 'antd/es/card'
import Form from 'antd/es/form'
import InputNumber from 'antd/es/input-number'
import Typography from 'antd/es/typography'
import Divider from 'antd/es/divider'
import Swal from 'sweetalert2'
import { CgMenuHotdog } from "react-icons/cg"
import { MdDarkMode, MdLightMode } from "react-icons/md"
import { FiGrid, FiList, FiLayout } from 'react-icons/fi'
import IndicatorsManager from './IndicatorsManager'
import { indicatorChartModeOptions, integridadeRedeDonutThresholds } from '../data/mockData'
import { DEFAULT_SCALES } from '../shared/constants/colorScales';

import '../App.css'

const ColorScaleEditor = lazy(() => import('./ColorScaleEditor'));

function fireOverlayAlert(options) {
    return Swal.fire({
        target: document.body,
        ...options,
        didOpen: (popup) => {
            const container = popup?.closest('.swal2-container')
            if (container) {
                container.style.zIndex = '2600'
            }

            options.didOpen?.(popup)
        },
    })
}

export default function FloatingMenu({
    darkMode,
    onThemeChange,
    modalVisible,
    onOpenModal,
    onCloseModal,
    indicators = [],
    onIndicatorsChange = () => { },
    modoGrafico = 'graficos-empilhados',
    onModoGraficoChange = () => { },
    modosGraficosIndividuais = {},
    modosGraficosIndividuaisSalvos = {},
    onModoGraficoIndicadorChange = () => { },
    onModoGraficoIndicadorPreviewChange = () => { },
    onModoGraficoIndicadorPreviewDiscard = () => { },
    regraPluviometrica = 'diario',
    onRegraPluviometricaChange = () => { },
    colorScales = null,
    onColorScalesChange = () => { }
}) {
    const managerRef = useRef();
    const [activeIndicatorConfigTab, setActiveIndicatorConfigTab] = useState('edit-kpis');
    // Sync global `dark-mode` class on <html> so HUD rendered in portals follows theme
    useEffect(() => {
        try {
            if (darkMode) document.documentElement.classList.add('dark-mode')
            else document.documentElement.classList.remove('dark-mode')
        } catch (e) {
            // ignore in non-browser env
        }
    }, [darkMode])
    const [indicatorsModalVisible, setIndicatorsModalVisible] = useState(false);
    const [indicatorsEditMode, setIndicatorsEditMode] = useState(false);
    const [colorScaleVisible, setColorScaleVisible] = useState(false);
    const [localColorScales, setLocalColorScales] = useState(colorScales || DEFAULT_SCALES);
    const [draftChartModes, setDraftChartModes] = useState(() => ({ ...modosGraficosIndividuaisSalvos }));
    const [limiteAvisoPercent, setLimiteAvisoPercent] = useState(integridadeRedeDonutThresholds.warningMin);
    const [limiteSucessoPercent, setLimiteSucessoPercent] = useState(integridadeRedeDonutThresholds.successMin);
    const [newKpiDraft, setNewKpiDraft] = useState({
        id: '',
        title: '',
        value: '',
        category: 'hydro',
    });

    useEffect(() => {
        if (colorScales) setLocalColorScales(colorScales);
    }, [colorScales]);

    useEffect(() => {
        if (indicatorsModalVisible) {
            setDraftChartModes({ ...modosGraficosIndividuaisSalvos });
        }
    }, [indicatorsModalVisible, modosGraficosIndividuaisSalvos]);

    const chartConfigIndicators = useMemo(
        () => indicators.filter((indicator) => indicatorChartModeOptions[indicator.id]),
        [indicators]
    )

    const hasChartModeChanges = useMemo(
        () => JSON.stringify(draftChartModes) !== JSON.stringify(modosGraficosIndividuaisSalvos),
        [draftChartModes, modosGraficosIndividuaisSalvos]
    )

    function getModalPopupContainer() {
        if (typeof document === 'undefined') return undefined
        return document.body
    }

    const selectPopupProps = {
        getPopupContainer: getModalPopupContainer,
        dropdownStyle: { zIndex: 2600 },
    }

    function applyDraftChartModes() {
        onModoGraficoIndicadorChange(draftChartModes)
    }

    function discardDraftChartModes() {
        setDraftChartModes({ ...modosGraficosIndividuaisSalvos })
        onModoGraficoIndicadorPreviewDiscard()
    }

    async function handleCloseIndicatorsModal() {
        if (indicatorsEditMode && managerRef.current?.hasChanges()) {
            const res = await fireOverlayAlert({
                title: 'Você está em modo de edição',
                text: 'Ainda existem alterações de ordem/visibilidade não aplicadas. Deseja sair e perder essas mudanças?',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sair mesmo assim',
                cancelButtonText: 'Cancelar'
            });
            if (!res.isConfirmed) return;
        }

        if (hasChartModeChanges) {
            const result = await fireOverlayAlert({
                title: 'Alterações de gráficos não salvas',
                text: 'O dashboard está mostrando uma pré-visualização. Deseja salvar essas mudanças antes de fechar?',
                icon: 'warning',
                showCancelButton: true,
                showDenyButton: true,
                confirmButtonText: 'Salvar',
                denyButtonText: 'Descartar',
                cancelButtonText: 'Continuar editando'
            })

            if (result.isConfirmed) {
                applyDraftChartModes()
            } else if (result.isDenied) {
                discardDraftChartModes()
            } else {
                return
            }
        }

        setIndicatorsModalVisible(false);
        setIndicatorsEditMode(false);
        setActiveIndicatorConfigTab('edit-kpis');
        onOpenModal();
    }

    function createSlug(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
    }

    function handleCreateKpi() {
        const safeTitle = String(newKpiDraft.title || '').trim()
        const safeValue = String(newKpiDraft.value || '').trim()
        const normalizedId = createSlug(newKpiDraft.id || safeTitle)

        if (!safeTitle || !safeValue || !normalizedId) {
            fireOverlayAlert({
                icon: 'warning',
                title: 'Campos obrigatórios',
                text: 'Preencha título, valor e um identificador válido para criar o KPI.',
            })
            return
        }

        const idExists = indicators.some((item) => String(item.id).toLowerCase() === normalizedId.toLowerCase())
        if (idExists) {
            fireOverlayAlert({
                icon: 'warning',
                title: 'ID já utilizado',
                text: `Já existe um KPI com o id "${normalizedId}". Escolha outro identificador.`,
            })
            return
        }

        const nextKpi = {
            id: normalizedId,
            title: safeTitle,
            value: safeValue,
            category: newKpiDraft.category,
            themeKey: newKpiDraft.category === 'fire' ? 'orange' : 'blue',
            selected: false,
        }

        onIndicatorsChange([...indicators, nextKpi])
        setNewKpiDraft({ id: '', title: '', value: '', category: 'hydro' })

        fireOverlayAlert({
            icon: 'success',
            title: 'KPI criado',
            text: `O KPI "${safeTitle}" foi criado e adicionado na lista de KPIs extras.`,
            timer: 1500,
            showConfirmButton: false,
        })
    }

    function renderCreateKpiConfigurator() {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 4px' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4, color: darkMode ? '#d8e6f5' : 'rgba(0,0,0,0.72)' }}>
                        Criar novo KPI
                    </span>
                    <span style={{ fontSize: 12, lineHeight: 1.5, color: darkMode ? '#9fb4ca' : 'rgba(0,0,0,0.55)' }}>
                        Adicione KPIs personalizados para acompanhar novos indicadores.
                    </span>
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                    <Input
                        placeholder="Título do KPI"
                        value={newKpiDraft.title}
                        onChange={(event) => setNewKpiDraft((prev) => ({ ...prev, title: event.target.value }))}
                    />
                    <Input
                        placeholder="Valor inicial (ex.: 12.5 ou N/A)"
                        value={newKpiDraft.value}
                        onChange={(event) => setNewKpiDraft((prev) => ({ ...prev, value: event.target.value }))}
                    />
                    <Input
                        placeholder="ID técnico (opcional, será gerado pelo título se vazio)"
                        value={newKpiDraft.id}
                        onChange={(event) => setNewKpiDraft((prev) => ({ ...prev, id: event.target.value }))}
                    />
                    <Select
                        value={newKpiDraft.category}
                        {...selectPopupProps}
                        onChange={(value) => setNewKpiDraft((prev) => ({ ...prev, category: value }))}
                        options={[
                            { value: 'hydro', label: 'Hidro' },
                            { value: 'fire', label: 'Fogo/Calor' },
                        ]}
                    />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                    <Button type="primary" onClick={handleCreateKpi}>
                        Criar KPI
                    </Button>
                </div>
            </div>
        )
    }

    function renderKpiRuleConfigurator() {
        return (
            <Space direction="vertical" size="middle" style={{ width: '100%', paddingTop: 8 }}>
                <Typography.Title level={5} style={{ margin: 0 }}>
                    Regras de KPI
                </Typography.Title>
                <Typography.Text type="secondary">
                    Defina regras e limites usados nos cálculos dos indicadores.
                </Typography.Text>

                <Card size="small">
                    <Form layout="vertical">
                        <Form.Item label="Regra de Referência Pluviométrica" style={{ marginBottom: 16 }}>
                            <Radio.Group
                                optionType="button"
                                buttonStyle="solid"
                                value={regraPluviometrica}
                                onChange={(event) => onRegraPluviometricaChange(event.target.value)}
                            >
                                <Radio.Button value="diario">Limite Diário (50mm)</Radio.Button>
                                <Radio.Button value="72h">Acumulado 72h (100mm)</Radio.Button>
                            </Radio.Group>
                        </Form.Item>

                        <Form.Item label="Limite de Aviso" style={{ marginBottom: 12 }}>
                            <InputNumber
                                min={0}
                                max={100}
                                value={limiteAvisoPercent}
                                onChange={(value) => setLimiteAvisoPercent(Number(value) || 0)}
                                addonAfter="%"
                                style={{ width: 180 }}
                            />
                        </Form.Item>

                        <Form.Item label="Limite de Sucesso" style={{ marginBottom: 0 }}>
                            <InputNumber
                                min={0}
                                max={100}
                                value={limiteSucessoPercent}
                                onChange={(value) => setLimiteSucessoPercent(Number(value) || 0)}
                                addonAfter="%"
                                style={{ width: 180 }}
                            />
                        </Form.Item>
                    </Form>
                </Card>
            </Space>
        )
    }

    function renderChartModeConfigurator() {
        return (
            <Space direction="vertical" size="middle" style={{ width: '100%', paddingTop: 8 }}>
                <Typography.Title level={5} style={{ margin: 0 }}>
                    Tipos de gráficos
                </Typography.Title>
                <Typography.Text type="secondary">
                    Configure o visual dos KPIs ativos com pré-visualização em tempo real.
                </Typography.Text>

                {chartConfigIndicators.length === 0 ? (
                    <Card size="small">
                        <Typography.Text type="secondary">
                            Nenhum KPI ativo possui mais de um tipo de visual disponível.
                        </Typography.Text>
                    </Card>
                ) : (
                    <List
                        bordered
                        dataSource={chartConfigIndicators}
                        renderItem={(indicator) => {
                            const options = indicatorChartModeOptions[indicator.id] || []
                            const currentValue = draftChartModes[indicator.id] ?? options[0]?.key
                            const firstOption = options[0]?.key

                            return (
                                <List.Item
                                    key={indicator.id}
                                    actions={[
                                        <Space key="controls" align="center">
                                            <Select
                                                value={currentValue}
                                                {...selectPopupProps}
                                                style={{ width: 160 }}
                                                options={options.map((option) => ({ value: option.key, label: option.label }))}
                                                onChange={(nextMode) => {
                                                    const nextDraft = {
                                                        ...draftChartModes,
                                                        [indicator.id]: nextMode,
                                                    }
                                                    setDraftChartModes(nextDraft)
                                                    onModoGraficoIndicadorPreviewChange(nextDraft)
                                                }}
                                            />
                                        </Space>,
                                    ]}
                                >
                                    <List.Item.Meta
                                        title={indicator.title}
                                        description="Escolha como este card deve representar os dados."
                                    />
                                </List.Item>
                            )
                        }}
                    />
                )}

                <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
                    <Button type="primary" onClick={() => applyDraftChartModes()} disabled={!hasChartModeChanges}>
                        Salvar tipos de gráficos
                    </Button>
                </Space>
            </Space>
        )
    }

    return (
        <>
            <Button
                type="primary"
                style={{
                    position: 'fixed',
                    bottom: 16,
                    left: 16,
                    zIndex: 500,
                    borderRadius: '50%',
                    width: 34,
                    height: 34,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    transition: 'transform 0.2s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.2)' }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)' }}
                onClick={onOpenModal}
                aria-label="Botão flutuante"
                title="Menu de opções"
            >
                <CgMenuHotdog style={{ fontSize: 22, width: 22, height: 22, flexShrink: 0 }} />
            </Button>

            <Modal
                open={modalVisible}
                onCancel={onCloseModal}
                footer={null}
                title="Opções"
                zIndex={2200}
                style={{ top: '20%' }} // Adjusted to move modal closer to the center
                motion={{ motionName: 'fm-modal-motion', motionDeadline: 500 }}
                transitionName="fm-modal-motion"
                maskTransitionName="fm-modal-motion-mask"
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                    <MdLightMode style={{ fontSize: 20, color: darkMode ? '#a0a0b0' : '#faad14' }} />
                    <Switch checked={darkMode} onChange={onThemeChange} />
                    <MdDarkMode style={{ fontSize: 20, color: darkMode ? '#1890ff' : '#a0a0b0' }} />
                    <span style={{ marginLeft: 8 }}>{darkMode ? 'Modo Escuro' : 'Modo Claro'}</span>
                </div>

                <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12 }}>
                    <button
                        className="ind-btn"
                        onClick={() => {
                            setIndicatorsModalVisible(true);
                            onCloseModal();
                        }}
                        title="Configurar KPIs"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            borderRadius: '8px',
                            backgroundColor: darkMode ? '#1e90ff' : '#87cefa',
                            color: darkMode ? '#fff' : '#000',
                            fontWeight: 'bold',
                            fontSize: '14px',
                            border: 'none',
                            cursor: 'pointer',
                            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
                        }}
                    >
                        <FiGrid style={{ fontSize: 18 }} /> Configurar KPIs
                    </button>

                    <button
                        className="ind-btn"
                        onClick={() => {
                            setColorScaleVisible(true);
                            onCloseModal();
                        }}
                        title="Editar Escalas de Cores"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            borderRadius: '8px',
                            backgroundColor: darkMode ? '#722ed1' : '#d3adf7',
                            color: darkMode ? '#fff' : '#000',
                            fontWeight: 'bold',
                            fontSize: '14px',
                            border: 'none',
                            cursor: 'pointer',
                            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
                        }}
                    >
                        <FiGrid style={{ fontSize: 18 }} /> Editar Escalas de Cores
                    </button>

                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        padding: '8px 0',
                        marginTop: 8,
                        borderTop: darkMode ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)'
                    }}>
                        <span style={{
                            fontSize: 11,
                            fontWeight: 600,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            color: darkMode ? '#a0b8d0' : 'rgba(0,0,0,0.45)'
                        }}>
                            Layout de Exibição
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                            {[
                                { key: 'tabela', label: 'Tabela', Icon: FiList },
                                { key: 'graficos-empilhados', label: 'Gráficos', Icon: FiGrid },
                                { key: 'graficos-abas', label: 'Individual', Icon: FiLayout }
                            ].map(op => (
                                <button
                                    key={op.key}
                                    onClick={() => onModoGraficoChange(op.key)}
                                    title={
                                        op.key === 'tabela' ? 'Visualizar em Tabela' :
                                            op.key === 'graficos-empilhados' ? 'Ver Todos os Gráficos' :
                                                'Ver Gráfico Individual'
                                    }
                                    style={{
                                        flex: 1,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 2,
                                        padding: '8px 6px 6px',
                                        fontSize: 10,
                                        fontWeight: modoGrafico === op.key ? 600 : 400,
                                        border: modoGrafico === op.key
                                            ? '1px solid #1890ff'
                                            : (darkMode ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)'),
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        background: modoGrafico === op.key
                                            ? (darkMode ? 'rgba(24,144,255,0.15)' : 'rgba(24,144,255,0.08)')
                                            : 'transparent',
                                        color: modoGrafico === op.key
                                            ? '#1890ff'
                                            : (darkMode ? '#a0b8d0' : 'rgba(0,0,0,0.55)'),
                                        transition: 'all 0.15s ease',
                                        minWidth: 70
                                    }}
                                >
                                    <op.Icon style={{ fontSize: 16, color: 'currentColor' }} />
                                    {op.label}
                                </button>
                            ))}
                        </div>
                    </div>

                </div>
            </Modal>

            <Modal
                open={indicatorsModalVisible}
                onCancel={handleCloseIndicatorsModal}
                footer={null}
                title="Gerenciar Indicadores"
                zIndex={2200}
                width={1240}
                style={{ top: '20%' }} // Adjusted to move modal closer to the center
                motion={{ motionName: 'fm-modal-motion', motionDeadline: 500 }}
                transitionName="fm-modal-motion"
                maskTransitionName="fm-modal-motion-mask"
            >
                <Tabs
                    activeKey={activeIndicatorConfigTab}
                    onChange={setActiveIndicatorConfigTab}
                    items={[
                        {
                            key: 'create-kpi',
                            label: 'Criar KPI',
                            children: renderCreateKpiConfigurator(),
                        },
                        {
                            key: 'edit-kpis',
                            label: 'Editar KPIs',
                            children: (
                                <IndicatorsManager
                                    ref={managerRef}
                                    indicators={indicators}
                                    editMode={indicatorsEditMode}
                                    setEditMode={setIndicatorsEditMode}
                                    regraPluviometrica={regraPluviometrica}
                                    onChange={(it) => {
                                        onIndicatorsChange(it);
                                        setIndicatorsModalVisible(false);
                                        setIndicatorsEditMode(false);
                                        setActiveIndicatorConfigTab('edit-kpis');
                                        onOpenModal();
                                    }}
                                    darkMode={darkMode}
                                />
                            ),
                        },
                        {
                            key: 'chart-types',
                            label: 'Tipos de Gráficos',
                            children: renderChartModeConfigurator(),
                        },
                        {
                            key: 'kpi-rules',
                            label: 'Regras KPI',
                            children: renderKpiRuleConfigurator(),
                        },
                    ]}
                />
            </Modal>

            <Suspense fallback={null}>
                {colorScaleVisible && (
                    <ColorScaleEditor
                        open={colorScaleVisible}
                        onClose={() => {
                            setColorScaleVisible(false);
                            onOpenModal();
                        }}
                        scales={localColorScales}
                        onSave={(scales) => {
                            setLocalColorScales(scales);
                            onColorScalesChange(scales);
                        }}
                        darkMode={darkMode}
                    />
                )}
            </Suspense>
        </>
    )
}
