export const COORD_KEYS = new Set(['latitude', 'longitude', 'lat', 'lng']);

export function formatPropertyValue(key, value) {
    if (COORD_KEYS.has(String(key).toLowerCase())) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric.toFixed(6);
    }

    return value;
}

export function normalizeProperties(properties = {}) {
    return Object.fromEntries(
        Object.entries(properties)
            .filter(([key]) => !key.endsWith('_url'))
            .map(([key, value]) => [key, formatPropertyValue(key, value)])
    );
}

export function extrairImagensDasProperties(properties) {
    return Object.entries(properties || {})
        .filter(([key, value]) => /_url$/.test(key) && typeof value === 'string' && value.startsWith('blob:'))
        .map(([, value]) => value);
}

export function isUrl(str) {
    return /^https?:\/\//i.test(str);
}