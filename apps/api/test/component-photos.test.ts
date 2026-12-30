import type { ComponentItem, Member, Permission } from '@almox/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ANA, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

type Headers = Record<string, string>;
let ctx: TestContext;
let captain: Headers;
let ana: Headers;
beforeAll(async () => {
  ctx = await createTestContext({ env: { FILES_QUOTA_MB: '1' } });
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
  ana = (await login(ctx.app, ANA)).auth;
});

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(200, 7)]);
const list = async () => (await ctx.app.inject({ method: 'GET', url: '/api/components', headers: captain })).json() as ComponentItem[];
const part = async (stock: string) => (await list()).find((c) => c.stockName === stock)!;
const put = (id: number, data: Buffer, headers = captain) =>
  ctx.app.inject({ method: 'PUT', url: `/api/components/${id}/photo`, headers: { ...headers, 'content-type': 'application/octet-stream' }, payload: data });
const view = (id: number, photoId: number, headers = captain) =>
  ctx.app.inject({ method: 'GET', url: `/api/components/${id}/photo/${photoId}`, headers });
const allow = async (...permissions: Permission[]) => {
  const members = (await ctx.app.inject({ method: 'GET', url: '/api/members', headers: captain })).json() as Member[];
  const id = members.find((m) => m.email === ANA)!.id;
  await ctx.app.inject({ method: 'PATCH', url: `/api/members/${id}`, headers: captain, payload: { permissions } });
};

describe('foto da peça', () => {
  it('guarda, troca e tira, sem mexer no resto da peça', async () => {
    const before = await part('Sumô');
    const first = (await put(before.id, PNG)).json() as ComponentItem;
    expect(first).toEqual({ ...before, photoId: expect.any(Number) });
    const image = await view(before.id, first.photoId!);
    expect(image.rawPayload.equals(PNG)).toBe(true);
    expect(image.headers['content-type']).toBe('image/png');

    const second = (await put(before.id, PNG)).json() as ComponentItem;
    expect(second.photoId).not.toBe(first.photoId);
    expect((await view(before.id, first.photoId!)).statusCode).toBe(404);

    const { stockId, name, sku, category, quantity, minQuantity, location } = before;
    const edited = await ctx.app.inject({ method: 'PUT', url: `/api/components/${before.id}`, headers: captain, payload: { stockId, name, sku, category, quantity, minQuantity, location } });
    expect(edited.json().photoId).toBe(second.photoId);

    const removed = await ctx.app.inject({ method: 'DELETE', url: `/api/components/${before.id}/photo`, headers: captain });
    expect(removed.json()).toEqual(before);
  });

  it('recusa o que não é imagem, o que é grande demais e o que não cabe no espaço', async () => {
    const { id } = await part('Sumô');
    expect((await put(id, Buffer.from('<svg onload=alert(1)>'))).statusCode).toBe(422);
    expect((await put(id, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]))).statusCode).toBe(413);
    const full = await put(id, Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]));
    expect(full.statusCode).toBe(413);
    expect(full.json().error).toContain('Acabou o espaço');
    expect((await part('Sumô')).photoId).toBeNull();
  });

  it('segue as permissões e os estoques que a pessoa vê', async () => {
    const [own, hidden] = [await part('Eletrônica'), await part('Sumô')];
    await allow('viewAllStocks');
    expect((await put(own.id, PNG, ana)).statusCode).toBe(403);

    // Quem só cadastra põe a primeira foto, mas não troca
    await allow('createComponents');
    const { photoId } = (await put(own.id, PNG, ana)).json() as ComponentItem;
    expect((await view(own.id, photoId!, ana)).statusCode).toBe(200);
    expect((await put(own.id, PNG, ana)).statusCode).toBe(403);

    await allow('editComponents');
    expect((await put(own.id, PNG, ana)).statusCode).toBe(200);
    expect((await put(hidden.id, PNG, ana)).statusCode).toBe(404);
    const other = (await put(hidden.id, PNG)).json() as ComponentItem;
    expect((await view(hidden.id, other.photoId!, ana)).statusCode).toBe(404);
    expect((await view(own.id, other.photoId!, ana)).statusCode).toBe(404);
  });
});
