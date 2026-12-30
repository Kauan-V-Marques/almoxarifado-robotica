import type { ComponentItem, Dashboard, Loan, Member, Permission, Stock } from '@almox/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ANA, BRUNO, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

type Headers = Record<string, string>;
let ctx: TestContext;
let captain: Headers;
let ana: Headers;
let anaId: number;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
  ana = (await login(ctx.app, ANA)).auth;
  anaId = ((await get('/api/members', captain)).json() as Member[]).find((m) => m.email === ANA)!.id;
});

const get = (url: string, headers: Headers) => ctx.app.inject({ method: 'GET', url, headers });
const send = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, headers: Headers, payload?: object) =>
  ctx.app.inject({ method, url, headers, payload });
const allow = (...permissions: Permission[]) => send('PATCH', `/api/members/${anaId}`, captain, { permissions });
const components = async (headers: Headers) => (await get('/api/components', headers)).json() as ComponentItem[];

async function newPart(stock: string) {
  const stockId = await ctx.stockId(stock);
  return { stockId, name: 'Servo', sku: 'SERVO', category: 'motor', quantity: 2, minQuantity: 0, location: 'B1' };
}

describe('permissões dos membros', () => {
  it('cada permissão libera a sua ação, na hora, e tirar volta a bloquear', async () => {
    const part = await newPart('Combate');
    const [first] = await components(captain);
    const edit = { ...part, sku: first!.sku, name: 'Editado', quantity: 50 };
    const bruno = ((await get('/api/loans?status=open', captain)).json() as Loan[]).find((l) => l.user.name === 'Bruno Lima')!;

    const actions: [Permission, () => Promise<{ statusCode: number }>, number][] = [
      ['createComponents', () => send('POST', '/api/components', ana, part), 201],
      ['editComponents', () => send('PUT', `/api/components/${first!.id}`, ana, edit), 200],
      ['manageStocks', () => send('POST', '/api/stocks', ana, { name: 'Drone' }), 201],
      ['viewAllLoans', () => get(`/api/loans/${bruno.id}`, ana), 200],
      ['returnAnyLoan', () => send('POST', `/api/loans/${bruno.id}/return`, ana), 200],
    ];
    for (const [permission, act, success] of actions) {
      await allow('viewAllStocks');
      expect((await act()).statusCode, `sem ${permission}`).toBe(403);
      await allow('viewAllStocks', permission);
      expect((await act()).statusCode, `com ${permission}`).toBe(success);
    }
  });

  it('sem "pegar emprestado" a pessoa ainda devolve o que já está com ela', async () => {
    await allow('viewAllStocks');
    const [part] = (await components(ana)).filter((c) => c.available > 0);
    const [mine] = (await get('/api/loans?status=open', ana)).json() as Loan[];

    const borrow = await send('POST', '/api/loans', ana, { componentId: part!.id, quantity: 1, purpose: 'Teste', days: 1 });
    expect(borrow.statusCode).toBe(403);
    expect((await send('POST', `/api/loans/${mine!.id}/return`, ana)).statusCode).toBe(200);
  });

  it('sem "ver todos os estoques", só enxerga e mexe nos das categorias dela', async () => {
    const hidden = (await components(captain)).find((c) => c.stockName === 'Sumô' && c.available > 0)!;
    await allow('borrow', 'createComponents', 'editComponents');

    const stocks = (await get('/api/stocks', ana)).json() as Stock[];
    expect(stocks.map((s) => s.name)).toEqual(['Eletrônica', 'Seguidor de linha']);
    expect(new Set((await components(ana)).map((c) => c.stockName))).toEqual(new Set(['Eletrônica', 'Seguidor de linha']));
    expect((await get(`/api/components?stockId=${hidden.stockId}`, ana)).json()).toEqual([]);
    const { lowStock } = (await get('/api/dashboard', ana)).json() as Dashboard;
    expect(lowStock.some((c) => c.stockName === 'Sumô')).toBe(false);

    const borrow = { componentId: hidden.id, quantity: 1, purpose: 'Teste', days: 1 };
    expect((await send('POST', '/api/loans', ana, borrow)).statusCode).toBe(404);
    expect((await send('POST', '/api/components', ana, await newPart('Sumô'))).statusCode).toBe(404);
    const move = { ...(await newPart('Eletrônica')), quantity: 99 };
    expect((await send('PUT', `/api/components/${hidden.id}`, ana, move)).statusCode).toBe(404);

    await send('PATCH', `/api/members/${anaId}`, captain, { stockIds: [] });
    expect(await components(ana)).toEqual([]);
  });

  it('nenhuma permissão dá acesso às contas, e só o capitão muda permissões', async () => {
    await allow('borrow', 'viewAllStocks', 'createComponents', 'editComponents', 'manageStocks', 'viewAllLoans', 'returnAnyLoan');

    expect((await get('/api/members', ana)).statusCode).toBe(403);
    expect((await send('PATCH', `/api/members/${anaId}`, ana, { role: 'captain' })).statusCode).toBe(403);
    expect((await send('PUT', '/api/members/default-permissions', ana, { permissions: [] })).statusCode).toBe(403);
    expect((await send('PATCH', `/api/members/${anaId}`, captain, { permissions: ['tudo'] })).statusCode).toBe(400);
  });

  it('a sessão informa as permissões, para a tela mostrar só o que dá para fazer', async () => {
    await allow('borrow');
    const me = await get('/api/auth/me', ana);
    expect(me.json()).toMatchObject({ role: 'member', permissions: ['borrow'] });
  });

  it('contas novas começam com o padrão escolhido; as antigas não mudam', async () => {
    const url = '/api/members/default-permissions';
    expect((await get(url, captain)).json()).toEqual({ permissions: ['borrow', 'viewAllStocks', 'viewProjects'] });
    await send('PUT', url, captain, { permissions: ['borrow'] });
    await send('PUT', url, captain, { permissions: ['viewAllStocks', 'viewAllStocks'] });
    expect((await get(url, captain)).json()).toEqual({ permissions: ['viewAllStocks'] });

    const signup = { name: 'Carla Dias', email: 'carla@equipe.com', password: 'senhaForte1' };
    await ctx.app.inject({ method: 'POST', url: '/api/auth/register', payload: signup });
    await vi.waitFor(() => expect(ctx.mails).toHaveLength(1));
    const token = /#token=([\w-]+)/.exec(ctx.mails[0]!.text)![1]!;
    const confirmed = await ctx.app.inject({ method: 'POST', url: '/api/auth/confirm-email', payload: { token } });
    expect(confirmed.json().user.permissions).toEqual(['viewAllStocks']);

    const created = await send('POST', '/api/members', captain, { ...signup, email: 'davi@equipe.com' });
    expect(created.json().permissions).toEqual(['viewAllStocks']);
    const members = (await get('/api/members', captain)).json() as Member[];
    expect(members.find((m) => m.email === BRUNO)!.permissions).toEqual(['borrow', 'viewAllStocks', 'viewProjects']);
  });
});
