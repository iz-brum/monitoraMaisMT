// src/utils/telemetry-parser.js
function normalizeKey(key) {
    return String(key || "").toLowerCase().replace(/_/g, "");
}

function normalizeObjectKeys(record) {
    return Object.fromEntries(Object.entries(record).map(([k, v]) => [normalizeKey(k), v]));
}

function parseStationAndTelemetry(rawRecord, collectedAt) {
    const r = normalizeObjectKeys(rawRecord);
    const stationCode = r.codigoestacao;
    const measuredAt = Date.parse(String(r.datahoramedicao || "").replace(" ", "T"));
    
    // Tenta ler a data de atualização, se falhar, usa agora()
    const apiUpdatedRaw = Date.parse(String(r.dataatualizacao || "").replace(" ", "T"));
    const apiUpdatedAt = !isNaN(apiUpdatedRaw) ? new Date(apiUpdatedRaw) : new Date();

    if (!stationCode || isNaN(measuredAt)) return null;

    return {
        station: { codigo: String(stationCode).trim() },
        telemetry: {
            measuredAt: new Date(measuredAt),
            apiUpdatedAt: apiUpdatedAt, // Agora nunca será null
            nivelM: (parseFloat(r.cotadotada) ?? 0) / 100,
            chuvaMm: parseFloat(r.chuvaadotada) ?? 0,
            vazaoM3s: parseFloat(r.vazaoadotada) ?? null,
            collectedAt: collectedAt ? new Date(collectedAt) : new Date()
        }
    };
}

module.exports = { parseStationAndTelemetry };