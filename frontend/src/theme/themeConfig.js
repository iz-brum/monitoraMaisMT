export const darkColors = {
    bg: '#1e1e2e',
    content: '#1e1e2e',
    card: '#2a2a3d',
    cardHead: '#33334d',
    border: '#50506a',
    text: '#ffffff',
    textSecondary: '#a0a0b0',
};

// Fontes do dashboard
export const fonts = {
    label: "'Inter', sans-serif",
    value: "'JetBrains Mono', monospace",
};

// Cores temáticas para cards por lado
export const accentColors = {
    blue: { dark: '#2b91ca', light: '#262f7a' },
    orange: { dark: '#ff5555', light: '#d30404' },
};

export const getCardStyle = (darkMode) => darkMode
    ? { background: darkColors.card, border: `2px solid ${darkColors.border}`, color: darkColors.text, borderRadius: 8 }
    : { border: '2px solid #d0d0d0', borderRadius: 8 };

export const getCardHeadStyle = (darkMode) => darkMode
    ? { textAlign: 'center', textTransform: 'uppercase', fontFamily: fonts.label, color: darkColors.text, borderBottom: `2px solid ${darkColors.border}`, borderRadius: '8px 8px 0 0' }
    : { textAlign: 'center', textTransform: 'uppercase', fontFamily: fonts.label, borderBottom: '2px solid #d0d0d0' };

export const getCardBodyDark = (darkMode) => darkMode
    ? { color: darkColors.text }
    : {};

export const getDarkThemeTokens = (darkMode) => darkMode ? {
    colorBgContainer: darkColors.card,
    colorBgElevated: darkColors.cardHead,
    colorBgLayout: darkColors.bg,
    colorBorder: darkColors.border,
    colorBorderSecondary: darkColors.border,
    borderRadius: 6,
    colorText: darkColors.text,
    colorTextSecondary: darkColors.textSecondary,
    colorPrimary: '#1890ff',
} : {};
