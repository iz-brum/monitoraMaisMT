const util = require("util");
const { createLogger, format, transports } = require("winston");
const {
    bold,
    cyan,
    dim,
    green,
    red,
    yellow,
} = require("colorette");
const { logLevel: kafkaLogLevel } = require("kafkajs");

const levels = {
    fatal: 0,
    error: 1,
    warn: 2,
    info: 3,
    debug: 4,
};

function normalizeLevel(level) {
    if (!level) return "info";
    const normalized = String(level).toLowerCase();
    return Object.prototype.hasOwnProperty.call(levels, normalized)
        ? normalized
        : "info";
}

function colorizeLevel(level) {
    const padded = String(level).toUpperCase().padEnd(5, " ");

    switch (level) {
        case "fatal":
            return bold(red(padded));
        case "error":
            return red(padded);
        case "warn":
            return yellow(padded);
        case "debug":
            return cyan(padded);
        case "info":
        default:
            return green(padded);
    }
}

function formatMetadata(meta) {
    if (meta === undefined || meta === null) return "";

    const inspected = util.inspect(meta, {
        depth: 8,
        colors: true,
        compact: false,
        breakLength: 100,
        sorted: true,
    });

    return inspected
        .split("\n")
        .map((line) => `${dim("    ")}${line}`)
        .join("\n");
}

const logger = createLogger({
    levels,
    level: normalizeLevel(process.env.LOG_LEVEL || "info"),
    format: format.combine(
        format.timestamp({ format: "YYYY-MM-DD HH:mm:ss.SSS" }),
        format.printf((info) => {
            const ts = dim(`[${info.timestamp}]`);
            const lvl = colorizeLevel(info.level);
            const message = info.message || "";
            const metaBlock = formatMetadata(info.meta);

            if (metaBlock) {
                return `${ts} ${lvl} ${message}\n${metaBlock}`;
            }

            return `${ts} ${lvl} ${message}`;
        })
    ),
    transports: [new transports.Console()],
});

function log(level, message, meta) {
    logger.log({
        level: normalizeLevel(level),
        message,
        meta,
    });
}

function mapKafkaLevel(level) {
    switch (level) {
        case kafkaLogLevel.ERROR:
            return "error";
        case kafkaLogLevel.WARN:
            return "warn";
        case kafkaLogLevel.DEBUG:
            return "debug";
        case kafkaLogLevel.INFO:
        default:
            return "info";
    }
}

function createKafkaLogCreator() {
    return (level) => {
        return ({ namespace, log: kafkaPayload }) => {
            const payload = kafkaPayload || {};
            const { message, ...rest } = payload;

            log(
                mapKafkaLevel(level),
                `[kafkajs:${namespace}] ${message || "event"}`,
                Object.keys(rest).length ? rest : undefined
            );
        };
    };
}

module.exports = {
    log,
    createKafkaLogCreator,
};
