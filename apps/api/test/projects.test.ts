import { DEFAULT_PERMISSIONS, type Member, type Permission, type Project } from '@almox/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { fileChunks } from '../src/db/schema.js';
import { ANA, CAPTAIN, createTestContext, login, type TestContext } from './helpers.js';

type Headers = Record<string, string>;
let ctx: TestContext;
let captain: Headers;
let ana: Headers;
beforeAll(async () => {
  ctx = await createTestContext({ env: { FILES_QUOTA_MB: '3' } });
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  await ctx.reset();
  captain = (await login(ctx.app, CAPTAIN)).auth;
  ana = (await login(ctx.app, ANA)).auth;
});

const get = (url: string, headers = captain) => ctx.app.inject({ method: 'GET', url: `/api/projects${url}`, headers });
const send = (method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: object, headers = captain) =>
  ctx.app.inject({ method, url: `/api/projects${url}`, headers, payload });
const upload = (id: number, name: string, data: Buffer, headers = captain, kind = 'file') =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/projects/${id}/files?${new URLSearchParams({ name, kind })}`,
    headers: { ...headers, 'content-type': 'application/octet-stream' },
    payload: data,
  });
const create = async (name: string) => (await send('POST', '', { name })).json() as Project;
const allow = async (...permissions: Permission[]) => {
  const members = (await ctx.app.inject({ method: 'GET', url: '/api/members', headers: captain })).json() as Member[];
  const id = members.find((m) => m.email === ANA)!.id;
  await ctx.app.inject({ method: 'PATCH', url: `/api/members/${id}`, headers: captain, payload: { permissions } });
};
async function part(quantity: number) {
  const payload = { stockId: await ctx.stockId('Combate'), name: 'Bateria 2S', sku: 'BAT-2S', category: 'bateria', quantity, minQuantity: 0, location: 'B1', weightG: 50, price: 80 };
  return (await ctx.app.inject({ method: 'POST', url: '/api/components', headers: captain, payload })).json().id as number;
}
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(100, 1)]);

describe('projetos e estoque', () => {
  it('com 10 baterias e 11 projetos, diz que falta uma e que é para o último', async () => {
    const componentId = await part(10);
    const projects: Project[] = [];
    for (let i = 1; i <= 11; i++) {
      const project = await create(`Robô ${i}`);
      projects.push((await send('POST', `/${project.id}/items`, { componentId, quantity: 1 })).json());
    }
    expect(projects.map((p) => p.items[0]!.missing)).toEqual([...Array(10).fill(0), 1]);

    // Desmontar um projeto libera a peça para o que estava esperando
    await send('DELETE', `/${projects[0]!.id}`);
    expect((await get(`/${projects[10]!.id}`)).json().items[0].missing).toBe(0);
  });

  it('peça emprestada continua contando como da equipe', async () => {
    const componentId = await part(1);
    const { id } = await create('Robô');
    await ctx.app.inject({ method: 'POST', url: '/api/loans', headers: captain, payload: { componentId, quantity: 1, purpose: 'Montagem', days: 7 } });
    expect((await send('POST', `/${id}/items`, { componentId, quantity: 1 })).json().items[0].missing).toBe(0);
  });

  it('o peso da peça vem do estoque; o avulso é o que a pessoa escreve', async () => {
    const componentId = await part(4);
    const { id } = await create('Robô');
    await send('POST', `/${id}/items`, { componentId, quantity: 2 });
    const response = await send('POST', `/${id}/items`, { name: 'Peso plástico', weightG: '0,12 kg', quantity: 1 });
    expect(response.statusCode).toBe(201);
    const [battery, plastic] = response.json().items;
    expect(battery).toMatchObject({ name: 'Bateria 2S', weightG: 50, price: 80, quantity: 2 });
    expect(plastic).toMatchObject({ componentId: null, name: 'Peso plástico', weightG: 120, missing: 0 });

    expect((await send('PUT', `/${id}/items/${battery.id}`, { quantity: 6 })).json().items[0]).toMatchObject({ quantity: 6, missing: 2 });
    expect((await send('PUT', `/${id}/items/${battery.id}`, { weightG: 1 })).statusCode).toBe(422);
    expect((await send('PUT', `/${id}/items/${plastic.id}`, { weightG: 90 })).json().items[1]).toMatchObject({ weightG: 90, quantity: 1 });
    expect((await send('DELETE', `/${id}/items/${plastic.id}`)).json().items).toHaveLength(1);
  });

  it('recusa peça repetida, peso avulso sem peso, nome de projeto repetido e apagar peça em uso', async () => {
    const componentId = await part(4);
    const { id } = await create('Robô');
    await send('POST', `/${id}/items`, { componentId, quantity: 1 });
    expect((await send('POST', `/${id}/items`, { componentId, quantity: 1 })).statusCode).toBe(409);
    expect((await send('POST', `/${id}/items`, { name: 'Plástico', weightG: '' })).statusCode).toBe(400);
    expect((await send('POST', '', { name: 'ROBÔ' })).statusCode).toBe(409);
    const removed = await ctx.app.inject({ method: 'DELETE', url: `/api/components/${componentId}`, headers: captain });
    expect(removed.statusCode).toBe(422);
    expect(removed.json().error).toContain('Robô');
  });
});

describe('arquivos do projeto', () => {
  it('guarda e devolve o arquivo idêntico, mesmo com vários pedaços', async () => {
    const { id } = await create('Robô');
    const data = Buffer.from(Array.from({ length: 2.5 * 1024 * 1024 }, (_, i) => (i * 7) % 251));
    const response = await upload(id, 'Chassi versão 2.f3d', data);
    expect(response.statusCode).toBe(201);
    const [file] = (response.json() as Project).files;
    expect(file).toMatchObject({ name: 'Chassi versão 2.f3d', size: data.length, uploadedBy: 'Capitã Demo' });

    const download = await get(`/${id}/files/${file!.id}/download`);
    expect(download.rawPayload.equals(data)).toBe(true);
    expect(download.headers).toMatchObject({ 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff' });
    expect(download.headers['content-disposition']).toContain(encodeURIComponent('Chassi versão 2.f3d'));

    await send('DELETE', `/${id}`);
    const [{ count }] = (await ctx.db.execute(sql`select count(*)::int from ${fileChunks} where file_id = ${file!.id}`)).rows as [{ count: number }];
    expect(count).toBe(0);
  });

  it('recusa tipo perigoso, vazio e o que não cabe no espaço', async () => {
    const { id } = await create('Robô');
    for (const name of ['pagina.html', 'desenho.svg', '../fora.stl', 'semextensao']) {
      expect((await upload(id, name, Buffer.from('x'))).statusCode, name).toBe(400);
    }
    expect((await upload(id, 'vazio.stl', Buffer.alloc(0))).statusCode).toBe(422);
    await upload(id, 'a.stl', Buffer.alloc(2 * 1024 * 1024));
    const full = await upload(id, 'b.stl', Buffer.alloc(2 * 1024 * 1024));
    expect(full.statusCode).toBe(413);
    expect(full.json().error).toContain('Acabou o espaço');
    expect((await get(`/${id}`)).json().files).toHaveLength(1);
  });

  it('a foto precisa ser imagem de verdade, e a nova troca a antiga', async () => {
    const { id } = await create('Robô');
    expect((await upload(id, 'foto.jpg', Buffer.from('<script>'), captain, 'image')).statusCode).toBe(422);
    const first = (await upload(id, 'foto.png', PNG, captain, 'image')).json() as Project;
    const second = (await upload(id, 'foto.png', PNG, captain, 'image')).json() as Project;
    expect(second.imageId).not.toBe(first.imageId);
    expect(second.files).toEqual([]);
    expect((await get(`/${id}/files/${first.imageId}/view`)).statusCode).toBe(404);
    expect((await get(`/${id}/files/${second.imageId}/view`)).headers['content-type']).toBe('image/png');
  });
});

describe('permissões dos projetos', () => {
  it('ver, editar e baixar são separados; apagar o projeto é só do capitão', async () => {
    const { id } = await create('Robô');
    await upload(id, 'robo.stl', Buffer.from('solid'));
    const { files } = (await upload(id, 'robo.sldprt', Buffer.from('nativo'))).json() as Project;
    const [native, model] = files;

    await allow('borrow');
    expect((await get('', ana)).statusCode).toBe(403);
    expect((await get(`/${id}/files/${model!.id}/view`, ana)).statusCode).toBe(403);

    await allow('viewProjects');
    expect((await get(`/${id}`, ana)).statusCode).toBe(200);
    expect((await get(`/${id}/files/${model!.id}/view`, ana)).statusCode).toBe(200);
    expect((await get(`/${id}/files/${native!.id}/view`, ana)).statusCode).toBe(403);
    expect((await get(`/${id}/files/${native!.id}/download`, ana)).statusCode).toBe(403);
    expect((await send('POST', '', { name: 'Outro' }, ana)).statusCode).toBe(403);
    expect((await upload(id, 'x.stl', Buffer.from('x'), ana)).statusCode).toBe(403);

    await allow('viewProjects', 'downloadFiles');
    expect((await get(`/${id}/files/${native!.id}/download`, ana)).body).toBe('nativo');

    await allow('editProjects');
    expect((await send('PUT', `/${id}`, { name: 'Robô 2', weightLimitG: '3 kg' }, ana)).json()).toMatchObject({ name: 'Robô 2', weightLimitG: 3000 });
    expect((await send('DELETE', `/${id}/files/${native!.id}`, undefined, ana)).json().files).toHaveLength(1);
    expect((await send('DELETE', `/${id}`, undefined, ana)).statusCode).toBe(403);
  });

  it('só dá para usar peça de um estoque que a pessoa vê', async () => {
    const componentId = await part(1);
    const { id } = await create('Robô');
    await allow('editProjects');
    expect((await send('POST', `/${id}/items`, { componentId, quantity: 1 }, ana)).statusCode).toBe(404);
  });

  it('o arquivo de um projeto não sai pelo endereço de outro', async () => {
    const [a, b] = [await create('A1'), await create('B1')];
    const [file] = ((await upload(a.id, 'a.stl', Buffer.from('a'))).json() as Project).files;
    expect((await get(`/${b.id}/files/${file!.id}/download`)).statusCode).toBe(404);
  });

  it('conta nova já vê os projetos', () => expect(DEFAULT_PERMISSIONS).toContain('viewProjects'));
});
