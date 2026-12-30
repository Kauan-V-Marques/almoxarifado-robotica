import { can, type ComponentItem, idSchema, MAX_IMAGE_BYTES } from '@almox/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { componentPhotos, components } from '../db/schema.js';
import { businessRule, forbidden, HttpError, notFound } from '../errors.js';
import { ensureSpace, imageType, megabytes } from '../files.js';
import { listComponents } from './inventory.js';
import { visibleStocks } from './visible-stocks.js';

const idParam = z.object({ id: idSchema });
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** A foto de cada peça, uma só. O navegador já manda reduzida. */
export function componentPhotoRoutes(db: Database, quotaBytes: number) {
  const find = async (request: FastifyRequest): Promise<ComponentItem> => {
    const { id } = idParam.parse(request.params);
    const [component] = await listComponents(db, { id, visible: await visibleStocks(db, request.user) });
    if (!component) throw notFound('Componente');
    return component;
  };

  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);
    app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));

    app.put('/:id/photo', { bodyLimit: 2 * MAX_IMAGE_BYTES }, async (request) => {
      const { id, photoId } = await find(request);
      // Quem só cadastra pode pôr a foto da peça nova, mas não trocar a que já existe
      if (!can(request.user, 'editComponents') && !(can(request.user, 'createComponents') && photoId === null)) throw forbidden();
      const data = request.body;
      if (!Buffer.isBuffer(data)) throw new HttpError(415, 'Envie a foto como application/octet-stream.');
      if (data.length > MAX_IMAGE_BYTES) throw new HttpError(413, `A foto passa do limite de ${megabytes(MAX_IMAGE_BYTES)}.`);
      if (!imageType(data)) throw businessRule('A foto precisa ser JPG, PNG ou WebP.');

      await db.transaction(async (tx) => {
        // Trava a peça: duas trocas ao mesmo tempo não deixam duas fotos
        await tx.select({ id: components.id }).from(components).where(eq(components.id, id)).for('update');
        await tx.delete(componentPhotos).where(eq(componentPhotos.componentId, id));
        await ensureSpace(tx, data.length, quotaBytes);
        await tx.insert(componentPhotos).values({ componentId: id, size: data.length, data });
      });
      return find(request);
    });

    app.delete('/:id/photo', { onRequest: [app.requirePermission('editComponents')] }, async (request) => {
      const { id } = await find(request);
      await db.delete(componentPhotos).where(eq(componentPhotos.componentId, id));
      return find(request);
    });

    app.get('/:id/photo/:photoId', async (request, reply) => {
      const { photoId } = z.object({ photoId: idSchema }).parse(request.params);
      const { id } = await find(request);
      const [photo] = await db
        .select({ data: componentPhotos.data })
        .from(componentPhotos)
        .where(and(eq(componentPhotos.id, photoId), eq(componentPhotos.componentId, id)));
      if (!photo) throw notFound('Foto');
      return (
        reply
          .header('content-type', TYPES[imageType(photo.data)!])
          .header('x-content-type-options', 'nosniff')
          // Trocar a foto muda o id: esta pode ficar guardada no navegador
          .header('cache-control', 'private, max-age=31536000, immutable')
          .send(photo.data)
      );
    });
  };
}
