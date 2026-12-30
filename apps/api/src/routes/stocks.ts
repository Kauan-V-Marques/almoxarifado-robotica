import { idSchema, type Stock, stockSchema } from '@almox/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { components, stocks } from '../db/schema.js';
import { businessRule, notFound } from '../errors.js';

const idParam = z.object({ id: idSchema });

/** Todos veem os estoques; só o capitão cria, renomeia e exclui. */
export function stockRoutes(db: Database) {
  const countIn = (id: number) => db.$count(components, eq(components.stockId, id));

  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);

    app.get('/', async (): Promise<Stock[]> =>
      db
        .select({ id: stocks.id, name: stocks.name, components: sql<number>`count(${components.id})::int` })
        .from(stocks)
        .leftJoin(components, eq(components.stockId, stocks.id))
        .groupBy(stocks.id)
        .orderBy(asc(stocks.name)),
    );

    app.post('/', { onRequest: [app.requireCaptain] }, async (request, reply) => {
      const [created] = await db.insert(stocks).values(stockSchema.parse(request.body)).returning();
      return reply.status(201).send({ ...created!, components: 0 } satisfies Stock);
    });

    app.put('/:id', { onRequest: [app.requireCaptain] }, async (request): Promise<Stock> => {
      const { id } = idParam.parse(request.params);
      const [updated] = await db.update(stocks).set(stockSchema.parse(request.body)).where(eq(stocks.id, id)).returning();
      if (!updated) throw notFound('Estoque');
      return { ...updated, components: await countIn(id) };
    });

    app.delete('/:id', { onRequest: [app.requireCaptain] }, async (request, reply) => {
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
