// Simple HUD logger used by HUDProvider. Replace with real telemetry if available.
export const hudLogger = {
    logAbaAdicionada: (id) => {
        try { console.debug('[hud] aba adicionada:', id); } catch { }
    },
    logAbaFechada: (id) => {
        try { console.debug('[hud] aba fechada:', id); } catch { }
    },
    logAbaAtiva: (id, reason) => {
        try { console.debug('[hud] aba ativa:', id, reason || 'manual'); } catch { }
    },
    logHudFechado: (reason) => {
        try { console.debug('[hud] hud fechado:', reason || 'manual'); } catch { }
    }
};
