function createPollingTracker() {
    const startTime = Date.now();

    let totalStations = 0;
    let successStations = 0;
    let failedStations = 0;
    let successChunks = 0;
    let failedChunks = 0;

    function trackChunkSuccess(stationCount) {
        const count = Number(stationCount) || 0;
        successChunks += 1;
        successStations += count;
        totalStations += count;
    }

    function trackChunkFailure(stationCount) {
        const count = Number(stationCount) || 0;
        failedChunks += 1;
        failedStations += count;
        totalStations += count;
    }

    function getSummary(totalTargetStations) {
        const total = Number(totalTargetStations) || 0;
        return {
            duracao_segundos: Number(((Date.now() - startTime) / 1000).toFixed(2)),
            lotes: {
                total: successChunks + failedChunks,
                sucesso: successChunks,
                falha: failedChunks,
            },
            estacoes: {
                total_alvo: total,
                processadas: totalStations,
                sucesso: successStations,
                falha: failedStations,
            },
        };
    }

    return {
        trackChunkSuccess,
        trackChunkFailure,
        getSummary,
    };
}

module.exports = {
    createPollingTracker,
};
