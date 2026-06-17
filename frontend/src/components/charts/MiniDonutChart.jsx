import React from 'react'
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts'
import { darkColors, fonts } from '../../theme/themeConfig'
import CompactRechartsTooltip from './CompactRechartsTooltip'

export default function MiniDonutChart({ segments, darkMode, centerPercent, size = 42, strokeWidth = 8 }) {
    const innerBg = darkMode ? '#2c2a3f' : '#ffffff'
    const percentTextColor = darkMode ? darkColors.text : 'rgba(15, 23, 42, 0.9)'
    const radius = (size - strokeWidth) / 2

    const pieData = segments.map((segment) => ({
        key: segment.key,
        value: segment.value,
        color: segment.color,
        tooltip: segment.tooltip,
    }))

    return (
        <div style={{ position: 'relative', width: size, height: size, flex: '0 0 auto', margin: 0, padding: 0, alignSelf: 'center' }}>
            <ResponsiveContainer width={size} height={size}>
                <PieChart>
                    <Pie
                        data={pieData}
                        dataKey="value"
                        cx="50%"
                        cy="50%"
                        startAngle={90}
                        endAngle={-270}
                        innerRadius={radius - strokeWidth / 2}
                        outerRadius={radius + strokeWidth / 2}
                        stroke="none"
                        isAnimationActive={false}
                    >
                        {pieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                        ))}
                    </Pie>
                    <RechartsTooltip
                        cursor={false}
                        isAnimationActive={false}
                        allowEscapeViewBox={{ x: true, y: true }}
                        position={{ x: -6, y: size + 6 }}
                        wrapperStyle={{ zIndex: 2600, pointerEvents: 'none' }}
                        content={(props) => (
                            <CompactRechartsTooltip
                                {...props}
                                darkMode={darkMode}
                            />
                        )}
                    />
                </PieChart>
            </ResponsiveContainer>
            <div style={{ position: 'absolute', inset: strokeWidth, borderRadius: '50%', background: innerBg, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: fonts.value, fontSize: 12, lineHeight: 1, color: percentTextColor, pointerEvents: 'none' }}>
                {`${Math.round(centerPercent)}%`}
            </div>
        </div>
    )
}
