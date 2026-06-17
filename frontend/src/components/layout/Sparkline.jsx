import React, { useEffect, useRef, useState } from 'react';

export function Sparkline({ data, labels = [], width = 340, height = 45, color = '#1890ff', type = 'line', unit = '', style = {} }) {
    const [tooltip, setTooltip] = useState(null);
    const [dynamicWidth, setDynamicWidth] = useState(width);
    const svgRef = useRef(null);

    useEffect(() => {
        const parent = svgRef.current?.parentElement;
        if (!parent || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            setDynamicWidth(entry.contentRect.width);
        });

        observer.observe(parent);

        return () => {
            observer.disconnect();
        };
    }, [width]);

    if (!data || data.length < 2) return null;

    const values = data.map((d) => Number(d) || 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const paddingLeft = 35;
    const paddingRight = 10;
    const paddingTop = 15;
    const paddingBottom = 10;
    const numericWidth = typeof dynamicWidth === 'number'
        ? dynamicWidth
        : (typeof width === 'number' ? width : 340);
    const chartWidth = numericWidth - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    const xScale = (i) => paddingLeft + (i / (values.length - 1)) * chartWidth;
    const yScale = (v) => paddingTop + chartHeight - ((v - min) / range) * chartHeight;

    const points = values.map((v, i) => `${xScale(i)},${yScale(v)}`);

    const handleMouseMove = (e) => {
        const rect = svgRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        let closestIdx = 0;
        let closestDist = Infinity;

        values.forEach((value, index) => {
            const dist = Math.abs(xScale(index) - mouseX);
            if (dist < closestDist) {
                closestDist = dist;
                closestIdx = index;
            }
        });

        if (closestDist < 30) {
            setTooltip({
                x: xScale(closestIdx),
                y: yScale(values[closestIdx]),
                value: values[closestIdx],
                label: labels[closestIdx] || '',
                idx: closestIdx,
            });
        } else {
            setTooltip(null);
        }
    };

    const handleMouseLeave = () => setTooltip(null);

    const formatTooltipDateTime = (label) => {
        if (!label) return { date: '', time: '' };
        const parts = String(label).split(' ');
        const rawDate = parts[0] || '';
        const time = (parts[1] || '').slice(0, 5);
        const dateMatch = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const date = dateMatch
            ? `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1].slice(2)}`
            : rawDate;

        return { date, time };
    };

    const yTicks = [min, min + range / 2, max].map((value) => Number(value).toFixed(1));

    if (type === 'bar') {
        const barWidth = Math.max(2, (chartWidth / values.length) - 1);

        return (
            <svg ref={svgRef} width={numericWidth} height={height} style={{ display: 'block' }}
                onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
                {yTicks.map((tick, i) => {
                    const y = yScale(Number(tick));
                    return (
                        <g key={i}>
                            <line x1={paddingLeft} y1={y} x2={numericWidth - paddingRight} y2={y}
                                stroke={color} strokeWidth={0.5} opacity={0.1} />
                            <text x={paddingLeft - 4} y={y + 3} textAnchor="end"
                                fontSize={8} fill={color} opacity={0.5}>{tick}</text>
                        </g>
                    );
                })}
                {values.map((value, i) => {
                    const barHeight = ((value - min) / range) * chartHeight + 2;
                    const x = xScale(i) - barWidth / 2;
                    const y = yScale(value);
                    return (
                        <rect key={i} x={x} y={y} width={barWidth} height={barHeight}
                            fill={color} opacity={tooltip?.idx === i ? 1 : 0.6} rx={1}
                            style={{ transition: 'opacity 0.1s' }} />
                    );
                })}
                {tooltip && (
                    <g>
                        {(() => {
                            const dt = formatTooltipDateTime(tooltip.label);
                            return (
                                <>
                                    <line x1={tooltip.x} y1={paddingTop} x2={tooltip.x} y2={height - paddingBottom}
                                        stroke={color} strokeWidth={1} opacity={0.4} strokeDasharray="3,2" />
                                    <rect x={tooltip.x > numericWidth / 2 ? tooltip.x - 134 : tooltip.x + 8}
                                        y={paddingTop - 2} width={126} height={32} rx={4}
                                        fill="rgba(0,0,0,0.82)" />
                                    <text x={tooltip.x > numericWidth / 2 ? tooltip.x - 128 : tooltip.x + 12}
                                        y={paddingTop + 9} fontSize={9} fill="#cfd8dc">
                                        {dt.date}{dt.time ? ` - ${dt.time}` : ''}
                                    </text>
                                    <text x={tooltip.x > numericWidth / 2 ? tooltip.x - 128 : tooltip.x + 12}
                                        y={paddingTop + 21} fontSize={10} fill="#fff">
                                        {tooltip.value}{unit}
                                    </text>
                                </>
                            );
                        })()}
                    </g>
                )}
            </svg>
        );
    }

    return (
        <svg ref={svgRef} width={numericWidth} height={height} style={{ display: 'block' }}
            onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
            {yTicks.map((tick, i) => {
                const y = yScale(Number(tick));
                return (
                    <g key={i}>
                        <line x1={paddingLeft} y1={y} x2={numericWidth - paddingRight} y2={y}
                            stroke={color} strokeWidth={0.5} opacity={0.1} />
                        <text x={paddingLeft - 4} y={y + 3} textAnchor="end"
                            fontSize={8} fill={color} opacity={0.5}>{tick}</text>
                    </g>
                );
            })}
            <polyline points={points.join(' ')} fill="none" stroke={color}
                strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
            {values.map((value, i) => (
                <circle key={i} cx={xScale(i)} cy={yScale(value)}
                    r={tooltip?.idx === i ? 4 : 0}
                    fill={color} opacity={tooltip?.idx === i ? 1 : 0}
                    style={{ transition: 'r 0.1s, opacity 0.1s' }} />
            ))}
            <circle cx={xScale(values.length - 1)} cy={yScale(values[values.length - 1])}
                r={2.5} fill={color} />
            {tooltip && (
                <g>
                    {(() => {
                        const dt = formatTooltipDateTime(tooltip.label);
                        return (
                            <>
                                <line x1={tooltip.x} y1={paddingTop} x2={tooltip.x} y2={height - paddingBottom}
                                    stroke={color} strokeWidth={1} opacity={0.4} strokeDasharray="3,2" />
                                <circle cx={tooltip.x} cy={tooltip.y} r={4} fill={color} opacity={1} />
                                <rect x={tooltip.x > numericWidth / 2 ? tooltip.x - 134 : tooltip.x + 8}
                                    y={paddingTop - 2} width={126} height={32} rx={4}
                                    fill="rgba(0,0,0,0.82)" />
                                <text x={tooltip.x > numericWidth / 2 ? tooltip.x - 128 : tooltip.x + 12}
                                    y={paddingTop + 9} fontSize={9} fill="#cfd8dc">
                                    {dt.date}{dt.time ? ` - ${dt.time}` : ''}
                                </text>
                                <text x={tooltip.x > numericWidth / 2 ? tooltip.x - 128 : tooltip.x + 12}
                                    y={paddingTop + 21} fontSize={10} fill="#fff">
                                    {tooltip.value}{unit}
                                </text>
                            </>
                        );
                    })()}
                </g>
            )}
        </svg>
    );
}