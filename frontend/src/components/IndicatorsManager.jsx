import React, { useState, useEffect, useRef } from 'react';
import Swal from 'sweetalert2';
import Button from 'antd/es/button';
import Card from 'antd/es/card';
import Row from 'antd/es/row';
import Col from 'antd/es/col';
import Space from 'antd/es/space';
import Typography from 'antd/es/typography';
import Divider from 'antd/es/divider';
import Empty from 'antd/es/empty';
import theme from 'antd/es/theme';
import { FiEdit2, FiSave, FiGrid } from 'react-icons/fi';
import { fonts } from '../theme/themeConfig';
import { createGenericIndicators, getIndicatorDisplayModel } from '../data/mockData';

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

const IndicatorsManager = React.forwardRef(function IndicatorsManager({ indicators, onChange, darkMode, editMode, setEditMode, regraPluviometrica = 'diario' }, ref) {
    const { token } = theme.useToken();
    const [items, setItems] = useState(() => {
        const usedIndicators = indicators.map((it, idx) => ({ ...it, _idx: idx, selected: it.selected ?? true }));
        const unusedIndicators = createGenericIndicators();
        return [...usedIndicators, ...unusedIndicators];
    });
    const originalRef = useRef(items);

    const hasChanges = () => JSON.stringify(items) !== JSON.stringify(originalRef.current);

    React.useImperativeHandle(ref, () => ({ hasChanges }));

    useEffect(() => {
        const usedIndicators = indicators.map((it, idx) => ({ ...it, _idx: idx, selected: it.selected ?? true }));
        const unusedIndicators = createGenericIndicators();
        const nextItems = [...usedIndicators, ...unusedIndicators];
        setItems(nextItems);
        originalRef.current = nextItems;
    }, [indicators]);

    function getCategoryCardStyle(category) {
        if (category === 'hydro') {
            return {
                background: darkMode ? 'rgba(30, 58, 95, 0.4)' : '#e6f7ff',
                borderColor: darkMode ? 'rgba(125, 184, 255, 0.32)' : 'rgba(24, 144, 255, 0.25)',
            };
        }

        return {
            background: darkMode ? 'rgba(95, 30, 30, 0.4)' : '#fff2e8',
            borderColor: darkMode ? 'rgba(255, 170, 128, 0.32)' : 'rgba(250, 140, 22, 0.28)',
        };
    }

    function renderIndicatorCard(it, isSelectedList = true) {
        const categoryStyle = getCategoryCardStyle(it.category);
        const displayModel = getIndicatorDisplayModel(it, undefined, regraPluviometrica);
        const valueText = String(it.value ?? '');
        const valueFontSize = valueText.length > 10 ? 14 : 26;
        const cardStyle = {
            borderRadius: token.borderRadiusLG,
            borderStyle: editMode ? 'dashed' : 'solid',
            borderColor: editMode ? token.colorPrimary : categoryStyle.borderColor,
            background: categoryStyle.background,
            cursor: editMode ? 'grab' : 'default',
            height: 86,
        };

        return (
            <Card
                key={`${isSelectedList ? 'selected' : 'unused'}-${it.id}`}
                size="small"
                style={cardStyle}
                bodyStyle={{ padding: '8px 10px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                draggable={editMode}
                onDragStart={(e) => { if (editMode) onDragStart(e, it.id); }}
                onDragOver={(e) => { if (editMode) onDragOver(e); }}
                onDrop={(e) => { if (editMode) onDrop(e, it.id); }}
            >
                <Space direction="vertical" size={4} style={{ width: '100%', minWidth: 0 }}>
                    <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Typography.Text
                            strong
                            style={{
                                fontFamily: fonts.label,
                                textTransform: 'uppercase',
                                fontSize: 10.5,
                                lineHeight: 1.1,
                                color: darkMode ? 'rgba(255,255,255,0.95)' : 'rgba(15,23,42,0.92)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                            }}
                        >
                            {displayModel.title}
                        </Typography.Text>
                        {displayModel.headerMeta ? (
                            <Typography.Text
                                type="secondary"
                                style={{
                                    fontFamily: fonts.label,
                                    fontSize: 10,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '45%',
                                }}
                            >
                                {displayModel.headerMeta}
                            </Typography.Text>
                        ) : null}
                    </Space>

                    <Space align="baseline" size={6} style={{ width: '100%' }}>
                        <Typography.Text
                            style={{
                                fontFamily: fonts.value,
                                fontSize: valueFontSize,
                                lineHeight: 1,
                                color: darkMode ? '#ffffff' : 'rgba(15,23,42,0.96)',
                            }}
                        >
                            {valueText}
                        </Typography.Text>
                        {displayModel.valueComplement ? (
                            <Typography.Text
                                type="secondary"
                                style={{
                                    fontFamily: fonts.label,
                                    fontSize: 10.5,
                                    lineHeight: 1.1,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '58%',
                                }}
                            >
                                {displayModel.valueComplement}
                            </Typography.Text>
                        ) : null}
                    </Space>
                </Space>
            </Card>
        );
    }

    function onDragStart(e, dragId) {
        e.dataTransfer.setData('text/plain', dragId);
        e.dataTransfer.effectAllowed = 'move';
    }

    function onDragOver(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }

    function onDrop(e, targetId) {
        e.preventDefault();
        const dragId = e.dataTransfer.getData('text/plain');
        if (!dragId) return;
        if (dragId === targetId) return;
        setItems(prev => {
            const used = prev.filter(i => i.selected);
            const unused = prev.filter(i => !i.selected);
            const dragItem = prev.find(i => String(i.id) === String(dragId));
            const targetItem = prev.find(i => String(i.id) === String(targetId));
            if (!dragItem || !targetItem) return prev;
            if (dragItem.category !== targetItem.category) return prev;

            const rebuild = (newUsed, newUnused) => [...newUsed, ...newUnused];

            const isDragUsed = dragItem.selected;
            const isTargetUsed = targetItem.selected;

            if (isDragUsed && isTargetUsed) {
                const u = [...used];
                const di = u.findIndex(i => i.id === dragItem.id);
                const ti = u.findIndex(i => i.id === targetItem.id);
                if (di === -1 || ti === -1) return prev;
                [u[di], u[ti]] = [u[ti], u[di]];
                return rebuild(u, unused);
            }
            if (!isDragUsed && !isTargetUsed) {
                const u = [...unused];
                const di = u.findIndex(i => i.id === dragItem.id);
                const ti = u.findIndex(i => i.id === targetItem.id);
                if (di === -1 || ti === -1) return prev;
                [u[di], u[ti]] = [u[ti], u[di]];
                return rebuild(used, u);
            }

            if (!isDragUsed && isTargetUsed) {
                const newUsed = [...used];
                const ti = newUsed.findIndex(i => i.id === targetItem.id);
                newUsed[ti] = { ...dragItem, selected: true };
                const newUnused = unused.filter(i => i.id !== dragItem.id);
                newUnused.push({ ...targetItem, selected: false });
                return rebuild(newUsed, newUnused);
            }
            if (isDragUsed && !isTargetUsed) {
                const newUsed = [...used];
                const di = newUsed.findIndex(i => i.id === dragItem.id);
                newUsed[di] = { ...targetItem, selected: true };
                const newUnused = [...unused.filter(i => i.id !== targetItem.id)];
                newUnused.push({ ...dragItem, selected: false });
                return rebuild(newUsed, newUnused);
            }

            return prev;
        });
    }

    async function applyChanges() {
        if (!hasChanges()) {
            await fireOverlayAlert({
                title: 'Nenhuma alteração',
                text: 'Não há mudanças para aplicar.',
                icon: 'info'
            });
            return;
        }
        const confirm = await fireOverlayAlert({
            title: 'Aplicar alterações?',
            text: 'Deseja salvar as mudanças feitas nos indicadores?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sim, aplicar',
            cancelButtonText: 'Cancelar'
        });
        if (!confirm.isConfirmed) return;
        const result = items.filter(i => i.selected).map(({ _idx, ...rest }) => rest);
        onChange(result);
        originalRef.current = items;
    }

    const selectedItems = items.filter(i => i.selected);
    const unusedItems = items.filter(i => !i.selected);

    return (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Button type={editMode ? 'default' : 'primary'} icon={editMode ? <FiSave /> : <FiEdit2 />} onClick={async () => {
                    if (editMode) {
                        if (hasChanges()) {
                            const res = await fireOverlayAlert({
                                title: 'Alterações não aplicadas',
                                text: 'Você fez modificações que não foram aplicadas. Deseja abandonar essas mudanças?',
                                icon: 'warning',
                                showCancelButton: true,
                                confirmButtonText: 'Descartar',
                                cancelButtonText: 'Cancelar'
                            });
                            if (!res.isConfirmed) return;
                            setItems(originalRef.current);
                        }
                        setEditMode(false);
                    } else {
                        setEditMode(true);
                    }
                }}>
                    {editMode ? 'Cancelar Edição' : 'Editar KPIs'}
                </Button>
                <Button type="primary" icon={<FiGrid />} onClick={applyChanges}>
                    Aplicar
                </Button>
            </Space>

            <Typography.Text type="secondary">
                Arraste os cards para reorganizar ou substituir indicadores entre ativos e genéricos.
            </Typography.Text>

            <div style={{ maxHeight: 460, overflowY: 'auto', overflowX: 'hidden', paddingRight: 4 }}>
                <Typography.Title level={5} style={{ margin: 0 }}>
                    KPIs ativos
                </Typography.Title>
                {selectedItems.length === 0 ? (
                    <Card size="small">
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum KPI ativo" />
                    </Card>
                ) : (
                    <Row gutter={[16, 16]}>
                        {selectedItems.map((it) => (
                            <Col key={`selected-col-${it.id}`} xs={24} sm={12} lg={6}>
                                {renderIndicatorCard(it, true)}
                            </Col>
                        ))}
                    </Row>
                )}

                <Divider style={{ margin: '12px 0' }} />

                <Typography.Title level={5} style={{ margin: '0 0 12px 0' }}>
                    KPIs genéricos
                </Typography.Title>
                {unusedItems.length === 0 ? (
                    <Card size="small">
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nenhum KPI genérico disponível" />
                    </Card>
                ) : (
                    <Row gutter={[16, 16]}>
                        {unusedItems.map((it) => (
                            <Col key={`unused-col-${it.id}`} span={12}>
                                {renderIndicatorCard(it, false)}
                            </Col>
                        ))}
                    </Row>
                )}
            </div>
        </Space>
    );
});

export default IndicatorsManager;