import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import type { Database } from '../src/db/client.js';
import { loadEnv } from '../src/env.js';
import { createTestContext, type TestContext } from './helpers.js';

const env = loadEnv({ JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres', NODE_ENV: 'test' });

describe('health checks com o banco no ar', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestContext();
  });
  afterAll(async () => ctx.close());

  it('liveness e readiness respondem 200', async () => {
    const live = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    const ready = await ctx.app.inject({ method: 'GET', url: '/api/health/ready' });

    expect(live.statusCode).toBe(200);
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual({ status: 'ok', database: 'ok' });
  });
});

describe('health checks sem banco', () => {
  it('readiness responde 503, mas a liveness continua 200 (o pod não é reiniciado à toa)', async () => {
    const offline = {
      execute: async () => {
        throw new Error('connect ECONNREFUSED');
      },
    } as unknown as Database;
    const app = await buildApp(offline, env);

    const live = await app.inject({ method: 'GET', url: '/api/health' });
    const ready = await app.inject({ method: 'GET', url: '/api/health/ready' });

    expect(live.statusCode).toBe(200);
    expect(ready.statusCode).toBe(503);
    expect(ready.json()).toEqual({ status: 'unavailable', database: 'unreachable' });
    await app.close();
  });

  it('a liveness diz qual commit está publicado', async () => {
    const env = loadEnv({ JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres', NODE_ENV: 'test', RENDER_GIT_COMMIT: 'abc123' });
    const app = await buildApp({} as Database, env, { mailer: null, google: null });
    expect((await app.inject({ method: 'GET', url: '/api/health' })).json()).toEqual({ status: 'ok', version: 'abc123' });
    await app.close();
  });

  it('CORS libera cada origem configurada, inclusive depois de uma vírgula com espaço', async () => {
    const app = await buildApp(
      {} as Database,
      loadEnv({
        JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
        NODE_ENV: 'test',
        CORS_ORIGIN: 'http://localhost:5173, https://almox.example.com',
      }),
    );
    const allowed = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { origin: 'https://almox.example.com' },
    });
    const blocked = await app.inject({ method: 'GET', url: '/api/health', headers: { origin: 'https://evil.example' } });

    expect(allowed.headers['access-control-allow-origin']).toBe('https://almox.example.com');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
    await app.close();
  });
});
