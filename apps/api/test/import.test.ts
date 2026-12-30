import type { ComponentItem, ImportResult, Permission, Stock } from '@almox/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ANA, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

type Headers = Record<string, string>;
let ctx: TestContext;
let captain: Headers;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
});

const get = async <T>(url: string) => (await ctx.app.inject({ method: 'GET', url, headers: captain })).json() as T;
const send = (rows: object[], dryRun = false, headers = captain) =>
  ctx.app.inject({ method: 'POST', url: '/api/components/import', headers, payload: { rows, dryRun } });
const actions = (response: { json: () => unknown }) => (response.json() as ImportResult).rows.map((r) => r.action);

const ROWS = [
  { ref: 'Linha 2', stock: 'eletronica', name: 'ESP32 DevKit V1', quantity: 9 },
  { ref: 'Linha 3', stock: 'Drone', name: 'Hélice 5 pol', quantity: 8, location: 'Caixa 4' },
];

describe('importação de planilha', () => {
  it('a simulação mostra o resultado sem gravar; depois grava, e repetir não muda nada', async () => {
    const before = await get<ComponentItem[]>('/api/components');
    const dry = await send(ROWS, true);
    expect(dry.json()).toMatchObject({ rows: [{ action: 'update' }, { action: 'create' }], newStocks: ['Drone'] });
    expect(await get('/api/components')).toEqual(before);

    expect((await send(ROWS)).statusCode).toBe(200);
    const after = await get<ComponentItem[]>('/api/components');
    expect(after).toHaveLength(before.length + 1);
    expect(after.find((c) => c.sku === 'MCU-ESP32')).toMatchObject({ quantity: 9, onLoan: 2, location: 'Armário 1' });
    expect(after.find((c) => c.stockName === 'Drone')).toMatchObject({ sku: 'HELICE-5-POL', quantity: 8, location: 'Caixa 4' });
    expect(actions(await send(ROWS))).toEqual(['same', 'same']);
  });

  it('com uma linha errada não grava nenhuma, e diz qual é', async () => {
    const response = await send([ROWS[1]!, { ...ROWS[0]!, quantity: 1 }]);

    expect(response.statusCode).toBe(422);
    expect(response.json().details).toEqual({ 'Linha 2': [expect.stringContaining('emprestada')] });
    expect((await get<Stock[]>('/api/stocks')).some((s) => s.name === 'Drone')).toBe(false);
  });

  it('segue as permissões de quem importa', async () => {
    const { auth, user } = await ctx.app
      .inject({ method: 'POST', url: '/api/auth/login', payload: { email: ANA, password: 'robotica123' } })
      .then((r) => ({ auth: { authorization: `Bearer ${r.json().accessToken}` }, user: r.json().user }));
    const allow = (...permissions: Permission[]) =>
      ctx.app.inject({ method: 'PATCH', url: `/api/members/${user.id}`, headers: captain, payload: { permissions } });

    expect((await send(ROWS, true, auth)).statusCode).toBe(403);
    await allow('viewAllStocks', 'createComponents');
    expect(actions(await send([ROWS[0]!, ROWS[1]!, { ...ROWS[1]!, stock: 'Hockey' }], true, auth))).toEqual(['error', 'error', 'create']);
    await allow('createComponents', 'editComponents');
    const hidden = await send([ROWS[0]!, { ...ROWS[1]!, stock: 'Hockey' }], true, auth);
    expect(actions(hidden)).toEqual(['update', 'error']);
    expect((hidden.json() as ImportResult).rows[1]!.message).toContain('não tem acesso');
  });

  it('aceita uma planilha grande e recusa vazia ou acima do limite', async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `Linha ${i + 2}`, stock: 'Gestão', name: `Peça ${i}`, quantity: 1 }));
    expect((await send(many(2000))).statusCode).toBe(200);
    expect(await get<ComponentItem[]>(`/api/components?stockId=${await ctx.stockId('Gestão')}`)).toHaveLength(2000);
    expect((await send(many(2001))).statusCode).toBe(400);
    expect((await send([])).statusCode).toBe(400);
  });
});
