// backend/monitoramt-relatorios/index.js

const fs = require("fs");
const path = require("path");
const pool = require("./lib/db");
const secoes = require("./lib/secoes");

const LOCALE_OPTIONS = { timeZone: "America/Sao_Paulo" };

async function gerarRelatorio() {
    console.log("Iniciando geração do relatório...");
    const startTime = Date.now();
    
    try {
        // Execução paralela de TODAS as consultas (antigas + novas)
        const [resumo, gemeas, sensoresCongelados, totalFalhas, saudeKafka, estacoesOffline, throughput, performanceExtractor, resumoPipeline] = await Promise.all([
            secoes.obterResumoGeral(pool),
            secoes.obterGemeas(pool),
            secoes.obterSaudeSensores(pool),
            secoes.obterFalhasPolling(pool),
            secoes.obterSaudeKafka(pool),           // NOVO
            secoes.obterEstacoesOffline(pool),       // NOVO
            secoes.obterThroughputPipeline(pool),    // NOVO
            secoes.obterPerformanceExtractor(pool),  // NOVO
            secoes.obterResumoPipeline(pool)         // NOVO
        ]);

        // Determinar saúde geral do pipeline
        let pipelineHealth = "HEALTHY";
        let healthMessage = "✅ Pipeline operando normalmente";
        
        if (!resumoPipeline.pipeline_ativo) {
            pipelineHealth = "DOWN";
            healthMessage = "❌ PIPELINE PARADO - Nenhum dado na última hora!";
        } else if ((saudeKafka?.max_kafka_lag_sec || 0) > 1800) {
            pipelineHealth = "CRITICAL";
            healthMessage = `⚠️ CRÍTICO: Consumer atrasado ${Math.round(saudeKafka.max_kafka_lag_sec / 60)} minutos`;
        } else if ((saudeKafka?.max_kafka_lag_sec || 0) > 600) {
            pipelineHealth = "WARNING";
            healthMessage = `⚠️ ATENÇÃO: Consumer atrasado ${Math.round(saudeKafka.max_kafka_lag_sec / 60)} minutos`;
        } else if ((performanceExtractor?.leituras_atrasadas_1h || 0) > 50) {
            pipelineHealth = "ALERT";
            healthMessage = `⚠️ ALERTA: ${performanceExtractor.leituras_atrasadas_1h} leituras com atraso >1h`;
        }

        // Tabela de Gêmeas (já existente)
        const tabelaGemeas = gemeas.map((row, i) => `
            <tr ${row.total_erro > 0 ? 'style="background:#ffebee"' : ''}>
                <td>${i + 1}</td>
                <td><strong>${row.grupo_codigo || "N/A"}</strong></td>
                <td>${row.total_estacoes}</td>
                <td>${row.codigos_transmissores || "-"}</td>
                <td>${row.codigos_espelhos || "-"}</td>
            </tr>`).join("");

        // Tabela de Sensores Travados
        const tabelaCongelados = sensoresCongelados.map(s => `
            <tr style="border-left: 5px solid #ff9800;">
                <td><strong>${s.station_codigo}</strong></td>
                <td>${parseFloat(s.max_v).toFixed(2)} m</td>
                <td style="color: #d32f2f; font-weight: bold;">Sinal Constante</td>
            </table>`).join("");

        // Tabela de Estações Offline
        const tabelaOffline = estacoesOffline.map(s => `
            <tr>
                <td><strong>${s.codigo}</strong></td>
                <td>${s.nome || 'N/A'}</td>
                <td>${s.municipio || 'N/A'}</td>
                <td>${s.ultimo_dado ? new Date(s.ultimo_dado).toLocaleString('pt-BR') : 'Nunca'}</td>
                <td style="color: ${s.status === 'CRITICO' ? '#f44336' : '#ff9800'}">${s.horas_offline?.toFixed(1) || 0}h</td>
                <td><span style="background: ${s.status === 'CRITICO' ? '#f44336' : '#ff9800'}; color: white; padding: 2px 8px; border-radius: 4px;">${s.status}</span></td>
            </tr>`).join("");

        // Tabela de Throughput
        const tabelaThroughput = throughput.slice(0, 12).map(h => `
            <tr>
                <td>${new Date(h.hora).toLocaleString('pt-BR')}</td>
                <td style="font-weight: bold; ${h.mensagens < 100 ? 'color: #ff9800' : 'color: #4caf50'}">${h.mensagens}</td>
                <td>${h.estacoes}</td>
                <td>${h.mensagens < 100 ? '⚠️ Baixo volume' : '✅ Normal'}</td>
            </tr>`).join("");

        const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="refresh" content="300">
    <style>
        body { font-family: 'Segoe UI', sans-serif; margin: 20px; background: #f5f7fa; color: #333; }
        .container { max-width: 1400px; margin: 0 auto; }
        
        /* Header com status do pipeline */
        .header { background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%); color: white; padding: 25px; border-radius: 12px; margin-bottom: 25px; }
        .header h1 { margin: 0 0 10px 0; }
        .timestamp { font-size: 12px; opacity: 0.9; margin-bottom: 15px; }
        .pipeline-status { display: inline-block; padding: 6px 15px; border-radius: 20px; font-weight: bold; background: ${pipelineHealth === 'HEALTHY' ? '#4caf50' : pipelineHealth === 'WARNING' ? '#ff9800' : pipelineHealth === 'ALERT' ? '#ffc107' : '#f44336'}; color: ${pipelineHealth === 'ALERT' ? '#333' : 'white'}; }
        
        /* Dashboard cards */
        .dashboard { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin-bottom: 30px; }
        .card { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); border-left: 4px solid #1a73e8; }
        .card .val { font-size: 28px; font-weight: bold; color: #1a73e8; display: block; margin-top: 10px; }
        .card .label { font-size: 13px; color: #666; text-transform: uppercase; }
        
        /* Tabelas */
        table { width: 100%; border-collapse: collapse; background: white; margin-bottom: 30px; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        th, td { border: 1px solid #e0e0e0; padding: 12px; text-align: left; }
        th { background: #f5f5f5; font-weight: 600; }
        tr:hover { background: #f9f9f9; }
        h2 { border-left: 5px solid #1a73e8; padding-left: 15px; margin-top: 30px; margin-bottom: 20px; color: #333; }
        h3 { margin: 20px 0 10px 0; color: #555; }
        
        .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; }
        .badge-critical { background: #f44336; color: white; }
        .badge-warning { background: #ff9800; color: white; }
        .badge-healthy { background: #4caf50; color: white; }
        
        .footer { text-align: center; margin-top: 40px; padding: 20px; color: #999; font-size: 12px; border-top: 1px solid #e0e0e0; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📊 Monitora+MT - Relatório de Inteligência Hidrológica</h1>
            <div class="timestamp">Gerado em: ${new Date().toLocaleString('pt-BR', LOCALE_OPTIONS)}</div>
            <div class="pipeline-status">${pipelineHealth} - ${healthMessage}</div>
        </div>

        <!-- Métricas do Pipeline Kafka -->
        <div class="dashboard">
            <div class="card">
                <div class="label">📨 Mensagens (última hora)</div>
                <div class="val">${resumoPipeline.mensagens_ultima_hora || 0}</div>
            </div>
            <div class="card">
                <div class="label">⏱️ Kafka Consumer Lag (P95)</div>
                <div class="val">${Math.round(saudeKafka?.p95_kafka_lag_sec || 0)}s</div>
                <div style="font-size: 12px; color: #666;">Máx: ${Math.round((saudeKafka?.max_kafka_lag_sec || 0) / 60)} min</div>
            </div>
            <div class="card">
                <div class="label">🏭 Estações Ativas (24h)</div>
                <div class="val">${resumoPipeline.estacoes_ativas_24h || 0}</div>
                <div style="font-size: 12px;">de ${resumoPipeline.total_estacoes || 0} total</div>
            </div>
            <div class="card">
                <div class="label">⚠️ Estações Offline</div>
                <div class="val" style="color: ${estacoesOffline.length > 0 ? '#f44336' : '#4caf50'}">${estacoesOffline.length}</div>
                <div style="font-size: 12px;">sem dados >2h</div>
            </div>
        </div>

        <div class="dashboard">
            <div class="card">
                <div class="label">🔄 Extractor Lag (médio)</div>
                <div class="val">${performanceExtractor?.lag_medio_minutos || 0} min</div>
                <div style="font-size: 12px;">Máx: ${performanceExtractor?.lag_maximo_minutos || 0} min</div>
            </div>
            <div class="card">
                <div class="label">📊 Total Registros (24h)</div>
                <div class="val">${saudeKafka?.total_registros_24h || 0}</div>
            </div>
            <div class="card">
                <div class="label">📈 Taxa de Atraso Kafka</div>
                <div class="val">${saudeKafka?.mensagens_atrasadas_10min || 0}</div>
                <div style="font-size: 12px;">msgs atrasadas >10min</div>
            </div>
            <div class="card">
                <div class="label">✅ Estações Ativas (15d)</div>
                <div class="val">${resumo.total_ativas || 0}</div>
            </div>
        </div>

        <h2>❌ Estações Offline (>2h sem dados)</h2>
        ${estacoesOffline.length === 0 ? '<p style="background: #e8f5e9; padding: 15px; border-radius: 8px;">✅ Nenhuma estação offline detectada!</p>' : `
        <table>
            <thead><tr><th>Código</th><th>Estação</th><th>Município</th><th>Último Dado</th><th>Offline (h)</th><th>Status</th></tr></thead>
            <tbody>${tabelaOffline}</tbody>
        </table>
        `}

        <h2>📈 Throughput do Pipeline (últimas 12 horas)</h2>
        <table>
            <thead><tr><th>Hora</th><th>Mensagens</th><th>Estações</th><th>Status</th></tr></thead>
            <tbody>${tabelaThroughput || '<tr><td colspan="4">Nenhum dado disponível</td></tr>'}</tbody>
        </table>

        <h2>⚠️ Sensores Possivelmente Travados</h2>
        <table>
            <thead><tr><th>Estação</th><th>Valor Constante</th><th>Status</th></tr></thead>
            <tbody>${tabelaCongelados || "<tr><td colspan='3'>Nenhum sensor travado detectado.</td></tr>"}</tbody>
        </table>

        <h2>👥 Detalhe de Estações Gêmeas</h2>
        <table>
            <thead><tr><th>#</th><th>Grupo</th><th>Qtde</th><th>Transmissoras</th><th>Espelhos</th></tr></thead>
            <tbody>${tabelaGemeas}</tbody>
        </table>

        <div class="footer">
            <p>Relatório gerado automaticamente | Monitora+MT Pipeline Health v2.0</p>
            <p>⚠️ Alertas: Lag >10min = WARNING | >30min = CRITICAL | Offline >2h = ALERTA</p>
        </div>
    </div>
</body>
</html>`;

        const outputPath = path.join(__dirname, "relatorio_hidrologico_tradicional.html");
        fs.writeFileSync(outputPath, html, "utf8");
        
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log(`✅ Relatório gerado com sucesso em ${elapsed}s`);
        console.log(`📊 Pipeline Health: ${pipelineHealth} - ${healthMessage}`);
        console.log(`📁 Arquivo: ${outputPath}`);
        
    } catch (err) {
        console.error("❌ Erro na geração do relatório:", err);
    } finally {
        await pool.end();
    }
}

gerarRelatorio();