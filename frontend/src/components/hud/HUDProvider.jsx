import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { hudLogger } from '../../shared/utils/hudLogger';

const HUDContext = createContext(null);

const initialState = {
    tabs: [],
    activeId: null,
    visible: false,
};

function generateId(proposed) {
    if (proposed) return String(proposed);
    return `hud-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function ensureActiveFirst(state, id) {
    const idx = state.tabs.findIndex((tab) => tab.id === id);

    if (idx === -1) {
        return state;
    }

    if (idx === 0) {
        return { ...state, activeId: id };
    }

    const tabs = [
        state.tabs[idx],
        ...state.tabs.slice(0, idx),
        ...state.tabs.slice(idx + 1),
    ];

    return { ...state, tabs, activeId: id };
}

function reducer(state, action) {
    switch (action.type) {
        case 'ADD_TAB': {
            const tab = action.tab;
            const id = generateId(tab.id);
            const exists = state.tabs.some(t => t.id === id);

            if (exists) {
                return { ...ensureActiveFirst(state, id), visible: true };
            }

            const tabs = [{ ...tab, id }, ...state.tabs];
            return { ...state, tabs, activeId: id, visible: true };
        }
        case 'CLOSE_TAB': {
            const id = action.id;
            const tabs = state.tabs.filter(t => t.id !== id);
            let activeId = state.activeId;
            if (activeId === id) {
                const idx = state.tabs.findIndex(t => t.id === id);
                activeId = tabs[idx - 1]?.id || tabs[idx]?.id || tabs[0]?.id || null;
            }
            return { ...state, tabs, activeId, visible: tabs.length > 0 ? state.visible : false };
        }
        case 'SET_ACTIVE':
            return ensureActiveFirst(state, action.id);
        case 'CLOSE_ALL':
            return { ...state, tabs: [], activeId: null, visible: false };
        case 'SHOW':
            return { ...state, visible: true };
        case 'HIDE':
            return { ...state, visible: false };
        default:
            return state;
    }
}

export function HUDProvider({ children, initialTabs = [] }) {
    const [state, dispatch] = useReducer(reducer, initialState);

    // preload any initial tabs passed by the host
    React.useEffect(() => {
        if (!initialTabs || !initialTabs.length) return;
        initialTabs.forEach(tab => dispatch({ type: 'ADD_TAB', tab }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const addTab = useCallback((tab) => {
        dispatch({ type: 'ADD_TAB', tab });
        try { hudLogger.logAbaAdicionada?.(tab.id || 'unknown'); } catch { }
    }, []);

    const closeTab = useCallback((id) => {
        dispatch({ type: 'CLOSE_TAB', id });
        try { hudLogger.logAbaFechada?.(id); } catch { }
    }, []);

    const setActive = useCallback((id) => {
        dispatch({ type: 'SET_ACTIVE', id });
        try { hudLogger.logAbaAtiva?.(id); } catch { }
    }, []);

    const closeAll = useCallback(() => {
        dispatch({ type: 'CLOSE_ALL' });
        try { hudLogger.logHudFechado?.('closeAll'); } catch { }
    }, []);

    const show = useCallback(() => dispatch({ type: 'SHOW' }), []);
    const hide = useCallback(() => dispatch({ type: 'HIDE' }), []);

    const api = {
        tabs: state.tabs,
        activeId: state.activeId,
        visible: state.visible,
        addTab,
        closeTab,
        setActive,
        closeAll,
        show,
        hide,
    };

    return (
        <HUDContext.Provider value={api}>
            {children}
        </HUDContext.Provider>
    );
}

export function useHUD() {
    const ctx = useContext(HUDContext);
    if (!ctx) throw new Error('useHUD must be used within HUDProvider');
    return ctx;
}
