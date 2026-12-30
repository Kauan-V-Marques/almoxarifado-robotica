import { idSchema, type Stock, stockSchema } from '@almox/shared';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { components, stocks } from '../db/schema.js';
import { businessRule, notFound } from '../errors.js';
import { visibleStocks } from './visible-stocks.js';

const idParam = z.object({ id: idSchema });

/** Cada um vê os estoques que pode; criar, renomear e excluir exige a permissão manageStocks. */
export function stockRoutes(db: Database) {
  const countIn = (id: number) => db.$count(components, eq(components.stockId, id));

  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);

    const canManage = { onRequest: [app.requirePermission('manageStocks')] };

    app.get('/', async (request): Promise<Stock[]> => {
      const visible = await visibleStocks(db, request.user);
      return db
        .select({ id: stocks.id, name: stocks.name, components: sql<number>`count(${components.id})::int` })
        .from(stocks)
        .leftJoin(components, eq(components.stockId, stocks.id))
        .where(visible && inArray(stocks.id, visible))
        .groupBy(stocks.id)
        .orderBy(asc(stocks.name));
    });

    app.post('/', canManage, async (request, reply) => {
      const [created] = await db.insert(stocks).values(stockSchema.parse(request.body)).returning();
      return reply.status(201).send({ ...created!, components: 0 } satisfies Stock);
    });

    app.put('/:id', canManage, async (request): Promise<Stock> => {
      const { id } = idParam.parse(request.params);
      const [updated] = await db.update(stocks).set(stockSchema.parse(request.body)).where(eq(stocks.id, id)).returning();
      if (!updated) throw notFound('Estoque');
      return { ...updated, components: await countIn(id) };
    });

    app.delete('/:id', canManage, async (request, reply) => {
      const { id } = idParam.parse(request.params);
      const count = await countIn(id);
      if (count > 0) {
        throw businessRule(`Este estoque ainda tem ${count} componente(s). Mude-os de estoque antes de excluir.`);
      }
      const deleted = await db.delete(stocks).where(eq(stocks.id, id)).returning({ id: stocks.id });
      if (deleted.length === 0) throw notFound('Estoque');
      return reply.status(204).send();
    });
  };
}
