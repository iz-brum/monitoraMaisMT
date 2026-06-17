import { darkColors, fonts } from '../../theme/themeConfig'

export function getCartesianStyles(darkMode) {
    return {
        gridStroke: darkMode ? '#50506a' : '#ccc',
        axisStroke: darkMode ? '#a0a0b0' : '#666',
    }
}

export function getLegendWrapperStyle(darkMode) {
    return darkMode ? { color: '#a0a0b0' } : {}
}

export function getRechartsTooltipProps(darkMode, options = {}) {
    const {
        itemStyle = {},
        cursorDark = 'rgba(140, 148, 166, 0.18)',
        cursorLight = 'rgba(120, 126, 140, 0.10)',
        contentStyle,
        cursor,
    } = options

    const baseContentStyle = darkMode
        ? {
            backgroundColor: '#33334d',
            border: '1px solid #50506a',
            color: '#fff',
            fontFamily: fonts.label,
        }
        : {
            fontFamily: fonts.label,
        }

    const mergedContentStyle = {
        ...baseContentStyle,
        ...(contentStyle || {}),
    }

    const mergedItemStyle = {
        fontFamily: fonts.value,
        fontWeight: 'bold',
        ...itemStyle,
    }

    const mergedCursor = cursor === undefined
        ? { fill: darkMode ? cursorDark : cursorLight }
        : cursor

    return {
        contentStyle: mergedContentStyle,
        itemStyle: mergedItemStyle,
        separator: ': ',
        cursor: mergedCursor,
    }
}

export function getCompactTooltipBoxStyle(darkMode) {
    return {
        background: darkMode ? 'rgba(22, 28, 45, 0.95)' : 'rgba(255, 255, 255, 0.96)',
        border: darkMode ? '1px solid rgba(148, 163, 184, 0.35)' : '1px solid rgba(100, 116, 139, 0.35)',
        borderRadius: 8,
        padding: '6px 8px',
        minWidth: 130,
        maxWidth: 260,
        fontFamily: fonts.label,
        fontSize: 12,
        lineHeight: 1.35,
        whiteSpace: 'normal',
        color: darkMode ? darkColors.text : 'rgba(15, 23, 42, 0.92)',
        boxShadow: darkMode ? '0 10px 24px rgba(2, 6, 23, 0.42)' : '0 10px 24px rgba(15, 23, 42, 0.20)',
        pointerEvents: 'none',
    }
}
