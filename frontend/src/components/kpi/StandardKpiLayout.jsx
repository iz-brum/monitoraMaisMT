import React from 'react'
import { darkColors, fonts } from '../../theme/themeConfig'

const SIDE_GRAPHIC_WRAPPER_STYLE = {
    width: 42,
    height: 42,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    paddingRight: '12px',
    boxSizing: 'content-box',
}

export default function StandardKpiLayout({
    title,
    headerMeta,
    value,
    valueComplement,
    graphic,
    hasSideGraphic,
    hasFooterGraphic,
    darkMode,
    themeTokens,
    typeTokens,
    titleStyle,
    headerMetaStyle,
}) {
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateRows: hasFooterGraphic ? 'minmax(26px, auto) 20px 10px' : 'minmax(26px, auto) 1fr',
                rowGap: 5,
                minWidth: 0,
                height: '100%',
                alignContent: 'space-between',
            }}
        >
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    alignItems: 'start',
                    columnGap: 8,
                    width: '100%',
                    minWidth: 0,
                }}
            >
                <div
                    style={{
                        fontFamily: fonts.label,
                        fontWeight: 'bold',
                        fontSize: typeTokens.titleSm,
                        lineHeight: 1.1,
                        textTransform: 'uppercase',
                        color: themeTokens.title,
                        whiteSpace: 'normal',
                        textWrap: 'balance',
                        minWidth: 0,
                        ...titleStyle,
                    }}
                >
                    {title}
                </div>
                <span
                    style={{
                        fontFamily: fonts.value,
                        fontSize: typeTokens.meta,
                        fontWeight: 500,
                        lineHeight: 1.2,
                        color: darkMode ? darkColors.textSecondary : '#555',
                        opacity: darkMode ? 0.85 : 1,
                        whiteSpace: 'nowrap',
                        justifySelf: 'end',
                        paddingLeft: 4,
                        ...headerMetaStyle,
                    }}
                >
                    {headerMeta}
                </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0, minHeight: hasSideGraphic ? 32 : 20 }}>
                <div style={{ minWidth: 0, overflow: 'hidden', flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'nowrap', gap: 6, minWidth: 0, minHeight: 20 }}>
                        <span style={{ fontFamily: fonts.value, fontSize: typeTokens.valueLg, lineHeight: 1, color: themeTokens.value, whiteSpace: 'nowrap' }}>
                            {value}
                        </span>
                        {valueComplement ? (
                            <span
                                style={{
                                    display: 'inline-block',
                                    fontFamily: fonts.label,
                                    fontSize: typeTokens.supporting,
                                    lineHeight: 1,
                                    color: themeTokens.muted,
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}
                            >
                                {valueComplement}
                            </span>
                        ) : null}
                    </div>
                </div>
                {hasSideGraphic ? <div style={SIDE_GRAPHIC_WRAPPER_STYLE}>{graphic}</div> : null}
            </div>

            {hasFooterGraphic ? graphic : null}
        </div>
    )
}
