import { buildApp } from './app.js';
import { promoteCaptain } from './auth/accounts.js';
import { createDatabase } from './db/client.js';
import { prepareDatabase } from './db/migrate.js';
import { loadEnv } from './env.js';

async function main() {
  const env = loadEnv();
  const { db, pool } = createDatabase(env.DATABASE_URL);

  // SEED_DEMO=true: com o banco vazio, carrega a equipe de exemplo (docker compose, Kubernetes de teste)
  const { seeded } = await prepareDatabase(db, { seedDemo: env.SEED_DEMO });
  if (seeded) console.log('Dados de exemplo carregados (senha: robotica123).');

  if (env.CAPTAIN_EMAIL) await promoteCaptain(db, env.CAPTAIN_EMAIL);

  const app = await buildApp(db, env);
  await app.listen({ port: env.PORT, host: env.HOST });
  console.log(`API ouvindo em http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`);

  let closing = false;
  const shutdown = async () => {
    // Um segundo sinal (Ctrl+C duas vezes, SIGTERM do orquestrador) não fecha tudo de novo
    if (closing) return;
    closing = true;
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
