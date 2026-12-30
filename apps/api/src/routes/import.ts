import { can, importSchema, type ImportResult, planImport } from '@almox/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import type { Database } from '../db/client.js';
import { components, stocks } from '../db/schema.js';
import { forbidden, HttpError } from '../errors.js';
import { listComponents } from './inventory.js';
import { visibleStocks } from './visible-stocks.js';

/** Planilha com muitas linhas passa do limite padrão de 1 MB */
const BODY_LIMIT = 3 * 1024 * 1024;

/**
 * Cadastra ou atualiza várias peças de uma vez. O navegador lê o arquivo do Excel e manda só as linhas:
 * o servidor nunca abre arquivos enviados. Grava tudo ou nada.
 */
export function importRoutes(db: Database) {
  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);

    app.post('/', { bodyLimit: BODY_LIMIT }, async (request): Promise<ImportResult> => {
      const allowed = {
        create: can(request.user, 'createComponents'),
        edit: can(request.user, 'editComponents'),
        manageStocks: can(request.user, 'manageStocks'),
      };
      if (!allowed.create && !allowed.edit) throw forbidden();
      const { rows, dryRun } = importSchema.parse(request.body);
      const visible = await visibleStocks(db, request.user);

      return db.transaction(async (tx) => {
        // Trava as peças antes de somar os empréstimos, como em lockComponent
        await tx
          .select({ id: components.id })
          .from(components)
          .where(visible && inArray(components.stockId, visible))
          .orderBy(asc(components.id))
          .for('update');
        const all = await tx.select().from(stocks);
        const isVisible = (stock: { id: number }) => !visible || visible.includes(stock.id);

        const { changes, ...result } = planImport(rows, {
          stocks: all.filter(isVisible),
          hiddenStocks: all.filter((stock) => !isVisible(stock)).map((stock) => stock.name),
          components: await listComponents(tx, { visible }),
          allowed,
        });
        if (dryRun) return result;

        const errors = result.rows.filter((row) => row.action === 'error');
        if (errors.length > 0) {
          const details = Object.fromEntries(errors.map((row) => [row.ref, [row.message!]]));
          throw new HttpError(422, 'Nada foi importado: há linhas com problema.', details);
        }

        const created =
          result.newStocks.length > 0
            ? await tx.insert(stocks).values(result.newStocks.map((name) => ({ name }))).returning()
            : [];
        const stockIds = new Map([...all, ...created].map((stock) => [stock.name, stock.id]));
        const inserts = [];
        for (const { id, stock, ...data } of changes) {
          const values = { ...data, stockId: stockIds.get(stock)! };
          if (id === undefined) inserts.push(values);
          else await tx.update(components).set(values).where(eq(components.id, id));
        }
        if (inserts.length > 0) await tx.insert(components).values(inserts);
        return result;
      });
    });
  };
}
