import type { Loan, Member } from '@almox/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { users } from '../src/db/schema.js';
import { ANA, BRUNO, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

let ctx: TestContext;
let captain: Record<string, string>;
beforeAll(async () => {
  ctx = await createTestContext({ env: { CAPTAIN_EMAIL: CAPTAIN } });
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
});

const list = async () =>
  (await ctx.app.inject({ method: 'GET', url: '/api/members', headers: captain })).json() as Member[];
const find = async (email: string) => (await list()).find((m) => m.email === email)!;
const patch = (id: number, payload: object, headers = captain) =>
  ctx.app.inject({ method: 'PATCH', url: `/api/members/${id}`, headers, payload });
const remove = (id: number, headers = captain) =>
  ctx.app.inject({ method: 'DELETE', url: `/api/members/${id}`, headers });
const members = (headers: Record<string, string>) =>
  ctx.app.inject({ method: 'GET', url: '/api/members', headers });

async function returnAll(headers = captain) {
  const open = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=open', headers })).json() as Loan[];
  for (const loan of open) await ctx.app.inject({ method: 'POST', url: `/api/loans/${loan.id}/return`, headers });
}

describe('contas da equipe', () => {
  it('a lista mostra papel, bloqueio, empréstimos em aberto e o capitão principal, sem a senha', async () => {
    expect(await find(CAPTAIN)).toMatchObject({ role: 'captain', owner: true, blocked: false, openLoans: 1 });
    expect(await find(ANA)).toEqual({
      id: expect.any(Number),
      name: 'Ana Souza',
      email: ANA,
      role: 'member',
      owner: false,
      blocked: false,
      openLoans: 1,
      permissions: ['borrow', 'viewAllStocks', 'viewProjects'],
      stocks: [
        { id: await ctx.stockId('Eletrônica'), name: 'Eletrônica' },
        { id: await ctx.stockId('Seguidor de linha'), name: 'Seguidor de linha' },
      ],
    });
  });

  it('promover e rebaixar vale na hora, com o token que a pessoa já tinha', async () => {
    const ana = await login(ctx.app, ANA);
    const { id } = await find(ANA);

    expect((await members(ana.auth)).statusCode).toBe(403);
    expect((await patch(id, { role: 'captain' })).json()).toMatchObject({ role: 'captain' });
    expect((await members(ana.auth)).statusCode).toBe(200);
    await patch(id, { role: 'member' });
    expect((await members(ana.auth)).statusCode).toBe(403);
  });

  it('bloquear derruba a sessão e impede de entrar; desbloquear devolve o acesso', async () => {
    const ana = await login(ctx.app, ANA);
    const { id } = await find(ANA);

    expect((await patch(id, { blocked: true })).json()).toMatchObject({ blocked: true });
    const use = await ctx.app.inject({ method: 'GET', url: '/api/components', headers: ana.auth });
    const refresh = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      cookies: { almox_refresh: ana.refreshCookie },
    });
    const signIn = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: ANA, password: 'robotica123' },
    });
    expect(use.statusCode).toBe(401);
    expect(refresh.statusCode).toBe(401);
    expect(signIn.statusCode).toBe(403);
    expect(signIn.json().error).toContain('bloqueada');

    await patch(id, { blocked: false });
    await expect(login(ctx.app, ANA)).resolves.toHaveProperty('token');
  });

  it('apagar exige devolver as peças; o histórico fica, sem os dados pessoais', async () => {
    const bruno = await login(ctx.app, BRUNO);
    const { id } = await find(BRUNO);

    expect((await remove(id)).statusCode).toBe(422);
    await returnAll();
    expect((await remove(id)).statusCode).toBe(204);

    expect(await find(BRUNO)).toBeUndefined();
    expect((await members(bruno.auth)).statusCode).toBe(401);
    const [row] = await ctx.db.select().from(users).where(eq(users.id, id));
    expect(row).toMatchObject({ name: 'Conta apagada', passwordHash: null, googleSub: null });
    expect(row!.email).not.toBe(BRUNO);
    const returned = await ctx.app.inject({ method: 'GET', url: '/api/loans?status=returned', headers: captain });
    expect((returned.json() as Loan[]).filter((l) => l.user.name === 'Conta apagada')).toHaveLength(2);
    expect((await remove(id)).statusCode).toBe(404);
  });

  it('conta sem histórico some do banco', async () => {
    const payload = { name: 'Carla Dias', email: 'carla@almox.dev', password: 'senhaForte1' };
    const created = await ctx.app.inject({ method: 'POST', url: '/api/members', headers: captain, payload });
    const { id } = created.json() as Member;

    expect((await remove(id)).statusCode).toBe(204);
    expect(await ctx.db.$count(users, eq(users.id, id))).toBe(0);
  });

  it('ninguém mexe na própria conta nem na do capitão principal, e membro não mexe em nenhuma', async () => {
    const owner = await find(CAPTAIN);
    const ana = await find(ANA);
    const { auth } = await login(ctx.app, ANA);

    expect((await patch(ana.id, { role: 'captain' }, auth)).statusCode).toBe(403);
    expect((await remove(owner.id, auth)).statusCode).toBe(403);
    expect((await patch(owner.id, { role: 'member' })).statusCode).toBe(422);

    await patch(ana.id, { role: 'captain' });
    expect((await patch(ana.id, { role: 'member' }, auth)).statusCode).toBe(422);
    expect((await patch(owner.id, { blocked: true }, auth)).statusCode).toBe(422);
    expect((await remove(owner.id, auth)).statusCode).toBe(422);
    expect((await patch(ana.id, {})).statusCode).toBe(400);
  });

  it('o capitão define as categorias de qualquer conta, inclusive a própria; excluir a categoria tira as pessoas dela', async () => {
    const [combate, sumo] = [await ctx.stockId('Combate'), await ctx.stockId('Sumô Jr')];
    const names = (member: Member) => member.stocks.map((s) => s.name);
    const [ana, owner] = [await find(ANA), await find(CAPTAIN)];

    expect(names((await patch(ana.id, { stockIds: [sumo, combate, combate] })).json())).toEqual(['Combate', 'Sumô Jr']);
    expect(names((await patch(owner.id, { stockIds: [combate] })).json())).toEqual(['Combate']);
    expect((await patch(ana.id, { stockIds: [999_999] })).statusCode).toBe(409);
    expect(names(await find(ANA))).toEqual(['Combate', 'Sumô Jr']);

    await ctx.app.inject({ method: 'DELETE', url: `/api/stocks/${combate}`, headers: captain });
    expect(names(await find(ANA))).toEqual(['Sumô Jr']);
    expect(names((await patch(ana.id, { stockIds: [] })).json())).toEqual([]);
    expect((await patch(999_999, { stockIds: [] })).statusCode).toBe(404);
  });

  it('dois capitães que se rebaixam ao mesmo tempo: só um consegue', async () => {
    const [ana, bruno] = [await find(ANA), await find(BRUNO)];
    await patch(ana.id, { role: 'captain' });
    await patch(bruno.id, { role: 'captain' });
    const [a, b] = [(await login(ctx.app, ANA)).auth, (await login(ctx.app, BRUNO)).auth];

    const results = await Promise.all([patch(bruno.id, { role: 'member' }, a), patch(ana.id, { role: 'member' }, b)]);

    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 403]);
  });
});
