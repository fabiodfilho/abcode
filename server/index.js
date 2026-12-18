import { createApp } from './app.js';
import { config } from './config/env.js';
import { createDatabase } from './database/connection.js';
import { seedDatabase } from './database/seed.js';

const db = createDatabase(config.dbPath);
const { seeded } = seedDatabase(db);
if (seeded) {
  console.info('[abcode] Banco inicializado e populado com dados de demonstração.');
}

const app = createApp(db);

const server = app.listen(config.port, () => {
  console.info(`[abcode] Servidor rodando em http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
