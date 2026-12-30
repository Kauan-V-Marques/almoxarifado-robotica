import { readdirSync, readFileSync } from 'node:fs';

import pg from 'pg';
import { afterAll, expect, it } from 'vitest';

import { createDatabase } from '../src/db/client.js';
import { prepareDatabase } from '../src/db/migrate.js';
import { users } from '../src/db/schema.js';
import { CAPTAIN, createEmptyDatabase, createTestContext, login } from './helpers.js';

const cleanups: Array<() => Promise<void>> = [];
afterAll(async () => {
  for (const cleanup of cleanups) await cleanup();
});

it('várias réplicas subindo juntas preparam o banco uma vez só', async () => {
  const database = await createEmptyDatabase();
  // Cada "réplica" tem o próprio pool de conexões, como pods diferentes
  const replicas = Array.from({ length: 4 }, () => createDatabase(database.url));
  // Fecha as conexões antes de apagar o banco
  cleanups.push(...replicas.map(({ pool }) => () => pool.end()), database.drop);

  const results = await Promise.all(replicas.map(({ db }) => prepareDatabase(db, { seedDemo: true })));

  expect(results.filter((r) => r.seeded)).toHaveLength(1);
  expect(await replicas[0]!.db.$count(users)).toBe(3);
});

it('a migration dos estoques preserva as peças e as contas que já existiam', async () => {
  const database = await createEmptyDatabase();
  const client = new pg.Client({ connectionString: database.url });
  await client.connect();
  cleanups.push(() => client.end(), database.drop);
  const run = async (file: string) => {
    for (const statement of readFileSync(`drizzle/${file}`, 'utf8').split('--> statement-breakpoint')) {
      await client.query(statement);
    }
  };

  await run('0000_inicial.sql');
  await run('0001_contas_reais.sql');
  await client.query("INSERT INTO users (name, email, role) VALUES ('Capitão', 'c@equipe.com', 'captain')");
  await client.query("INSERT INTO components (name, sku, category, quantity, location) VALUES ('ESP32', 'ESP-32', 'controlador', 4, 'A1')");
  await run('0002_estoques_e_contas.sql');

  const { rows } = await client.query('SELECT c.sku, s.name FROM components c JOIN stocks s ON s.id = c.stock_id');
  expect(rows).toEqual([{ sku: 'ESP-32', name: 'Eletrônica' }]);
  expect((await client.query('SELECT role, blocked_at FROM users')).rows).toEqual([{ role: 'captain', blocked_at: null }]);
  expect((await client.query('SELECT name FROM stocks')).rowCount).toBe(7);

  await run('0003_membros_por_categoria.sql');
  await run('0004_permissoes.sql');
  expect((await client.query('SELECT permissions FROM users')).rows).toEqual([{ permissions: ['borrow', 'viewAllStocks'] }]);
});

it('a migration do prazo estendido preserva os empréstimos que já existiam', async () => {
  const database = await createEmptyDatabase();
  const client = new pg.Client({ connectionString: database.url });
  await client.connect();
  cleanups.push(() => client.end(), database.drop);
  const files = readdirSync('drizzle').filter((file) => file.endsWith('.sql')).sort();
  const run = async (file: string) => {
    for (const statement of readFileSync(`drizzle/${file}`, 'utf8').split('--> statement-breakpoint')) await client.query(statement);
  };

  for (const file of files.filter((name) => name < '0008')) await run(file);
  await client.query("INSERT INTO users (name, email, role) VALUES ('Ana', 'a@equipe.com', 'member')");
  await client.query("INSERT INTO components (stock_id, name, sku, category, quantity, location) VALUES (1, 'ESP32', 'ESP-32', 'controlador', 4, 'A1')");
  await client.query("INSERT INTO loans (component_id, user_id, quantity, purpose, due_at) VALUES (1, 1, 2, 'Robô', now() + interval '3 days'), (1, 1, 1, 'Teste', now())");
  const before = (await client.query('SELECT * FROM loans ORDER BY id')).rows;
  await run(files.find((name) => name.startsWith('0008'))!);

  expect((await client.query('SELECT * FROM loans ORDER BY id')).rows).toEqual(before.map((loan) => ({ ...loan, renewals: 0 })));
});

it('atrás do Ingress, o limite de login vale por cliente (X-Forwarded-For)', async () => {
  const ctx = await createTestContext({ loginRateLimit: 2, trustProxy: true });
  cleanups.push(ctx.close);
  const attempt = (ip: string) =>
    ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { 'x-forwarded-for': ip },
      payload: { email: CAPTAIN, password: 'chute' },
    });

  const first = [];
  for (let i = 0; i < 3; i++) first.push((await attempt('203.0.113.7')).statusCode);

  expect(first).toEqual([401, 401, 429]);
  // Outro cliente, mesmo proxy: não herda o bloqueio
  expect((await attempt('198.51.100.20')).statusCode).toBe(401);
});

it('o banco reiniciando não derruba a API: as conexões ociosas caem e são refeitas', async () => {
  const ctx = await createTestContext();
  cleanups.push(ctx.close);
  await login(ctx.app, CAPTAIN); // deixa conexões abertas e ociosas no pool

  // Simula o PostgreSQL reiniciando: derruba todas as conexões da API
  const admin = new pg.Client({ connectionString: ctx.db.$client.options.connectionString });
  await admin.connect();
  await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()');
  await admin.end();
  await new Promise((resolve) => setTimeout(resolve, 200));

  const { token } = await login(ctx.app, CAPTAIN);
  expect(token).toBeTruthy();
});
