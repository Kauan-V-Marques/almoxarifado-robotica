import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import type { Database } from '../src/db/client.js';
import { loadEnv } from '../src/env.js';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
const online = { execute: async () => [] } as unknown as Database;

describe('API servindo o build do front (WEB_DIST_DIR)', () => {
  let dist: string;
  let app: FastifyInstance;

  beforeAll(async () => {
    dist = mkdtempSync(path.join(tmpdir(), 'almox-web-'));
    mkdirSync(path.join(dist, 'assets'));
    writeFileSync(path.join(dist, 'index.html'), '<!doctype html><div id="root"></div>');
    writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'console.log("app")');
    writeFileSync(path.join(dist, 'favicon.svg'), '<svg/>');
    app = await buildApp(online, loadEnv({ JWT_SECRET: SECRET, NODE_ENV: 'test', WEB_DIST_DIR: dist }));
  });

  afterAll(async () => {
    await app.close();
    rmSync(dist, { recursive: true, force: true });
  });

  it('a raiz e as rotas do React devolvem o index.html sem cache', async () => {
    for (const url of ['/', '/inventory', '/loans/42?tab=history']) {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode, url).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.headers['cache-control']).toBe('no-cache');
      expect(response.body).toContain('id="root"');
    }
  });

  it('assets com hash ficam em cache para sempre; os outros arquivos não', async () => {
    const asset = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const icon = await app.inject({ method: 'GET', url: '/favicon.svg' });
    expect(icon.statusCode).toBe(200);
    expect(icon.headers['cache-control']).toBe('no-cache');
  });

  it('arquivo inexistente é 404, não o index.html', async () => {
    const response = await app.inject({ method: 'GET', url: '/assets/versao-antiga.js' });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain('id="root"');
  });

  it('rotas /api continuam funcionando e as inexistentes respondem 404 em JSON', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/health' })).json()).toEqual({ status: 'ok' });

    const missing = await app.inject({ method: 'GET', url: '/api/nao-existe' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'Rota não encontrada.' });

    const post = await app.inject({ method: 'POST', url: '/qualquer' });
    expect(post.statusCode).toBe(404);
    expect(post.json()).toEqual({ error: 'Rota não encontrada.' });
  });

  it('sem index.html na pasta, a API recusa subir com uma mensagem clara', async () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'almox-vazio-'));
    try {
      await expect(
        buildApp(online, loadEnv({ JWT_SECRET: SECRET, NODE_ENV: 'test', WEB_DIST_DIR: empty })),
      ).rejects.toThrow(/index\.html/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe('sem WEB_DIST_DIR', () => {
  it('a API não serve o site: a raiz é 404', async () => {
    const app = await buildApp(online, loadEnv({ JWT_SECRET: SECRET, NODE_ENV: 'test' }));
    expect((await app.inject({ method: 'GET', url: '/' })).statusCode).toBe(404);
    await app.close();
  });
});
