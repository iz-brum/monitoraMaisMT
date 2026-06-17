import React, { memo } from 'react';
import { isUrl } from './utils/propertyUtils';

export const PropertiesTable = memo(function PropertiesTable({ normalizedProperties, setPdfUrl }) {
    return (
        <div className="hud-table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th className="col-text">Campo</th>
                        <th className="col-text">Valor</th>
                    </tr>
                </thead>
                <tbody>
                    {Object.entries(normalizedProperties)
                        .map(([chave, valor]) => (
                            <tr key={chave}>
                                <td className="col-text">{chave}</td>
                                <td className="col-text" style={{ whiteSpace: 'normal', maxWidth: 350 }}>
                                    {typeof valor === 'object'
                                        ? JSON.stringify(valor)
                                        : isUrl(String(valor))
                                            ? (
                                                <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
                                                    <button
                                                        onClick={() => setPdfUrl(String(valor))}
                                                        style={{
                                                            background: 'none',
                                                            border: '1px solid #1890ff',
                                                            borderRadius: 4,
                                                            padding: '2px 8px',
                                                            fontSize: 10,
                                                            color: '#1890ff',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                        }}
                                                    >
                                                        Visualizar PDF
                                                    </button>
                                                    <button
                                                        onClick={() => window.open(String(valor), '_blank')}
                                                        style={{
                                                            background: 'none',
                                                            border: '1px solid #52c41a',
                                                            borderRadius: 4,
                                                            padding: '2px 8px',
                                                            fontSize: 10,
                                                            color: '#52c41a',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 4,
                                                        }}
                                                    >
                                                        Abrir em Nova Aba
                                                    </button>
                                                </span>
                                            )
                                            : String(valor)
                                    }
                                </td>
                            </tr>
                        ))}
                </tbody>
            </table>
        </div>
    );
});