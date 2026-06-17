export function formatIntegerPtBr(value) {
    return new Intl.NumberFormat('pt-BR').format(value)
}

export function formatPercentPtBr(value, maximumFractionDigits = 1) {
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits }).format(value)
}

export function getProgressGradient(progress, themeTokens, invert = false) {
    if (progress < 30) {
        return invert
            ? 'linear-gradient(90deg, #ef4444, #b91c1c)'
            : 'linear-gradient(90deg, #10b981, #059669)'
    }

    if (progress > 65) {
        return invert
            ? 'linear-gradient(90deg, #10b981, #059669)'
            : 'linear-gradient(90deg, #ef4444, #b91c1c)'
    }

    return `linear-gradient(90deg, ${themeTokens.alert || '#f59e0b'}, ${themeTokens.dryAccent || '#ea580c'})`
}

export function getProgressColor(progress, themeTokens, invert = false) {
    if (progress < 30) {
        return invert ? '#ef4444' : '#10b981'
    }

    if (progress > 65) {
        return invert ? '#10b981' : '#ef4444'
    }

    return themeTokens.alert || '#f59e0b'
}

export function buildIntegridadeRedeDonutSegments({
    darkMode,
    themeTokens,
    estacoesAtivas,
    estacoesTotais,
    estacoesComDadosAtivos,
    dataShareOnActive,
    warningMin,
    successMin,
}) {
    const transmitindoColor = dataShareOnActive < warningMin
        ? '#ef4444'
        : dataShareOnActive > successMin
            ? '#10b981'
            : (themeTokens.alert || '#f59e0b')

    return [
        {
            key: 'transmitindo',
            value: estacoesComDadosAtivos,
            color: transmitindoColor,
            tooltip: `${formatIntegerPtBr(estacoesComDadosAtivos)} transmitindo (${formatPercentPtBr(dataShareOnActive)}% das ativas)`,
        },
        {
            key: 'ativas-sem-sinal',
            value: Math.max(estacoesAtivas - estacoesComDadosAtivos, 0),
            color: darkMode ? 'rgba(203, 213, 225, 0.65)' : 'rgba(100, 116, 139, 0.55)',
            tooltip: `${formatIntegerPtBr(Math.max(estacoesAtivas - estacoesComDadosAtivos, 0))} ativas sem sinal`,
        },
        {
            key: 'inativas',
            value: Math.max(estacoesTotais - estacoesAtivas, 0),
            color: darkMode ? 'rgba(15, 23, 42, 0.9)' : 'rgba(15, 23, 42, 0.22)',
            tooltip: `${formatIntegerPtBr(Math.max(estacoesTotais - estacoesAtivas, 0))} inativas`,
        },
    ]
}
