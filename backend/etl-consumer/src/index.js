require("dotenv").config();
const { Kafka } = require("kafkajs");
const { Pool } = require("pg");
const { log } = require("../../extractor-service/src/utils/logger");
const { parseStationAndTelemetry } = require("./utils/telemetry-parser");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || `postgres://${process.env.PGUSER}:${process.env.PGPASSWORD}@${process.env.PGHOST}:${process.env.PGPORT || 5432}/${process.env.PGDATABASE}`,
    max: 20,
});

const kafka = new Kafka({
    clientId: process.env.KAFKA_CLIENT_ID || "etl-consumer",
    brokers: process.env.KAFKA_BROKERS.split(",")
});

async function processBatch(messages) {
    const allRecords = [];
    let totalRegistros = 0;
    let totalIgnorados = 0;
    
    for (const message of messages) {
        try {
            const payload = JSON.parse(message.value.toString());
            const records = payload.data?.items || [];
            totalRegistros += records.length;
            
            for (const raw of records) {
                const parsed = parseStationAndTelemetry(raw, payload.metadata?.collectedAt);
                if (parsed && parsed.telemetry.measuredAt) {
                    allRecords.push([
                        parsed.station.codigo,
                        parsed.telemetry.measuredAt,
                        parsed.telemetry.nivelM ?? null,
                        parsed.telemetry.chuvaMm ?? null,
                        parsed.telemetry.vazaoM3s ?? null,
                        parsed.telemetry.collectedAt || new Date(),
                        parsed.telemetry.apiUpdatedAt || new Date()
                    ]);
                } else {
                    totalIgnorados++;
                }
            }
        } catch (err) {
            log("ERROR", `Erro: ${err.message}`);
            totalIgnorados++;
        }
    }
    
    if (allRecords.length === 0) {
        return { totalRegistros, valid: 0, ignored: totalIgnorados };
    }
    
    // Insere em BATCH
    let inserted = 0;
    const batchSize = 500;
    
    for (let i = 0; i < allRecords.length; i += batchSize) {
        const batch = allRecords.slice(i, i + batchSize);
        const placeholders = batch.map((_, idx) => 
            `($${idx * 7 + 1}, $${idx * 7 + 2}, $${idx * 7 + 3}, $${idx * 7 + 4}, $${idx * 7 + 5}, $${idx * 7 + 6}, $${idx * 7 + 7})`
        ).join(',');
        
        try {
            const result = await pool.query(`
                INSERT INTO telemetria_series 
                (station_codigo, timestamp, nivel_m, chuva_mm, vazao_m3s, collected_at, api_updated_at)
                VALUES ${placeholders}
                ON CONFLICT (station_codigo, timestamp) DO NOTHING
            `, batch.flat());
            inserted += result.rowCount;
        } catch (err) {
            // Fallback: insere um por um
            for (const record of batch) {
                try {
                    await pool.query(`
                        INSERT INTO telemetria_series 
                        (station_codigo, timestamp, nivel_m, chuva_mm, vazao_m3s, collected_at, api_updated_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7)
                        ON CONFLICT DO NOTHING
                    `, record);
                    inserted++;
                } catch (e) {}
            }
        }
    }
    
    return { totalRegistros, valid: inserted, ignored: totalRegistros - inserted + totalIgnorados };
}

async function start() {
    const consumer = kafka.consumer({ 
        groupId: process.env.KAFKA_GROUP_ID || "monitoramt-etl-group",
        maxBytesPerPartition: 10485760, // 10MB
        maxWaitTimeInMs: 5000, // Espera até 5s para juntar mensagens
        sessionTimeout: 30000,
        heartbeatInterval: 3000
    });
    
    await consumer.connect();
    await consumer.subscribe({ 
        topic: process.env.KAFKA_TOPIC || "ana.telemetria.raw", 
        fromBeginning: false 
    });
    
    console.log("🚀 Consumer BATCH iniciado");
    console.log("⏳ Aguardando acumular mensagens para processar em lote...");
    
    let batchAccumulator = [];
    let batchTimeout = null;
    
    // Processa o lote acumulado
    const flushBatch = async () => {
        if (batchAccumulator.length === 0) return;
        
        const messagesToProcess = [...batchAccumulator];
        batchAccumulator = [];
        
        const startTime = Date.now();
        const result = await processBatch(messagesToProcess);
        const duration = (Date.now() - startTime) / 1000;
        
        const timestamp = new Date().toTimeString().split(' ')[0];
        const status = result.ignored === 0 ? "✅" : "⚠️";
        console.log(
            `${status} [${timestamp}] Lote: ${messagesToProcess.length} msgs | ` +
            `Registros: ${result.totalRegistros} | Inseridos: ${result.valid} | ${duration.toFixed(2)}s`
        );
    };
    
    // Processa mensagens em background
    await consumer.run({
        eachMessage: async ({ message }) => {
            // Acumula mensagens
            batchAccumulator.push(message);
            
            // Se tiver 50 mensagens, processa imediatamente
            if (batchAccumulator.length >= 50) {
                if (batchTimeout) clearTimeout(batchTimeout);
                await flushBatch();
            } 
            // Se não, espera 2 segundos para juntar mais
            else {
                if (batchTimeout) clearTimeout(batchTimeout);
                batchTimeout = setTimeout(flushBatch, 2000);
            }
        }
    });
}

process.on("SIGINT", async () => {
    console.log("\n🛑 Desligando...");
    await pool.end();
    process.exit(0);
});

start().catch(console.error);