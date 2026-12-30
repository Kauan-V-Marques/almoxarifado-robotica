import { DEFAULT_STOCKS, type Stock } from '@almox/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ANA, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

let ctx: TestContext;
let captain: Record<string, string>;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
});

const list = async (headers = captain) =>
  (await ctx.app.inject({ method: 'GET', url: '/api/stocks', headers })).json() as Stock[];
const send = (method: 'POST' | 'PUT' | 'DELETE', id: number | '', name?: string, headers = captain) =>
  ctx.app.inject({ method, url: `/api/stocks${id && `/${id}`}`, headers, payload: name === undefined ? undefined : { name } });

describe('estoques', () => {
  it('já vêm criados, com a contagem de peças, e o membro também vê', async () => {
    const { auth } = await login(ctx.app, ANA);
    const stocks = await list(auth);

    expect(stocks.map((s) => s.name).sort()).toEqual([...DEFAULT_STOCKS].sort());
    expect(stocks.find((s) => s.name === 'Eletrônica')!.components).toBe(5);
    expect(stocks.find((s) => s.name === 'Gestão')!.components).toBe(0);
  });

  it('o capitão cria, renomeia e exclui; nome repetido é recusado mesmo com outra caixa', async () => {
    const created = await send('POST', '', '  Mini combate ');
    const { id } = created.json() as Stock;

    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({ id, name: 'Mini combate', components: 0 });
    expect((await send('POST', '', 'mini COMBATE')).statusCode).toBe(409);
    expect((await send('PUT', id, 'Sumô')).statusCode).toBe(409);
    expect((await send('PUT', id, 'Drone')).json()).toMatchObject({ id, name: 'Drone' });
    expect((await send('DELETE', id)).statusCode).toBe(204);
    expect((await send('DELETE', id)).statusCode).toBe(404);
    expect((await send('PUT', id, 'Outro')).statusCode).toBe(404);
  });

  it('estoque com peças não pode ser excluído', async () => {
    const response = await send('DELETE', await ctx.stockId('Eletrônica'));
    expect(response.statusCode).toBe(422);
    expect(response.json().error).toContain('5 componente(s)');
  });

  it('membro não cria, não renomeia e não exclui', async () => {
    const { auth } = await login(ctx.app, ANA);
    const id = await ctx.stockId('Gestão');
    expect((await send('POST', '', 'Meu', auth)).statusCode).toBe(403);
    expect((await send('PUT', id, 'Meu', auth)).statusCode).toBe(403);
    expect((await send('DELETE', id, undefined, auth)).statusCode).toBe(403);
  });
});
