export const DEFAULT_SCALES = {
    chuva: {
        label: 'Chuva (mm)',
        unit: 'mm',
        semDados: { label: 'Sem Dados', color: '#6b7280' },
        ranges: [
            { min: 0, max: 0, label: 'Sem chuva', color: '#9ca3af' },
            { min: 0.1, max: 10, label: 'Chuva fraca', color: '#f97316' },
            { min: 10.1, max: 30, label: 'Chuva moderada', color: '#3b82f6' },
            { min: 30.1, max: 70, label: 'Chuva forte', color: '#22c55e' },
            { min: 70.1, max: 999, label: 'Chuva muito forte', color: '#ef4444' },
        ],
    },
    nivel: {
        label: 'Nível (cm)',
        unit: 'cm',
        semDados: { label: 'Sem Dados', color: '#6b7280' },
        ranges: [
            { min: 0, max: 200, label: 'Muito baixo', color: '#d4a574' },
            { min: 200, max: 400, label: 'Baixo', color: '#facc15' },
            { min: 400, max: 600, label: 'Normal', color: '#22c55e' },
            { min: 600, max: 800, label: 'Atenção', color: '#f97316' },
            { min: 800, max: 9999, label: 'Alerta', color: '#ef4444' },
        ],
    },
    vazao: {
        label: 'Vazão (m³/s)',
        unit: 'm³/s',
        semDados: { label: 'Sem Dados', color: '#6b7280' },
        ranges: [
            { min: 0, max: 50, label: 'Muito baixa', color: '#a1622b' },
            { min: 50, max: 150, label: 'Baixa', color: '#fdba74' },
            { min: 150, max: 300, label: 'Normal', color: '#22c55e' },
            { min: 300, max: 500, label: 'Alta', color: '#3b82f6' },
            { min: 500, max: 99999, label: 'Muito alta', color: '#8b5cf6' },
        ],
    },
};