import React, { useEffect, useMemo, useState } from 'react';
import { FiTool, FiClipboard } from 'react-icons/fi';
import { HistorySection } from './HistorySection';
import { ImageGallery } from './ImageGallery';
import { PdfViewer } from './PdfViewer';
import { PropertiesTable } from './PropertiesTable';
import { normalizeProperties, extrairImagensDasProperties } from './utils/propertyUtils';
import { syntaxHighlight } from './utils/syntaxHighlight';

const ConteudoDinamico = ({ dados, titulo, modoGrafico = 'tabela' }) => {
    const [modoTabela, setModoTabela] = useState(true);
    const [imagemModal, setImagemModal] = useState(null);
    const [graficoAtivo, setGraficoAtivo] = useState('chuva'); // 'chuva' | 'cota' | 'vazao'
    const [pdfUrl, setPdfUrl] = useState(null);
    const imagens = useMemo(
        () => (dados?.properties ? extrairImagensDasProperties(dados.properties) : []),
        [dados]
    );
    const normalizedProperties = useMemo(
        () => normalizeProperties(dados?.properties || {}),
        [dados]
    );
    const isDarkMode = typeof document !== 'undefined' && document.documentElement.classList.contains('dark-mode');
    const graphColors = isDarkMode
        ? { chuva: '#1890ff', cota: '#faad14', vazao: '#52c41a' }
        : { chuva: '#0f5fbf', cota: '#a66b00', vazao: '#2c7a1f' };

    const descricaoHtml = dados?.properties?.description;
    const temTabelaHTML = typeof descricaoHtml === 'string' && descricaoHtml.includes('<table');

    const renderTabelaHTML = () => (
        <div className="hud-table-wrapper" dangerouslySetInnerHTML={{ __html: descricaoHtml }} style={{ maxWidth: 800, overflowX: 'auto' }} />
    );

    useEffect(() => {
        if (!dados || !dados.properties || !dados.properties.mapa_pdf) {
            setPdfUrl(null); // Fecha o visualizador ao trocar de aba
        }
        // Fecha o visualizador de PDF ao alternar entre as abas
        return () => setPdfUrl(null);
    }, [dados, titulo]);

    return (
        <div>
            {dados?.properties?.codigo && (
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '3px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 500,
                    marginBottom: 8,
                    background: isDarkMode ? 'rgba(24,144,255,0.12)' : 'rgba(24,144,255,0.08)',
                    color: '#1890ff',
                    border: isDarkMode ? '1px solid rgba(24,144,255,0.2)' : '1px solid rgba(24,144,255,0.15)'
                }}>
                    <span style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: '#1890ff',
                        display: 'inline-block'
                    }} />
                    ANA #{dados.properties.codigo}
                </div>
            )}

            <div style={{ marginBottom: 10 }}>
                <button
                    className="hud-toggle-btn"
                    onClick={() => setModoTabela(!modoTabela)}
                    aria-pressed={modoTabela}
                    title={modoTabela ? 'Ver dados brutos' : 'Ver dados estruturados'}
                >
                    <span className="hud-toggle-icon" aria-hidden>
                        {modoTabela ? <FiTool /> : <FiClipboard />}
                    </span>
                    <span className="hud-toggle-label">
                        {modoTabela ? 'Ver dados brutos' : 'Ver dados estruturados'}
                    </span>
                </button>
            </div>

            {modoTabela ? (
                temTabelaHTML ? renderTabelaHTML() :
                    dados?.properties ? <PropertiesTable normalizedProperties={normalizedProperties} setPdfUrl={setPdfUrl} /> :
                        <p>Nenhum dado tabular disponível.</p>
            ) : (
                <pre className="hud-json-viewer" dangerouslySetInnerHTML={{ __html: syntaxHighlight({ ...dados, properties: normalizedProperties }) }} />
            )}

            {modoTabela && (
                <HistorySection
                    dados={dados}
                    modoGrafico={modoGrafico}
                    graficoAtivo={graficoAtivo}
                    setGraficoAtivo={setGraficoAtivo}
                    isDarkMode={isDarkMode}
                    graphColors={graphColors}
                />
            )}

            <ImageGallery imagens={imagens} imagemModal={imagemModal} setImagemModal={setImagemModal} />
            <PdfViewer pdfUrl={pdfUrl} onClose={() => setPdfUrl(null)} isDarkMode={isDarkMode} />
        </div>
    );
};

export default ConteudoDinamico;
