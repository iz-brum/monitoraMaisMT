import React, { useState } from 'react';
import { DEFAULT_SCALES } from '../../shared/constants/colorScales';

function generateSteppedGradient(ranges, semDadosColor) {
    const total = ranges.length + 1; // +1 para o bloco Sem Dados
    const step = 100 / total;
    let result = `${semDadosColor || '#6b7280'} 0% ${step}%`;
    ranges.forEach((r, i) => {
        result += `, ${r.color} ${(i + 1) * step}% ${(i + 2) * step}%`;
    });
    return result;
}

export default function ColorLegend({ metric, colorScales, darkMode }) {
    const [minimized, setMinimized] = useState(false);

    if (!metric || metric === 'none') return null;

    const scales = colorScales || DEFAULT_SCALES;
    const activeScale = scales[metric];
    if (!activeScale) return null;

    const ranges = activeScale.ranges;
    const semDadosColor = activeScale.semDados?.color || '#6b7280';
    const gradientString = generateSteppedGradient(ranges, semDadosColor);
    const barWidth = 240;

    return (
        <div
            onClick={() => setMinimized((v) => !v)}
            style={{
                position: 'absolute',
                bottom: 2,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 650,
                background: darkMode ? 'rgba(10, 18, 28, 0.65)' : 'rgba(255, 255, 255, 0.65)',
                border: darkMode ? '1px solid rgba(255,255,255,0.10)' : '1px solid rgba(0,0,0,0.12)',
                borderRadius: 4,
                padding: '5px 7px',
                boxShadow: darkMode
                    ? '0 1px 4px rgba(0,0,0,0.35)'
                    : '0 1px 4px rgba(0,0,0,0.20)',
                cursor: 'pointer',
                pointerEvents: 'auto',
                minWidth: minimized ? 'auto' : 265,
                backdropFilter: 'blur(3px) saturate(110%)',
                WebkitBackdropFilter: 'blur(3px) saturate(110%)',
                transition: 'background 0.2s ease, box-shadow 0.2s ease',
            }}>
            {minimized ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 9, color: darkMode ? '#e6eef8' : 'rgba(0,0,0,0.8)' }}>
                        {activeScale.label}
                    </span>
                    <span style={{ fontSize: 8, color: darkMode ? '#b0b8c0' : '#444' }}>
                        {activeScale.unit}
                    </span>
                </div>
            ) : (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                    {/* Título à esquerda */}
                    <span style={{
                        fontWeight: 600,
                        fontSize: 9,
                        lineHeight: '7px',
                        color: darkMode ? '#e6eef8' : 'rgba(0,0,0,0.8)',
                        flexShrink: 0,
                    }}>
                        {activeScale.label}
                    </span>

                    <div style={{ flex: 1 }}>
                        {/* Barra */}
                        <div style={{
                            width: barWidth,
                            height: 7,
                            borderRadius: 2,
                            background: `linear-gradient(to right, ${gradientString})`,
                            border: darkMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.15)',
                        }} />
                        {/* Valores */}
                        <div style={{ display: 'flex', alignItems: 'center', marginTop: 2 }}>
                            <div style={{ position: 'relative', width: barWidth, height: 14 }}>
                                <span style={{
                                    position: 'absolute',
                                    left: '0%',
                                    transform: 'translateX(-50%)',
                                    fontSize: 9,
                                    color: darkMode ? '#b0b8c0' : '#444',
                                    whiteSpace: 'nowrap',
                                }}>
                                    SD
                                </span>
                                {ranges.map((range, i) => (
                                    <span key={i} style={{
                                        position: 'absolute',
                                        left: `${((i + 1) / (ranges.length + 1)) * 100}%`,
                                        transform: 'translateX(-50%)',
                                        fontSize: 9,
                                        color: darkMode ? '#b0b8c0' : '#444',
                                        whiteSpace: 'nowrap',
                                    }}>
                                        {range.min}
                                    </span>
                                ))}
                                <span style={{
                                    position: 'absolute',
                                    left: '100%',
                                    transform: 'translateX(-50%)',
                                    fontSize: 9,
                                    color: darkMode ? '#b0b8c0' : '#444',
                                    whiteSpace: 'nowrap',
                                }}>
                                    {ranges[ranges.length - 1].max}
                                </span>
                            </div>
                            <span style={{
                                fontSize: 8,
                                color: darkMode ? '#b0b8c0' : '#444',
                                whiteSpace: 'nowrap',
                                fontWeight: 400,
                                marginLeft: 12,
                                flexShrink: 0,
                            }}>
                                {activeScale.unit}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
