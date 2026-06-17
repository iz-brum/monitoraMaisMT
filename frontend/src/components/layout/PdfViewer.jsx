import React, { memo, useEffect, useRef, useState } from 'react';

export const PdfViewer = memo(function PdfViewer({ pdfUrl, onClose, isDarkMode }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [stage, setStage] = useState('google');
    const [reloadKey, setReloadKey] = useState(0);
    const timerRef = useRef(null);

    const GOOGLE_VIEWER_TIMEOUT = 15000;
    const DIRECT_VIEWER_TIMEOUT = 10000;

    const googleViewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(pdfUrl)}&embedded=true`;

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const startGoogleTimer = () => {
        clearTimer();
        timerRef.current = setTimeout(() => {
            setStage('direct');
            setLoading(true);
            setError(false);
        }, GOOGLE_VIEWER_TIMEOUT);
    };

    const startDirectTimer = () => {
        clearTimer();
        timerRef.current = setTimeout(() => {
            setLoading(false);
            setError(true);
        }, DIRECT_VIEWER_TIMEOUT);
    };

    useEffect(() => {
        clearTimer();

        if (!pdfUrl) {
            setLoading(true);
            setError(false);
            setStage('google');
            return undefined;
        }

        setStage('google');
        setLoading(true);
        setError(false);
        startGoogleTimer();

        return () => {
            clearTimer();
        };
    }, [pdfUrl, reloadKey]);

    useEffect(() => {
        if (!pdfUrl || error) return undefined;

        if (stage === 'google') {
            startGoogleTimer();
        } else if (stage === 'direct') {
            startDirectTimer();
        }

        return () => {
            clearTimer();
        };
    }, [stage, pdfUrl, error]);

    if (!pdfUrl) return null;

    const handleRetry = () => {
        clearTimer();
        setStage('google');
        setError(false);
        setLoading(true);
        setReloadKey((current) => current + 1);
    };

    const handleLoad = () => {
        clearTimer();
        setLoading(false);
        setError(false);
    };

    const handleError = () => {
        clearTimer();
        if (stage === 'google') {
            setStage('direct');
            setLoading(true);
            setError(false);
            return;
        }

        setLoading(false);
        setError(true);
    };

    const handleClose = () => {
        clearTimer();
        setLoading(true);
        setError(false);
        setStage('google');
        onClose();
    };

    const iframeSrc = stage === 'google' ? googleViewerUrl : pdfUrl;
    const loadingMessage = stage === 'google'
        ? 'Acessando o PDF via Google Viewer...'
        : 'Tentando carregar diretamente...';

    return (
        <div style={{ marginTop: 8, border: '1px solid rgba(0,0,0,0.1)', borderRadius: 6, overflow: 'hidden' }}>
            <style>{`@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}`}</style>
            <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                padding: '2px 6px',
                background: isDarkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                fontSize: 11,
            }}>
                <button
                    onClick={handleClose}
                    style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: 16,
                        color: isDarkMode ? '#888' : '#999',
                        lineHeight: 1,
                        padding: 0,
                    }}
                >
                    ×
                </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 400, position: 'relative' }}>
                {loading && !error && (
                    <div style={{
                        position: 'absolute',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        background: 'rgba(255, 255, 255, 0.8)',
                        zIndex: 1,
                    }}>
                        <div style={{
                            width: 40,
                            height: 40,
                            border: '4px solid rgba(0, 0, 0, 0.1)',
                            borderTop: '4px solid #1890ff',
                            borderRadius: '50%',
                            animation: 'spin 1s linear infinite',
                        }} />
                        <span style={{ marginTop: 8, fontSize: 14, color: '#555' }}>{loadingMessage}</span>
                    </div>
                )}
                {error ? (
                    <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 12,
                        width: '100%',
                        height: '100%',
                        padding: 24,
                        textAlign: 'center',
                    }}>
                        <span style={{ fontSize: 14, color: '#555' }}>Nao foi possivel carregar o PDF.</span>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                            <button
                                onClick={() => window.open(pdfUrl, '_blank')}
                                style={{
                                    background: 'none',
                                    border: '1px solid #1890ff',
                                    borderRadius: 4,
                                    padding: '6px 10px',
                                    fontSize: 12,
                                    color: '#1890ff',
                                    cursor: 'pointer',
                                }}
                            >
                                Abrir em nova aba
                            </button>
                            <button
                                onClick={handleRetry}
                                style={{
                                    background: 'none',
                                    border: '1px solid #52c41a',
                                    borderRadius: 4,
                                    padding: '6px 10px',
                                    fontSize: 12,
                                    color: '#52c41a',
                                    cursor: 'pointer',
                                }}
                            >
                                Tentar novamente
                            </button>
                        </div>
                    </div>
                ) : (
                    <iframe
                        key={`${reloadKey}-${stage}`}
                        src={iframeSrc}
                        style={{
                            width: '100%',
                            height: '100%',
                            border: 'none',
                        }}
                        title="Visualizador de PDF"
                        onLoad={handleLoad}
                        onError={handleError}
                    />
                )}
            </div>
        </div>
    );
});