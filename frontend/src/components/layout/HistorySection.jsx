import React, { memo } from 'react';
import { Sparkline } from './Sparkline';

export const HistorySection = memo(function HistorySection({
    dados,
    modoGrafico,
    graficoAtivo,
    setGraficoAtivo,
    isDarkMode,
    graphColors,
}) {
    if (!dados?.serieHistorica || dados.serieHistorica.length <= 0) return null;

    return (
        <div style={{ marginTop: 12 }}>
            {modoGrafico === 'tabela' ? (
                <div className="hud-table-wrapper" style={{ maxWidth: '100%' }}>
                    <table>
                        <thead>
                            <tr>
                                <th className="col-tight col-date">Hora</th>
                                <th className="col-small col-number">Chuva (mm)</th>
                                <th className="col-small col-number">Cota (cm)</th>
                                <th className="col-medium col-number">Vazão (m³/s)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {dados.serieHistorica.slice(-24).reverse().map((item, idx) => (
                                <tr key={idx}>
                                    <td className="col-date">{item.Data_Hora_Medicao?.slice(11, 16) || '--'}</td>
                                    <td className="col-number">{item.Chuva_Adotada || '0.00'}</td>
                                    <td className="col-number">{item.Cota_Adotada || '--'}</td>
                                    <td className="col-number">{item.Vazao_Adotada || '--'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : modoGrafico === 'graficos-empilhados' ? (
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                }}>
                    <div style={{
                        background: isDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                        borderRadius: 6,
                        padding: 4
                    }}>
                        <div style={{
                            fontSize: 11,
                            fontWeight: 600,
                            marginBottom: 4,
                            color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                            display: 'flex',
                            justifyContent: 'space-between'
                        }}>
                            <span>Precipitação Acumulada</span>
                            <span style={{ color: graphColors.chuva }}>
                                {dados.serieHistorica.reduce((s, i) => s + (Number(i.Chuva_Adotada) || 0), 0).toFixed(1)} mm
                            </span>
                        </div>
                        <Sparkline
                            data={dados.serieHistorica.slice(-48).map(i => i.Chuva_Adotada)}
                            labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                            color={graphColors.chuva}
                            type="bar"
                            width="100%"
                            height={55}
                            unit=" mm"
                            style={{ paddingTop: 10, paddingBottom: 10 }}
                        />
                    </div>

                    <div style={{
                        background: isDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                        borderRadius: 6,
                        padding: 4
                    }}>
                        <div style={{
                            fontSize: 11,
                            fontWeight: 600,
                            marginBottom: 4,
                            color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                            display: 'flex',
                            justifyContent: 'space-between'
                        }}>
                            <span>Nível do Rio</span>
                            <span style={{ color: graphColors.cota }}>
                                {dados.serieHistorica[dados.serieHistorica.length - 1]?.Cota_Adotada || '--'} cm
                            </span>
                        </div>
                        <Sparkline
                            data={dados.serieHistorica.slice(-48).map(i => i.Cota_Adotada)}
                            labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                            color={graphColors.cota}
                            type="line"
                            width="100%"
                            height={55}
                            unit=" cm"
                            style={{ paddingTop: 10, paddingBottom: 10 }}
                        />
                    </div>

                    <div style={{
                        background: isDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                        borderRadius: 6,
                        padding: 4
                    }}>
                        <div style={{
                            fontSize: 11,
                            fontWeight: 600,
                            marginBottom: 4,
                            color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                            display: 'flex',
                            justifyContent: 'space-between'
                        }}>
                            <span>Vazão</span>
                            <span style={{ color: graphColors.vazao }}>
                                {dados.serieHistorica[dados.serieHistorica.length - 1]?.Vazao_Adotada || '--'} m³/s
                            </span>
                        </div>
                        <Sparkline
                            data={dados.serieHistorica.slice(-48).map(i => i.Vazao_Adotada)}
                            labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                            color={graphColors.vazao}
                            type="line"
                            width="100%"
                            height={55}
                            unit=" m³/s"
                            style={{ paddingTop: 10, paddingBottom: 10 }}
                        />
                    </div>
                </div>
            ) : (
                <div>
                    <div style={{
                        display: 'flex',
                        gap: 4,
                        marginBottom: 8
                    }}>
                        {[
                            { key: 'chuva', label: 'Chuva', color: graphColors.chuva },
                            { key: 'cota', label: 'Cota', color: graphColors.cota },
                            { key: 'vazao', label: 'Vazão', color: graphColors.vazao }
                        ].map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setGraficoAtivo(tab.key)}
                                style={{
                                    flex: 1,
                                    padding: '4px 8px',
                                    fontSize: 11,
                                    fontWeight: graficoAtivo === tab.key ? 600 : 400,
                                    border: 'none',
                                    borderRadius: 6,
                                    cursor: 'pointer',
                                    background: graficoAtivo === tab.key
                                        ? tab.color + '22'
                                        : 'transparent',
                                    color: graficoAtivo === tab.key
                                        ? tab.color
                                        : (isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.5)'),
                                    borderBottom: graficoAtivo === tab.key
                                        ? `2px solid ${tab.color}`
                                        : '2px solid transparent',
                                    transition: 'all 0.15s ease'
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div style={{
                        background: isDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                        borderRadius: 6,
                        padding: 4
                    }}>
                        {graficoAtivo === 'chuva' && (
                            <>
                                <div style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    marginBottom: 4,
                                    color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                                    display: 'flex',
                                    justifyContent: 'space-between'
                                }}>
                                    <span>Chuva (24h)</span>
                                    <span style={{ color: graphColors.chuva }}>
                                        {dados.serieHistorica.reduce((s, i) => s + (Number(i.Chuva_Adotada) || 0), 0).toFixed(1)} mm
                                    </span>
                                </div>
                                <Sparkline
                                    data={dados.serieHistorica.slice(-48).map(i => i.Chuva_Adotada)}
                                    labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                                    color={graphColors.chuva}
                                    type="bar"
                                    width="100%"
                                    height={55}
                                    unit=" mm"
                                    style={{ paddingTop: 10, paddingBottom: 10 }}
                                />
                            </>
                        )}

                        {graficoAtivo === 'cota' && (
                            <>
                                <div style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    marginBottom: 4,
                                    color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                                    display: 'flex',
                                    justifyContent: 'space-between'
                                }}>
                                    <span>Cota (24h)</span>
                                    <span style={{ color: graphColors.cota }}>
                                        {dados.serieHistorica[dados.serieHistorica.length - 1]?.Cota_Adotada || '--'} cm
                                    </span>
                                </div>
                                <Sparkline
                                    data={dados.serieHistorica.slice(-48).map(i => i.Cota_Adotada)}
                                    labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                                    color={graphColors.cota}
                                    type="line"
                                    width="100%"
                                    height={55}
                                    unit=" cm"
                                    style={{ paddingTop: 10, paddingBottom: 10 }}
                                />
                            </>
                        )}

                        {graficoAtivo === 'vazao' && (
                            <>
                                <div style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    marginBottom: 4,
                                    color: isDarkMode ? '#a0b8d0' : 'rgba(0,0,0,0.6)',
                                    display: 'flex',
                                    justifyContent: 'space-between'
                                }}>
                                    <span>Vazão (24h)</span>
                                    <span style={{ color: graphColors.vazao }}>
                                        {dados.serieHistorica[dados.serieHistorica.length - 1]?.Vazao_Adotada || '--'} m³/s
                                    </span>
                                </div>
                                <Sparkline
                                    data={dados.serieHistorica.slice(-48).map(i => i.Vazao_Adotada)}
                                    labels={dados.serieHistorica.slice(-48).map(i => i.Data_Hora_Medicao || '')}
                                    color={graphColors.vazao}
                                    type="line"
                                    width="100%"
                                    height={55}
                                    unit=" m³/s"
                                    style={{ paddingTop: 10, paddingBottom: 10 }}
                                />
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
});