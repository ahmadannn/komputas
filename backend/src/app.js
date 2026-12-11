const http = require('node:http');
const { JsonStore } = require('./db/store');
const { createApiHandler } = require('./routes/api');
const config = require('./config');

function createApp(options = {}) {
  const dbPath = options.dbFilePath || config.dbFilePath;
  const store = new JsonStore(dbPath);
  const handler = createApiHandler(store);
  const server = http.createServer(handler);
  return { server, store };
}

module.exports = {
  createApp
};
