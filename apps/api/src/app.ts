import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';

import { authPlugin } from './auth/plugin.js';
import { type Google, googleClient } from './auth/google.js';
import { authRoutes } from './auth/routes.js';
import type { Database } from './db/client.js';
import type { Env } from './env.js';
import { registerErrorHandler } from './errors.js';
import { createMailer, type Mailer } from './mail.js';
import { componentPhotoRoutes } from './routes/component-photos.js';
import { importRoutes } from './routes/import.js';
import { inventoryRoutes } from './routes/inventory.js';
import { memberRoutes } from './routes/members.js';
import { projectRoutes } from './routes/projects.js';
import { stockRoutes } from './routes/stocks.js';
import { registerWebApp } from './web.js';

/** Serviços externos; os testes passam versões falsas. */
export interface Services {
  mailer?: Mailer | null;
  google?: Google | null;
}

export async function buildApp(db: Database, env: Env, services: Services = {}) {
  const app = Fastify({
    // Em produção, só avisos e erros (ex.: e-mail que não saiu), sem uma linha por requisição
    logger: env.NODE_ENV === 'test' ? false : { level: env.NODE_ENV === 'development' ? 'info' : 'warn' },
    trustProxy: env.TRUST_PROXY,
  });

  registerErrorHandler(app);
  await app.register(cors, { origin: env.CORS_ORIGIN, credentials: true });
  await app.register(cookie);
  // global: false = só as rotas que pedirem (o login) têm limite de tentativas
  await app.register(rateLimit, { global: false });
  await app.register(authPlugin, { secret: env.JWT_SECRET, db });

  // Liveness: o processo está de pé (não depende do banco, para o orquestrador não
  // reiniciar a API só porque o PostgreSQL está fora por alguns segundos).
  app.get('/api/health', async () => ({ status: 'ok', version: env.RENDER_GIT_COMMIT }));
  // Readiness: só recebe tráfego quando o banco responde.
  app.get('/api/health/ready', async (request, reply) => {
    try {
      await db.execute(sql`select 1`);
      return { status: 'ok', database: 'ok' };
    } catch (error) {
      request.log.warn({ err: error }, 'readiness: banco indisponível');
      return reply.status(503).send({ status: 'unavailable', database: 'unreachable' });
    }
  });
  await app.register(
    authRoutes(db, {
      secureCookies: env.NODE_ENV === 'production',
      loginRateLimit: env.LOGIN_RATE_LIMIT,
      emailRateLimit: env.EMAIL_RATE_LIMIT,
      appUrl: env.APP_URL,
      captainEmail: env.CAPTAIN_EMAIL,
      mailer: services.mailer === undefined ? createMailer(env) : services.mailer,
      google: services.google === undefined ? googleClient(env) : services.google,
    }),
    { prefix: '/api/auth' },
  );
  await app.register(memberRoutes(db, env.CAPTAIN_EMAIL), { prefix: '/api/members' });
  await app.register(stockRoutes(db), { prefix: '/api/stocks' });
  const filesQuota = env.FILES_QUOTA_MB * 1024 * 1024;
  await app.register(projectRoutes(db, filesQuota), { prefix: '/api/projects' });
  await app.register(componentPhotoRoutes(db, filesQuota), { prefix: '/api/components' });
  await app.register(importRoutes(db), { prefix: '/api/components/import' });
  await app.register(inventoryRoutes(db), { prefix: '/api' });

  if (env.WEB_DIST_DIR) await registerWebApp(app, env.WEB_DIST_DIR);

  return app;
}
