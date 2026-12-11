const config = require('./config');
const { createApp } = require('./app');

const { server } = createApp();

server.listen(config.port, config.host, () => {
  console.log(`Stock AI Management Back-end API listening on http://localhost:${config.port}`);
});
