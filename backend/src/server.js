const http = require('http');
const env = require('./config/environment');
const { initSocket } = require('./config/socket');
const { startAlertScanner, scanExpiringBatches } = require('./jobs/alertScanner');
const app = require('./app');

const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`StockPilot API listening on http://localhost:${env.port}`);
  scanExpiringBatches();
  startAlertScanner();
});
