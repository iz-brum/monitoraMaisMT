import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';

import './hud.css';

function useMapSafe(leafletMapProp) {
    // prefer explicit prop, otherwise undefined
    return leafletMapProp || null;
}

function isHTMLElement(node) {
    return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement;
}

export default function DraggablePanel({
    children,
    className = '',
    initialPosition = { x: 100, y: 100 },
    portalTarget = null,
    leafletMap = null,
    isFullscreen = false,
    onClose,
    title = '',
    minWidth = 280,
    minHeight = 120,
}) {
    const map = useMapSafe(leafletMap);
    const containerRef = useRef(null);
    const headerRef = useRef(null);
    const fallbackPortalRef = useRef(null);
    const warnedMissingMapRef = useRef(false);

    // position stored in ref for rAF updates
    const posRef = useRef({ x: initialPosition.x, y: initialPosition.y });
    const draggingRef = useRef(false);
    const offsetRef = useRef({ x: 0, y: 0 });
    const rafRef = useRef(null);
    const [isDragging, setIsDragging] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [minimized, setMinimized] = useState(false);
    const [portalNode, setPortalNode] = useState(null);
    const [isMapPortal, setIsMapPortal] = useState(false);
    const portalModeRef = useRef('normal');
    const [fullscreenTick, setFullscreenTick] = useState(0);

    useEffect(() => setMounted(true), []);

    useEffect(() => {
        if (leafletMap || portalTarget || warnedMissingMapRef.current) return;
        if (typeof document === 'undefined') return;
        if (!document.querySelector('.leaflet-container')) return;

        warnedMissingMapRef.current = true;
        console.warn(
            '[DraggablePanel] HUD detectado em uma tela com Leaflet, mas sem a prop `leafletMap`. Passe `leafletMap` para renderizar o portal dentro do container do mapa e manter o HUD visivel no fullscreen.'
        );
    }, [leafletMap, portalTarget]);

    const ensureFallbackPortal = () => {
        if (typeof document === 'undefined') return null;
        if (fallbackPortalRef.current && fallbackPortalRef.current.isConnected) {
            return fallbackPortalRef.current;
        }

        const fallbackRoot = document.createElement('div');
        fallbackRoot.className = 'hud-portal-fallback';
        fallbackRoot.style.position = 'fixed';
        fallbackRoot.style.inset = '0';
        fallbackRoot.style.zIndex = '1200';
        fallbackRoot.style.pointerEvents = 'none';
        document.body.appendChild(fallbackRoot);
        fallbackPortalRef.current = fallbackRoot;

        return fallbackRoot;
    };

    useEffect(() => {
        return () => {
            if (fallbackPortalRef.current && fallbackPortalRef.current.isConnected) {
                fallbackPortalRef.current.remove();
            }
            fallbackPortalRef.current = null;
        };
    }, []);

    useEffect(() => {
        const mapContainer = map && typeof map.getContainer === 'function' ? map.getContainer() : null;
        if (!isHTMLElement(mapContainer)) return;

        const onFullscreenChange = () => {
            setFullscreenTick((value) => value + 1);
        };

        mapContainer.addEventListener('fullscreenchange', onFullscreenChange);
        document.addEventListener('fullscreenchange', onFullscreenChange);

        return () => {
            mapContainer.removeEventListener('fullscreenchange', onFullscreenChange);
            document.removeEventListener('fullscreenchange', onFullscreenChange);
        };
    }, [map]);

    useEffect(() => {
        if (!mounted) return;

        const explicitTarget = isHTMLElement(portalTarget) ? portalTarget : null;
        const mapContainer = map && typeof map.getContainer === 'function' ? map.getContainer() : null;

        let nextPortalNode = null;
        let nextMode = 'normal';

        if (explicitTarget) {
            nextPortalNode = explicitTarget;
            nextMode = explicitTarget === mapContainer ? 'map' : 'normal';
        } else if (isFullscreen && isHTMLElement(mapContainer)) {
            nextPortalNode = mapContainer;
            nextMode = 'map';
        } else {
            nextPortalNode = (typeof document !== 'undefined' && document.body) ? document.body : ensureFallbackPortal();
            nextMode = 'normal';
        }

        if (!nextPortalNode) {
            nextPortalNode = ensureFallbackPortal();
            nextMode = 'normal';
        }

        const previousMode = portalModeRef.current;
        if (previousMode !== nextMode && isHTMLElement(mapContainer)) {
            const rect = mapContainer.getBoundingClientRect();
            if (nextMode === 'map' && previousMode === 'normal') {
                posRef.current = limitToViewport({
                    x: posRef.current.x - rect.left,
                    y: posRef.current.y - rect.top,
                });
            } else if (nextMode === 'normal' && previousMode === 'map') {
                posRef.current = limitToViewport({
                    x: posRef.current.x + rect.left,
                    y: posRef.current.y + rect.top,
                });
            }
        }

        portalModeRef.current = nextMode;
        setPortalNode(nextPortalNode);
        setIsMapPortal(nextMode === 'map');

        requestAnimationFrame(() => {
            flushPosition();
        });
    }, [fullscreenTick, isFullscreen, map, mounted, portalTarget]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        // initialize transform
        el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
        el.style.position = isMapPortal ? 'absolute' : 'fixed';
        el.style.left = '0';
        el.style.top = '0';
        el.style.minWidth = `${minWidth}px`;
        el.style.minHeight = `${minHeight}px`;
        el.style.pointerEvents = 'auto';

        // Prevent wheel events from bubbling to Leaflet map (avoids map zoom while scrolling HUD)
        const handleWheel = (e) => {
            e.stopPropagation();
        };

        el.addEventListener('wheel', handleWheel, { passive: false });

        return () => {
            el.removeEventListener('wheel', handleWheel);
        };
    }, [isMapPortal, minWidth, minHeight]);

    // enable/disable map dragging while dragging panel
    useEffect(() => {
        if (!map) return;
        if (isDragging) {
            try { map.dragging.disable(); } catch { }
        } else {
            try { map.dragging.enable(); } catch { }
        }
    }, [isDragging, map]);

    const limitToViewport = (p) => {
        const maxX = Math.max(window.innerWidth - 40, 0);
        const maxY = Math.max(window.innerHeight - 40, 0);
        return {
            x: Math.min(Math.max(p.x, 0), maxX),
            y: Math.min(Math.max(p.y, 0), maxY),
        };
    };

    const flushPosition = () => {
        const el = containerRef.current;
        if (!el) return;
        el.style.willChange = 'transform';
        el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
    };

    const scheduleFlush = () => {
        if (rafRef.current) return;
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            flushPosition();
        });
    };

    const onPointerDown = (e) => {
        // only primary button
        if (e.button && e.button !== 0) return;
        // don't start drag when clicking interactive elements (close/minimize button, inputs)
        if (e.target && e.target.closest && (e.target.closest('.draggable-panel-close') || e.target.closest('.draggable-panel-minimize'))) return;
        draggingRef.current = true;
        setIsDragging(true);
        offsetRef.current = {
            x: e.clientX - posRef.current.x,
            y: e.clientY - posRef.current.y,
        };
        // capture pointer for robustness
        try { e.target.setPointerCapture?.(e.pointerId); } catch { }
        e.preventDefault();
        e.stopPropagation();
    };

    useEffect(() => {
        const onPointerMove = (e) => {
            if (!draggingRef.current) return;
            posRef.current = limitToViewport({ x: e.clientX - offsetRef.current.x, y: e.clientY - offsetRef.current.y });
            scheduleFlush();
            e.preventDefault();
        };

        const onPointerUp = (e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            setIsDragging(false);
            // release pointer capture
            try { e.target.releasePointerCapture?.(e.pointerId); } catch { }
            // final layout flush
            flushPosition();
            e.preventDefault();
        };

        document.addEventListener('pointermove', onPointerMove, { passive: false });
        document.addEventListener('pointerup', onPointerUp, { passive: false });
        return () => {
            draggingRef.current = false;
            setIsDragging(false);
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, [isMapPortal]);

    const content = (
        <div
            ref={containerRef}
            className={`draggable-panel ${className} ${isDragging ? 'dragging' : ''} ${minimized ? 'minimized' : ''} ${isMapPortal ? 'portal-map' : 'portal-normal'}`}
            role="dialog"
            aria-modal="false"
        >
            <div
                className="draggable-panel-header"
                ref={headerRef}
                onPointerDown={onPointerDown}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="draggable-panel-title" aria-hidden>
                    {minimized && title ? (
                        <span style={{
                            fontSize: '0.78rem',
                            fontWeight: 500,
                            opacity: 0.65,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'block',
                            maxWidth: '130px'
                        }}>
                            {title}
                        </span>
                    ) : null}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                        className="draggable-panel-minimize"
                        onClick={(ev) => { ev.stopPropagation(); setMinimized(v => !v); }}
                        aria-label={minimized ? 'Restaurar' : 'Minimizar'}
                    >
                        {minimized ? '▣' : '−'}
                    </button>
                    {onClose && (
                        <button className="draggable-panel-close" onClick={(ev) => { ev.stopPropagation(); onClose(); }} aria-label="Fechar painel">×</button>
                    )}
                </div>
            </div>

            <div
                className="draggable-panel-content"
                onClick={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                style={{
                    display: minimized ? 'none' : undefined,
                    paddingTop: 0
                }}
            >
                {children}
            </div>
        </div>
    );

    if (!mounted || !portalNode) return null;
    return ReactDOM.createPortal(content, portalNode);
}
