import React, { useEffect, useMemo, useRef, useState } from 'react';
import DraggablePanel from './DraggablePanel';
import { useHUD } from './HUDProvider';
import ConteudoDinamico from '../layout/ConteudoDinamico';

import './hud.css';

export default function HUD({ className = '', initialPosition, leafletMap = null, isFullscreen = false, modoGrafico = 'graficos-empilhados' }) {
    const MAX_VISIBLE_TABS = 2;
    const MIN_WIDTH = 300; // Define a largura mínima para o HUD
    const { tabs, activeId, setActive, closeTab, visible, hide } = useHUD();
    const [isDarkMode, setIsDarkMode] = useState(() => {
        if (typeof document === 'undefined') return false;
        return document.documentElement.classList.contains('dark-mode');
    });
    const containerRef = useRef(null);
    const moreMenuRef = useRef(null);
    const keepOpenRef = useRef(false);
    const [showLeft, setShowLeft] = useState(false);
    const [showRight, setShowRight] = useState(false);
    const [showMore, setShowMore] = useState(false);

    const visibleTabs = tabs.slice(0, MAX_VISIBLE_TABS);
    const hiddenTabs = tabs.slice(MAX_VISIBLE_TABS);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const update = () => {
            setShowLeft(el.scrollLeft > 0);
            setShowRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 1);
        };
        update();
        el.addEventListener('scroll', update);
        window.addEventListener('resize', update);
        return () => {
            el.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, [tabs.length]);

    useEffect(() => {
        // ensure active tab is visible
        const el = containerRef.current;
        if (!el) return;
        const btn = el.querySelector(`button[data-tab="${activeId}"]`);
        if (btn) btn.scrollIntoView({ behavior: 'smooth', inline: 'center' });
    }, [activeId]);

    useEffect(() => {
        if (!showMore) return;

        const onDocumentClick = (event) => {
            if (!moreMenuRef.current?.contains(event.target)) {
                setShowMore(false);
            }
        };

        document.addEventListener('mousedown', onDocumentClick);
        return () => document.removeEventListener('mousedown', onDocumentClick);
    }, [showMore]);

    useEffect(() => {
        if (keepOpenRef.current) {
            keepOpenRef.current = false;
            return;
        }

        setShowMore(false);
    }, [tabs.length]);

    useEffect(() => {
        if (typeof document === 'undefined') return;

        const root = document.documentElement;
        const updateTheme = () => setIsDarkMode(root.classList.contains('dark-mode'));

        updateTheme();
        const observer = new MutationObserver(updateTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });

        return () => observer.disconnect();
    }, []);

    const scrollLeft = () => { containerRef.current.scrollLeft -= 120; };
    const scrollRight = () => { containerRef.current.scrollLeft += 120; };

    const activeTab = tabs.find(t => t.id === activeId) || tabs[0] || null;
    const minimizedTitle = useMemo(() => {
        const count = tabs.length;
        if (count === 0) return '';
        if (count === 1) return '1 aba';
        return `${count} abas`;
    }, [tabs.length]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const updateWidth = () => {
            if (tabs.length === 1 && el.offsetWidth < MIN_WIDTH) {
                el.style.width = `${MIN_WIDTH}px`;
            }
        };

        updateWidth();
        window.addEventListener('resize', updateWidth);
        return () => {
            window.removeEventListener('resize', updateWidth);
        };
    }, [tabs.length]);

    if (!visible) return null;

    return (
        <DraggablePanel
            className={`hud-root ${className}`}
            initialPosition={initialPosition || { x: 80, y: 60 }}
            leafletMap={leafletMap}
            isFullscreen={isFullscreen}
            onClose={() => hide()}
            title={minimizedTitle}
        >
            {showMore && (
                <div
                    onMouseDown={() => setShowMore(false)}
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        zIndex: 4,
                        pointerEvents: 'auto',
                        background: 'transparent',
                    }}
                />
            )}
            <div className="hud-tabs-bar">
                {showLeft && <button className="hud-tabs-arrow left" onClick={scrollLeft}>◀</button>}
                <div
                    className="hud-tabs-container"
                    ref={containerRef}
                    role="tablist"
                    aria-label="HUD Tabs"
                    style={{
                        display: 'flex',
                        gap: 6,
                        padding: 6,
                        scrollBehavior: 'smooth'
                    }}
                >
                    {visibleTabs.map(tab => (
                        <div className="hud-tab-wrapper" key={tab.id}>
                            <button
                                data-tab={tab.id}
                                role="tab"
                                aria-selected={tab.id === activeId}
                                className={`hud-tab-button ${tab.id === activeId ? 'active' : ''}`}
                                onClick={() => setActive(tab.id)}
                            >
                                {tab.titulo || tab.title || 'Sem título'}
                                <span
                                    className="hud-tab-close"
                                    onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}
                                    aria-hidden
                                >×</span>
                            </button>
                        </div>
                    ))}
                </div>

                {hiddenTabs.length > 0 && (
                    <div ref={moreMenuRef} style={{ position: 'relative' }}>
                        <button
                            className="hud-tabs-arrow"
                            onClick={() => setShowMore((value) => !value)}
                            title={`${hiddenTabs.length} abas adicionais`}
                            style={{
                                minWidth: 32,
                                height: 32,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 13,
                                fontWeight: 600,
                                color: isDarkMode ? '#dbe8ff' : 'rgba(0, 0, 0, 0.65)',
                                background: isDarkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)',
                                border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(0, 0, 0, 0.1)',
                                borderRadius: 12,
                                cursor: 'pointer',
                                padding: '4px 10px',
                                transition: 'background 0.15s ease, transform 0.15s ease'
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.background = isDarkMode ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)';
                                e.currentTarget.style.transform = 'scale(1.05)';
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.background = isDarkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';
                                e.currentTarget.style.transform = 'scale(1)';
                            }}
                        >
                            +{hiddenTabs.length}
                        </button>

                        {showMore && (
                            <div
                                className="hud-tab-dropdown"
                                style={{
                                    position: 'absolute',
                                    top: 'calc(100% + 6px)',
                                    right: 0,
                                    minWidth: 220,
                                    maxWidth: 260,
                                    maxHeight: 220,
                                    overflowY: 'auto',
                                    background: isDarkMode ? 'rgba(16, 18, 24, 0.96)' : 'rgba(255, 255, 255, 0.96)',
                                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(0, 0, 0, 0.12)',
                                    borderRadius: 8,
                                    boxShadow: isDarkMode
                                        ? '0 10px 24px rgba(0, 0, 0, 0.6)'
                                        : '0 10px 24px rgba(0, 0, 0, 0.16)',
                                    zIndex: 5,
                                    padding: 6,
                                }}
                            >
                                {hiddenTabs.map((tab) => (
                                    <button
                                        key={tab.id}
                                        onClick={() => {
                                            keepOpenRef.current = false;
                                            setActive(tab.id);
                                            setShowMore(false);
                                        }}
                                        style={{
                                            width: '100%',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            border: 'none',
                                            borderRadius: 6,
                                            padding: '8px 10px',
                                            marginBottom: 4,
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                            background: 'transparent',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            color: isDarkMode ? '#dbe8ff' : 'rgba(0, 0, 0, 0.75)'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = isDarkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = 'transparent';
                                        }}
                                        title={tab.titulo || tab.title || 'Sem título'}
                                    >
                                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {tab.titulo || tab.title || 'Sem título'}
                                        </span>
                                        <span
                                            className="hud-tab-close"
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                keepOpenRef.current = true;
                                                closeTab(tab.id);
                                            }}
                                            style={{
                                                marginLeft: 8,
                                                fontWeight: 700,
                                                color: isDarkMode ? 'rgb(155 184 255)' : 'rgba(0, 0, 0, 0.45)',
                                                cursor: 'pointer',
                                                flexShrink: 0,
                                            }}
                                            aria-hidden
                                        >
                                            ×
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {showRight && <button className="hud-tabs-arrow right" onClick={scrollRight}>▶</button>}
            </div>

            <div
                className="hud-content-container"
                onWheel={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
            >
                {activeTab ? (
                    activeTab.render ? activeTab.render({ dados: activeTab.dados }) : (
                        activeTab.dados ? <ConteudoDinamico dados={activeTab.dados} titulo={activeTab.titulo} modoGrafico={modoGrafico} /> : (activeTab.conteudo || <div>Nenhum conteúdo</div>)
                    )
                ) : <div className="hud-no-content">Nenhuma aba disponível</div>}
            </div>
        </DraggablePanel>
    );
}
