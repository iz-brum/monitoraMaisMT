const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT || 5433),
    database: process.env.PGDATABASE || "monitoramt",
    user: process.env.PGUSER || "monitoramt_user",
    password: process.env.PGPASSWORD || "monitoramt_pass",
});

module.exports = pool;