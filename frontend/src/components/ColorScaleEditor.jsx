import React, { useEffect, useRef, useState } from 'react';
import Modal from 'antd/es/modal';
import Input from 'antd/es/input';
import Button from 'antd/es/button';
import Space from 'antd/es/space';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { DEFAULT_SCALES } from '../shared/constants/colorScales';

function cloneScales(scales) {
    return JSON.parse(JSON.stringify(scales));
}

export default function ColorScaleEditor({ open, onClose, scales, onSave, darkMode }) {
    const [editScales, setEditScales] = useState(() => cloneScales(scales || DEFAULT_SCALES));
    const [activeMetric, setActiveMetric] = useState('chuva');
    const modalRef = useRef(null);
    const dragRef = useRef({ dragging: false, startX: 0, startY: 0, offsetX: 0, offsetY: 0 });
    const [modalStyle, setModalStyle] = useState({});

    useEffect(() => {
        setEditScales(cloneScales(scales || DEFAULT_SCALES));
    }, [scales]);

    const handleDragStart = (e) => {
        dragRef.current.dragging = true;
        dragRef.current.startX = e.clientX;
        dragRef.current.startY = e.clientY;

        const rect = modalRef.current?.getBoundingClientRect();
        if (rect) {
            dragRef.current.offsetX = rect.left;
            dragRef.current.offsetY = rect.top;
        }

        e.preventDefault();
    };

    const handleDragMove = (e) => {
        if (!dragRef.current.dragging) return;

        const rect = modalRef.current?.getBoundingClientRect();
        const width = rect?.width || 700;
        const height = rect?.height || 520;
        const maxLeft = Math.max(0, window.innerWidth - width);
        const maxTop = Math.max(0, window.innerHeight - height);

        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        const nextLeft = Math.min(Math.max(0, dragRef.current.offsetX + dx), maxLeft);
        const nextTop = Math.min(Math.max(0, dragRef.current.offsetY + dy), maxTop);

        setModalStyle({
            position: 'fixed',
            left: nextLeft,
            top: nextTop,
            margin: 0,
            right: 'auto',
        });
    };

    const handleDragEnd = () => {
        dragRef.current.dragging = false;
    };

    useEffect(() => {
        if (!open) {
            dragRef.current.dragging = false;
            setModalStyle({});
            return;
        }

        document.addEventListener('mousemove', handleDragMove);
        document.addEventListener('mouseup', handleDragEnd);

        return () => {
            document.removeEventListener('mousemove', handleDragMove);
            document.removeEventListener('mouseup', handleDragEnd);
        };
    }, [open]);

    const handleRangeChange = (metric, index, field, value) => {
        const updated = cloneScales(editScales);
        updated[metric].ranges[index][field] = value;
        setEditScales(updated);
    };

    const addRange = (metric) => {
        const updated = cloneScales(editScales);
        const last = updated[metric].ranges[updated[metric].ranges.length - 1] || { max: 0 };
        const safeMax = Number(last.max) || 0;
        updated[metric].ranges.push({
            min: safeMax + 0.1,
            max: safeMax + 100,
            label: 'Nova faixa',
            color: '#cccccc',
        });
        setEditScales(updated);
    };

    const removeRange = (metric, index) => {
        const updated = cloneScales(editScales);
        if (updated[metric].ranges.length <= 2) return;
        updated[metric].ranges.splice(index, 1);
        setEditScales(updated);
    };

    const handleSave = () => {
        onSave(editScales);
        onClose();
    };

    const inputStyle = {
        background: darkMode ? '#1f1f2e' : '#fff',
        borderColor: darkMode ? '#333' : '#d9d9d9',
        color: darkMode ? '#eee' : '#000',
    };

    return (
        <Modal
            open={open}
            onCancel={onClose}
            title={
                <div
                    onMouseDown={handleDragStart}
                    style={{
                        cursor: 'grab',
                        userSelect: 'none',
                        margin: '-16px -36px -16px -24px', // Ajusta as margens negativas para cobrir o padding do Modal
                        padding: '16px 36px 16px 24px',    // Devolve o preenchimento para o conteúdo não colar nas bordas
                        width: 'calc(100% + 60px)',       // Compensa o espaço para ocupar a largura total
                        position: 'relative',
                    }}
                >
                    <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundImage: darkMode
                            ? 'radial-gradient(circle, rgba(255,255,255,0.15) 1.3px, transparent 1.3px)'
                            : 'radial-gradient(circle, rgba(0,0,0,0.12) 1.3px, transparent 1.3px)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '4px 4px',
                        opacity: 0.6,
                        pointerEvents: 'none',
                    }} />
                    <span style={{ position: 'relative', zIndex: 1 }}>
                        Editar Escalas de Cores
                    </span>
                </div>
            }
            width={520}
            zIndex={2300}
            mask={false}
            footer={
                <Space>
                    <Button onClick={onClose}>Cancelar</Button>
                    <Button type="primary" onClick={handleSave}>Salvar</Button>
                </Space>
            }
            style={{
                position: modalStyle.position || 'fixed',
                top: modalStyle.top ?? 80,
                left: modalStyle.left,
                right: modalStyle.left == null ? 20 : modalStyle.right,
                margin: 0,
            }}
            modalRender={(modal) => (
                <div ref={modalRef}>{modal}</div>
            )}
        >
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                {Object.keys(editScales).map(metric => (
                    <Button
                        key={metric}
                        type={activeMetric === metric ? 'primary' : 'default'}
                        onClick={() => setActiveMetric(metric)}
                        size="small"
                    >
                        {editScales[metric].label}
                    </Button>
                ))}
            </div>

            <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: darkMode ? '#aaa' : '#666' }}>Nome:</span>
                <Input
                    size="small"
                    style={{ width: 200, ...inputStyle }}
                    value={editScales[activeMetric].label}
                    onChange={(e) => {
                        const updated = cloneScales(editScales);
                        updated[activeMetric].label = e.target.value;
                        setEditScales(updated);
                    }}
                />
                <span style={{ fontSize: 12, color: darkMode ? '#aaa' : '#666' }}>Unidade:</span>
                <Input
                    size="small"
                    style={{ width: 80, ...inputStyle }}
                    value={editScales[activeMetric].unit}
                    onChange={(e) => {
                        const updated = cloneScales(editScales);
                        updated[activeMetric].unit = e.target.value;
                        setEditScales(updated);
                    }}
                />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '60px 60px 180px 50px 28px', gap: 6, alignItems: 'center', fontWeight: 600, fontSize: 11, color: darkMode ? '#aaa' : '#666', padding: '0 4px' }}>
                    <span>Mín</span>
                    <span>Máx</span>
                    <span>Label</span>
                    <span>Cor</span>
                    <span></span>
                </div>
                {editScales[activeMetric].ranges.map((range, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '60px 60px 180px 50px 28px', gap: 6, alignItems: 'center' }}>
                        <Input size="small" type="number" style={inputStyle} value={range.min} onChange={(e) => handleRangeChange(activeMetric, idx, 'min', Number(e.target.value))} />
                        <Input size="small" type="number" style={inputStyle} value={range.max} onChange={(e) => handleRangeChange(activeMetric, idx, 'max', Number(e.target.value))} />
                        <Input size="small" style={inputStyle} value={range.label} onChange={(e) => handleRangeChange(activeMetric, idx, 'label', e.target.value)} />
                        <Input size="small" type="color" style={{ width: 50, padding: 2 }} value={range.color} onChange={(e) => handleRangeChange(activeMetric, idx, 'color', e.target.value)} />
                        <Button size="small" type="text" danger icon={<FiTrash2 />} onClick={() => removeRange(activeMetric, idx)} disabled={editScales[activeMetric].ranges.length <= 2} />
                    </div>
                ))}

                {/* Linha Sem Dados */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: '60px 60px 180px 50px 28px',
                    gap: 6,
                    alignItems: 'center',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: darkMode ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.08)',
                }}>
                    <span style={{ fontSize: 10, color: darkMode ? '#aaa' : '#666' }}>-</span>
                    <span style={{ fontSize: 10, color: darkMode ? '#aaa' : '#666' }}>-</span>
                    <Input
                        size="small"
                        style={{ width: 180, ...inputStyle }}
                        value={editScales[activeMetric].semDados?.label || 'Sem Dados'}
                        onChange={(e) => {
                            const updated = cloneScales(editScales);
                            updated[activeMetric].semDados = {
                                ...updated[activeMetric].semDados,
                                label: e.target.value,
                            };
                            setEditScales(updated);
                        }}
                    />
                    <Input
                        size="small"
                        type="color"
                        style={{ width: 50, padding: 2 }}
                        value={editScales[activeMetric].semDados?.color || '#6b7280'}
                        onChange={(e) => {
                            const updated = cloneScales(editScales);
                            updated[activeMetric].semDados = {
                                ...updated[activeMetric].semDados,
                                color: e.target.value,
                            };
                            setEditScales(updated);
                        }}
                    />
                    <span></span>
                </div>
            </div>

            <Button size="small" icon={<FiPlus />} onClick={() => addRange(activeMetric)} style={{ marginTop: 8 }}>
                Adicionar faixa
            </Button>
        </Modal>
    );
}
