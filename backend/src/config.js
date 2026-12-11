const path = require('node:path');

module.exports = {
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0',
  tokenSecret: process.env.TOKEN_SECRET || 'stock-ai-management-dev-secret-2026',
  tokenTtlMs: 24 * 60 * 60 * 1000,
  dbFilePath: process.env.DB_FILE_PATH || path.join(__dirname, '..', 'data', 'db.json'),
  corsOrigin: process.env.CORS_ORIGIN || '*'
};
