const { Pool } = require('pg');

// Render's managed Postgres requires SSL; local Postgres usually doesn't.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

module.exports = { query: (text, params) => pool.query(text, params), pool };
