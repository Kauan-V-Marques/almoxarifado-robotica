import type { ComponentItem, Loan } from '@almox/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ANA, BRUNO, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  newComponent.stockId = await ctx.stockId('Eletrônica');
});

const newComponent = {
  stockId: 0,
  name: 'Servo MG90S',
  sku: 'mot-mg90s',
  category: 'motor',
  quantity: 8,
  minQuantity: 2,
  location: 'Gaveta B3',
};

async function component(sku: string, headers: Record<string, string>): Promise<ComponentItem> {
  const list = await ctx.app.inject({ method: 'GET', url: `/api/components?search=${sku}`, headers });
  return (list.json() as ComponentItem[])[0]!;
}

function borrow(headers: Record<string, string>, componentId: number, quantity: number) {
  return ctx.app.inject({
    method: 'POST',
    url: '/api/loans',
    headers,
    payload: { componentId, quantity, purpose: 'Teste automatizado', days: 7 },
  });
}

describe('componentes', () => {
  it('só o capitão cadastra, e o SKU é normalizado e único', async () => {
    const member = await login(ctx.app, ANA);
    const captain = await login(ctx.app, CAPTAIN);

    const denied = await ctx.app.inject({ method: 'POST', url: '/api/components', headers: member.auth, payload: newComponent });
    const created = await ctx.app.inject({ method: 'POST', url: '/api/components', headers: captain.auth, payload: newComponent });
    const duplicate = await ctx.app.inject({ method: 'POST', url: '/api/components', headers: captain.auth, payload: newComponent });

    expect(denied.statusCode).toBe(403);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ sku: 'MOT-MG90S', available: 8, onLoan: 0 });
    expect(duplicate.statusCode).toBe(409);
  });

  it('recusa dados inválidos com o motivo de cada campo', async () => {
    const { auth } = await login(ctx.app, CAPTAIN);
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/components',
      headers: auth,
      payload: { ...newComponent, sku: 'x', quantity: -1, category: 'foguete' },
    });

    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().details)).toEqual(expect.arrayContaining(['sku', 'quantity', 'category']));
  });

  it('calcula o disponível descontando o que está emprestado', async () => {
    const { auth } = await login(ctx.app, ANA);
    const esp32 = await component('MCU-ESP32', auth);

    expect(esp32).toMatchObject({ quantity: 4, onLoan: 2, available: 2, lowStock: true });
  });

  it('busca trata % e _ como texto, não como curinga', async () => {
    const { auth } = await login(ctx.app, ANA);
    const search = (term: string) =>
      ctx.app.inject({ method: 'GET', url: `/api/components?search=${encodeURIComponent(term)}`, headers: auth });

    const all = (await ctx.app.inject({ method: 'GET', url: '/api/components', headers: auth })).json() as ComponentItem[];
    expect(all.length).toBeGreaterThan(0);

    expect((await search('_')).json()).toEqual([]);
    expect((await search('%')).json()).toEqual([]);
    expect((await search('esp32')).json()).toHaveLength(1);
  });

  it('a mesma peça pode ficar em dois estoques, e o filtro separa', async () => {
    const { auth } = await login(ctx.app, CAPTAIN);
    const combate = await ctx.stockId('Combate');
    const create = (stockId: number) =>
      ctx.app.inject({ method: 'POST', url: '/api/components', headers: auth, payload: { ...newComponent, stockId } });

    expect((await create(newComponent.stockId)).statusCode).toBe(201);
    expect((await create(combate)).json()).toMatchObject({ stockId: combate, stockName: 'Combate' });
    expect((await create(combate)).statusCode).toBe(409);
    expect((await create(999_999)).statusCode).toBe(404);

    const filtered = await ctx.app.inject({ method: 'GET', url: `/api/components?stockId=${combate}`, headers: auth });
    expect((filtered.json() as ComponentItem[]).map((c) => c.sku)).toEqual(['MOT-MG90S']);
  });

  it('a busca ignora acentos e a ordem das palavras, e também procura pelo local', async () => {
    const { auth } = await login(ctx.app, ANA);
    const search = async (term: string) => {
      const response = await ctx.app.inject({ method: 'GET', url: `/api/components?search=${encodeURIComponent(term)}`, headers: auth });
      return (response.json() as ComponentItem[]).map((c) => c.sku);
    };

    expect(await search('ultrassonico')).toEqual(['SEN-HCSR04']);
    expect(await search('REFLETÂNCIA sensor')).toEqual(['SEN-QTR8A']);
    expect(await search('gaveta a1')).toEqual(['SEN-QTR8A', 'SEN-HCSR04']);
    expect(await search('motor ultrassonico')).toEqual([]);
  });

  it('não deixa a quantidade ficar abaixo do que está emprestado', async () => {
    const { auth } = await login(ctx.app, CAPTAIN);
    const esp32 = await component('MCU-ESP32', auth);

    const response = await ctx.app.inject({
      method: 'PUT',
      url: `/api/components/${esp32.id}`,
      headers: auth,
      payload: { ...newComponent, sku: esp32.sku, quantity: 1 },
    });

    expect(response.statusCode).toBe(422);
  });

  it('só exclui componente sem histórico de empréstimos', async () => {
    const { auth } = await login(ctx.app, CAPTAIN);
    const esp32 = await component('MCU-ESP32', auth);
    const created = await ctx.app.inject({ method: 'POST', url: '/api/components', headers: auth, payload: newComponent });

    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/components/${esp32.id}`, headers: auth })).statusCode).toBe(422);
    expect(
      (await ctx.app.inject({ method: 'DELETE', url: `/api/components/${created.json().id}`, headers: auth })).statusCode,
    ).toBe(204);
  });
});

describe('empréstimos', () => {
  it('pegar emprestado reduz o disponível; pedir mais do que há é recusado', async () => {
    const { auth } = await login(ctx.app, ANA);
    const motor = await component('MOT-N20-1K', auth);

    const ok = await borrow(auth, motor.id, 5);
    const tooMuch = await borrow(auth, motor.id, 8);

    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({ quantity: 5, overdue: false, user: { name: 'Ana Souza' } });
    expect(tooMuch.statusCode).toBe(422);
    expect(tooMuch.json().error).toContain('Só há 7');
    expect((await component('MOT-N20-1K', auth)).available).toBe(7);
  });

  it('dois pedidos simultâneos pela última unidade: só um consegue', async () => {
    const ana = await login(ctx.app, ANA);
    const bruno = await login(ctx.app, BRUNO);
    const solda = await component('FER-SOLDA60', ana.auth); // 3 unidades, nenhuma emprestada

    const results = await Promise.all([borrow(ana.auth, solda.id, 2), borrow(bruno.auth, solda.id, 2)]);

    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 422]);
    expect((await component('FER-SOLDA60', ana.auth)).available).toBe(1);
  });

  it('quem esperou pela trava conta o empréstimo que acabou de ser feito', async () => {
    const { auth } = await login(ctx.app, ANA);
    const solda = await component('FER-SOLDA60', auth); // 3 unidades, nenhuma emprestada
    const other = await ctx.db.$client.connect();
    try {
      await other.query('BEGIN');
      await other.query('SELECT 1 FROM components WHERE id = $1 FOR UPDATE', [solda.id]);
      const waiting = borrow(auth, solda.id, 2);
      await vi.waitFor(async () => {
        const { rows } = await ctx.db.$client.query(
          "SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
        );
        expect(rows).toHaveLength(1);
      });
      await other.query(
        `INSERT INTO loans (component_id, user_id, quantity, purpose, due_at)
         SELECT $1, id, 2, 'Outro pedido', now() + interval '7 days' FROM users WHERE email = $2`,
        [solda.id, BRUNO],
      );
      await other.query('COMMIT');

      expect((await waiting).statusCode).toBe(422);
    } finally {
      await other.query('ROLLBACK');
      other.release();
    }
  });

  it('membro vê só os próprios empréstimos; o capitão vê todos', async () => {
    const ana = await login(ctx.app, ANA);
    const captain = await login(ctx.app, CAPTAIN);

    const mine = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=open', headers: ana.auth })).json() as Loan[];
    const all = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=open', headers: captain.auth })).json() as Loan[];

    expect(mine.every((l) => l.user.name === 'Ana Souza')).toBe(true);
    expect(all.map((l) => l.user.name).sort()).toEqual(['Ana Souza', 'Bruno Lima', 'Capitã Demo']);
  });

  it('só o dono ou o capitão devolvem, e não dá para devolver duas vezes', async () => {
    const ana = await login(ctx.app, ANA);
    const bruno = await login(ctx.app, BRUNO);
    const [loan] = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=open', headers: ana.auth })).json() as Loan[];

    const byOther = await ctx.app.inject({ method: 'POST', url: `/api/loans/${loan!.id}/return`, headers: bruno.auth });
    const byOwner = await ctx.app.inject({ method: 'POST', url: `/api/loans/${loan!.id}/return`, headers: ana.auth });
    const again = await ctx.app.inject({ method: 'POST', url: `/api/loans/${loan!.id}/return`, headers: ana.auth });

    expect(byOther.statusCode).toBe(403);
    expect(byOwner.statusCode).toBe(200);
    expect(byOwner.json().returnedAt).not.toBeNull();
    expect(again.statusCode).toBe(422);
  });

  it('devolve só uma parte: o resto continua emprestado e o histórico guarda o que voltou', async () => {
    const { auth } = await login(ctx.app, ANA);
    const motor = await component('MOT-N20-1K', auth); // 12 unidades
    const loan = (await borrow(auth, motor.id, 5)).json() as Loan;
    const giveBack = (payload?: object) =>
      ctx.app.inject({ method: 'POST', url: `/api/loans/${loan.id}/return`, headers: auth, payload });
    const current = async () =>
      (await ctx.app.inject({ method: 'GET', url: `/api/loans/${loan.id}`, headers: auth })).json() as Loan;

    const part = await giveBack({ quantity: 2 });
    expect(part.statusCode).toBe(200);
    expect(part.json()).toMatchObject({ quantity: 2, borrowedAt: loan.borrowedAt, returnedAt: expect.any(String) });
    expect(await current()).toEqual({ ...loan, quantity: 3 });
    expect((await component('MOT-N20-1K', auth)).available).toBe(9);

    expect((await giveBack({ quantity: 4 })).json().error).toContain('Só falta devolver 3');
    expect((await giveBack({ quantity: 0 })).statusCode).toBe(400);

    // Sem quantidade, como mandam as abas abertas com a versão anterior: devolve tudo
    expect((await giveBack()).json()).toMatchObject({ id: loan.id, quantity: 3 });
    expect((await component('MOT-N20-1K', auth)).available).toBe(12);
  });

  it('duas devoluções ao mesmo tempo não somam mais do que foi levado', async () => {
    const { auth } = await login(ctx.app, ANA);
    const motor = await component('MOT-N20-1K', auth);
    const loan = (await borrow(auth, motor.id, 3)).json() as Loan;
    const giveBack = () =>
      ctx.app.inject({ method: 'POST', url: `/api/loans/${loan.id}/return`, headers: auth, payload: { quantity: 2 } });

    const results = await Promise.all([giveBack(), giveBack()]);

    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 422]);
    expect((await component('MOT-N20-1K', auth)).available).toBe(11);
  });

  it('mais prazo: conta de hoje, só aumenta, e fica registrado também na parte devolvida', async () => {
    const { auth } = await login(ctx.app, ANA);
    const motor = await component('MOT-N20-1K', auth);
    const loan = (await borrow(auth, motor.id, 3)).json() as Loan; // 7 dias
    const renew = (days: unknown) =>
      ctx.app.inject({ method: 'POST', url: `/api/loans/${loan.id}/renew`, headers: auth, payload: { days } });

    expect(loan.renewals).toBe(0);
    expect((await renew(3)).json().error).toContain('Escolha mais dias');
    expect((await renew(61)).statusCode).toBe(400);
    const renewed = await renew(15);
    expect(renewed.statusCode).toBe(200);
    expect(renewed.json()).toEqual({ ...loan, dueAt: expect.any(String), renewals: 1 });
    expect(Math.round((Date.parse(renewed.json().dueAt) - Date.now()) / 86_400_000)).toBe(15);

    const giveBack = (payload?: object) =>
      ctx.app.inject({ method: 'POST', url: `/api/loans/${loan.id}/return`, headers: auth, payload });
    expect((await giveBack({ quantity: 1 })).json()).toMatchObject({ quantity: 1, renewals: 1 });
    await giveBack();
    expect((await renew(30)).json().error).toContain('já foi devolvido');
  });

  it('mais prazo: só para o próprio empréstimo, quem pode pegar peças e vê o estoque; o capitão, para todos', async () => {
    const [ana, bruno, captain] = [await login(ctx.app, ANA), await login(ctx.app, BRUNO), await login(ctx.app, CAPTAIN)];
    const [late] = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=overdue', headers: captain.auth })).json() as Loan[];
    const renew = (headers: Record<string, string>, id = late!.id) =>
      ctx.app.inject({ method: 'POST', url: `/api/loans/${id}/renew`, headers, payload: { days: 5 } });
    const allow = (permissions: string[]) =>
      ctx.app.inject({ method: 'PATCH', url: `/api/members/${late!.user.id}`, headers: captain.auth, payload: { permissions } });

    // Nem quem registra a devolução dos outros ganha o poder de estender o prazo deles
    const anaId = (await ctx.app.inject({ method: 'GET', url: '/api/auth/me', headers: ana.auth })).json().id;
    await ctx.app.inject({ method: 'PATCH', url: `/api/members/${anaId}`, headers: captain.auth, payload: { permissions: ['borrow', 'viewAllLoans', 'returnAnyLoan'] } });
    expect((await renew(ana.auth)).statusCode).toBe(403);

    await allow(['viewAllStocks']);
    expect((await renew(bruno.auth)).statusCode).toBe(403);
    await allow(['borrow']);
    await ctx.app.inject({ method: 'PATCH', url: `/api/members/${late!.user.id}`, headers: captain.auth, payload: { stockIds: [] } });
    expect((await renew(bruno.auth)).statusCode).toBe(422);
    await allow(['borrow', 'viewAllStocks']);
    expect((await renew(bruno.auth)).json()).toMatchObject({ overdue: false, renewals: 1 });

    await new Promise((resolve) => setTimeout(resolve, 5)); // 5 dias a partir de agora é depois do prazo que acabou de ser dado
    expect((await renew(captain.auth)).json()).toMatchObject({ renewals: 2, user: { name: 'Bruno Lima' } });
    expect((await renew(captain.auth, 999_999)).statusCode).toBe(404);
  });

  it('consulta um empréstimo pelo id: dono e capitão veem, outro membro não', async () => {
    const ana = await login(ctx.app, ANA);
    const bruno = await login(ctx.app, BRUNO);
    const captain = await login(ctx.app, CAPTAIN);
    const motor = await component('MOT-N20-1K', ana.auth);
    const created = (await borrow(ana.auth, motor.id, 1)).json() as Loan;

    const byOwner = await ctx.app.inject({ method: 'GET', url: `/api/loans/${created.id}`, headers: ana.auth });
    const byCaptain = await ctx.app.inject({ method: 'GET', url: `/api/loans/${created.id}`, headers: captain.auth });
    const byOther = await ctx.app.inject({ method: 'GET', url: `/api/loans/${created.id}`, headers: bruno.auth });
    const missing = await ctx.app.inject({ method: 'GET', url: '/api/loans/999999', headers: captain.auth });
    const invalid = await ctx.app.inject({ method: 'GET', url: '/api/loans/abc', headers: captain.auth });

    expect(byOwner.statusCode).toBe(200);
    expect(byOwner.json()).toEqual(created);
    expect(byCaptain.statusCode).toBe(200);
    expect(byOther.statusCode).toBe(403);
    expect(missing.statusCode).toBe(404);
    expect(invalid.statusCode).toBe(400);
  });

  it('id maior que o inteiro do PostgreSQL é dado inválido (400), não erro interno', async () => {
    const { auth } = await login(ctx.app, ANA);

    const lookup = await ctx.app.inject({ method: 'GET', url: '/api/loans/99999999999', headers: auth });
    const created = await borrow(auth, 99_999_999_999, 1);

    expect(lookup.statusCode).toBe(400);
    expect(created.statusCode).toBe(400);
  });

  it('a resposta do empréstimo criado é o próprio empréstimo, mesmo com histórico', async () => {
    const ana = await login(ctx.app, ANA);
    const motor = await component('MOT-N20-1K', ana.auth);

    const first = (await borrow(ana.auth, motor.id, 1)).json() as Loan;
    const second = (await borrow(ana.auth, motor.id, 2)).json() as Loan;

    expect(second.id).not.toBe(first.id);
    expect(second).toMatchObject({ quantity: 2, returnedAt: null, component: { sku: 'MOT-N20-1K' } });
  });

  it('marca empréstimos atrasados e o painel do capitão os destaca', async () => {
    const captain = await login(ctx.app, CAPTAIN);
    const ana = await login(ctx.app, ANA);

    const overdue = (await ctx.app.inject({ method: 'GET', url: '/api/loans?status=overdue', headers: captain.auth })).json() as Loan[];
    const dashboard = (await ctx.app.inject({ method: 'GET', url: '/api/dashboard', headers: captain.auth })).json();
    const memberDashboard = (await ctx.app.inject({ method: 'GET', url: '/api/dashboard', headers: ana.auth })).json();

    expect(overdue).toHaveLength(1);
    expect(overdue[0]).toMatchObject({ overdue: true, component: { sku: 'BAT-2S-850' }, user: { name: 'Bruno Lima' } });
    expect(dashboard.overdueLoans).toHaveLength(1);
    expect(dashboard.lowStock.map((c: ComponentItem) => c.sku)).toEqual(expect.arrayContaining(['MCU-ESP32', 'BAT-2S-850']));
    expect(memberDashboard.overdueLoans).toEqual([]);
    expect(memberDashboard.myLoans).toHaveLength(1);
  });
});

describe('membros', () => {
  it('capitão cadastra membro, que já consegue entrar; membro não acessa a lista', async () => {
    const captain = await login(ctx.app, CAPTAIN);
    const ana = await login(ctx.app, ANA);

    const weak = await ctx.app.inject({
      method: 'POST',
      url: '/api/members',
      headers: captain.auth,
      payload: { name: 'Carla Dias', email: 'carla@almox.dev', password: 'curta' },
    });
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/members',
      headers: captain.auth,
      payload: { name: 'Carla Dias', email: 'carla@almox.dev', password: 'senhaForte1' },
    });

    expect(weak.statusCode).toBe(400);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ role: 'member' });
    expect(created.json()).not.toHaveProperty('passwordHash');
    await expect(login(ctx.app, 'carla@almox.dev', 'senhaForte1')).resolves.toHaveProperty('token');
    expect((await ctx.app.inject({ method: 'GET', url: '/api/members', headers: ana.auth })).statusCode).toBe(403);
  });
});

describe('peso, preço e medidas', () => {
  it('são opcionais: omitir mantém, vazio apaga', async () => {
    const headers = (await login(ctx.app, CAPTAIN)).auth;
    const base = { stockId: await ctx.stockId('Combate'), name: 'Lâmina', sku: 'LAMINA', category: 'mecanica', quantity: 1, minQuantity: 0, location: 'B1' };
    const send = (method: 'POST' | 'PUT', url: string, payload: object) => ctx.app.inject({ method, url, headers, payload });

    const created = (await send('POST', '/api/components', { ...base, weightG: '180,5', price: 45 })).json();
    expect(created).toMatchObject({ weightG: 180.5, price: 45, dimensions: null });
    const url = `/api/components/${created.id}`;
    expect((await send('PUT', url, { ...base, dimensions: '90 x 30 mm' })).json()).toMatchObject({ weightG: 180.5, price: 45, dimensions: '90 x 30 mm' });
    expect((await send('PUT', url, { ...base, weightG: '' })).json()).toMatchObject({ weightG: null, price: 45 });
  });
});
