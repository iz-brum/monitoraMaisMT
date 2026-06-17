import React from 'react'
import { getCompactTooltipBoxStyle } from './rechartsConfig'

export default function CompactRechartsTooltip({
    active,
    payload,
    darkMode,
    fallbackText = '',
    valueFormatter,
}) {
    if (!active || !payload || !payload.length) {
        return null
    }

    const item = payload[0]?.payload
    const value = payload[0]?.value
    const label = payload[0]?.name
    const formattedValue = valueFormatter ? valueFormatter(value) : value
    const text = item?.tooltip ?? (label ? `${label}: ${formattedValue}` : fallbackText)

    return (
        <div style={getCompactTooltipBoxStyle(darkMode)}>
            {text}
        </div>
    )
}
