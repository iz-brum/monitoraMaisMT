import React from 'react'
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    ResponsiveContainer,
    Tooltip as RechartsTooltip,
} from 'recharts'
import CompactRechartsTooltip from './CompactRechartsTooltip'

function buildDataPoint(segments) {
    return segments.reduce((acc, segment) => {
        acc[segment.key] = segment.value
        // Guardamos os textos dos tooltips mapeados pela própria chave do segmento
        acc[`${segment.key}Tooltip`] = segment.tooltip
        return acc
    }, { category: 'kpi' })
}

export default function StackedLinearChart({ segments, total, darkMode, height = 18, barSize = 12 }) {
    const safeTotal = Math.max(total || 0, 1)
    const data = [buildDataPoint(segments)]
    const chartHeight = Math.max(height, barSize + 6)

    return (
        <div style={{ width: '100%', height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    layout="vertical"
                    data={data}
                    margin={{ top: 1, right: 0, left: 0, bottom: 1 }}
                >
                    <XAxis type="number" domain={[0, safeTotal]} hide />
                    <YAxis type="category" dataKey="category" hide />

                    <RechartsTooltip
                        // shared={false} faz o Recharts disparar o tooltip APENAS para a barra sob o mouse
                        shared={false}
                        cursor={false}
                        isAnimationActive={false}
                        allowEscapeViewBox={{ x: true, y: true }}
                        wrapperStyle={{ zIndex: 2600, pointerEvents: 'none' }}
                        content={({ active, payload }) => {
                            if (!active || !payload || !payload.length) {
                                return null
                            }

                            // Agora, com shared={false}, o payload[0] será EXATAMENTE a barra focada!
                            const entry = payload[0]
                            const segmentKey = entry?.name; // O Recharts injeta a chave aqui
                            const tooltipText = entry?.payload?.[`${segmentKey}Tooltip`]

                            return (
                                <CompactRechartsTooltip
                                    active={active}
                                    payload={payload}
                                    darkMode={darkMode}
                                    fallbackText={tooltipText || `${entry?.name}: ${entry?.value}`}
                                />
                            )
                        }}
                    />

                    {segments.map((segment, index) => {
                        const isFirst = index === 0;
                        const isLast = index === segments.length - 1;

                        return (
                            <Bar
                                key={segment.key}
                                dataKey={segment.key}
                                name={segment.key} // Essencial para o Tooltip identificar o segmento correto
                                stackId="stack"
                                fill={segment.color}
                                barSize={barSize}
                                isAnimationActive={false}
                                // Correção do Radius para layout Horizontal/Vertical do Recharts:
                                // [superior-esquerdo, superior-direito, inferior-direito, inferior-esquerdo]
                                radius={[
                                    isFirst ? 5 : 0,
                                    isLast ? 5 : 0,
                                    isLast ? 5 : 0,
                                    isFirst ? 5 : 0
                                ]}
                            />
                        )
                    })}
                </BarChart>
            </ResponsiveContainer>
        </div>
    )
}