import { createWriteStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import {
  can,
  extensionOf,
  fileNameSchema,
  idSchema,
  isStl,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  type Project,
  projectItemSchema,
  projectItemUpdateSchema,
  projectSchema,
  type StorageUsage,
  withShortages,
} from '@almox/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { components, fileChunks, projectFiles, projectItems, projects, stocks, users } from '../db/schema.js';
import { businessRule, conflict, forbidden, HttpError, notFound } from '../errors.js';
import { visibleStocks } from './visible-stocks.js';

const idParam = z.object({ id: idSchema });
const childParam = z.object({ id: idSchema, childId: idSchema });

const CHUNK = 1024 * 1024;
/** Serializa quem está gravando arquivo, para dois envios juntos não passarem do espaço */
const FILES_LOCK_KEY = 727_002;

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

/** Tipo da imagem pelos primeiros bytes: o nome e o Content-Type são o que a pessoa quiser escrever */
export function imageType(head: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const VIEW_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', stl: 'model/stl' };

async function listProjects(db: Database): Promise<Project[]> {
  // Todos de uma vez: o que falta num projeto depende do que os outros já usam
  const [rows, items, files] = await Promise.all([
    db
      .select({ project: projects, createdBy: users.name })
      .from(projects)
      .leftJoin(users, eq(users.id, projects.createdBy))
      .orderBy(desc(projects.id)),
    db
      .select({ item: projectItems, component: components, stockName: stocks.name })
      .from(projectItems)
      .leftJoin(components, eq(components.id, projectItems.componentId))
      .leftJoin(stocks, eq(stocks.id, components.stockId)),
    db
      .select({ file: projectFiles, uploadedBy: users.name })
      .from(projectFiles)
      .leftJoin(users, eq(users.id, projectFiles.uploadedBy))
      .orderBy(desc(projectFiles.id)),
  ]);
  const byProject = withShortages(
    items.map(({ item, component, stockName }) => ({
      id: item.id,
      projectId: item.projectId,
      componentId: item.componentId,
      name: component?.name ?? item.name!,
      stockName,
      category: component?.category ?? null,
      quantity: item.quantity,
      weightG: component ? component.weightG : item.weightG,
      price: component?.price ?? null,
      inStock: component?.quantity ?? null,
    })),
  );
  return rows.map(({ project, createdBy }) => {
    const own = files.filter(({ file }) => file.projectId === project.id);
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      weightLimitG: project.weightLimitG,
      createdBy,
      createdAt: project.createdAt.toISOString(),
      imageId: own.find(({ file }) => file.kind === 'image')?.file.id ?? null,
      items: byProject.get(project.id) ?? [],
      files: own
        .filter(({ file }) => file.kind === 'file')
        .map(({ file, uploadedBy }) => ({
          id: file.id,
          name: file.name,
          size: file.size,
          uploadedBy,
          createdAt: file.createdAt.toISOString(),
        })),
    };
  });
}

/** Lê do banco um pedaço por vez */
function streamFile(db: Database, fileId: number): Readable {
  return Readable.from(
    (async function* () {
      for (let position = 0; ; position++) {
        const [chunk] = await db
          .select({ data: fileChunks.data })
          .from(fileChunks)
          .where(and(eq(fileChunks.fileId, fileId), eq(fileChunks.position, position)));
        if (!chunk) return;
        yield chunk.data;
      }
    })(),
    { objectMode: false },
  );
}

/** Corta o envio que passar do limite, sem esperar ele terminar */
function limitTo(max: number) {
  let received = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      received += chunk.length;
      if (received > max) done(new HttpError(413, `O arquivo passa do limite de ${megabytes(max)}.`));
      else done(null, chunk);
    },
  });
}

/**
 * Projetos da equipe. As peças vêm do estoque, e o que faltar aparece no projeto; os arquivos ficam no
 * banco. Ver a foto e o STL (o 3D da tela) faz parte de ver o projeto; baixar os arquivos é outra permissão.
 */
export function projectRoutes(db: Database, quotaBytes: number) {
  const find = async (id: number): Promise<Project> => {
    const project = (await listProjects(db)).find((p) => p.id === id);
    if (!project) throw notFound('Projeto');
    return project;
  };
  const usage = async (): Promise<StorageUsage> => {
    const [row] = await db.select({ used: sql<number>`coalesce(sum(${projectFiles.size}), 0)::float8` }).from(projectFiles);
    return { usedBytes: row!.used, limitBytes: quotaBytes };
  };
  const findFile = async (request: FastifyRequest) => {
    const { id, childId } = childParam.parse(request.params);
    const [file] = await db
      .select()
      .from(projectFiles)
      .where(and(eq(projectFiles.id, childId), eq(projectFiles.projectId, id)));
    if (!file) throw notFound('Arquivo');
    return file;
  };
  const sendFile = (reply: FastifyReply, file: { id: number; size: number }, type: string, disposition: string) =>
    reply
      .header('content-type', type)
      .header('content-length', file.size)
      .header('content-disposition', disposition)
      .header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; sandbox")
      .send(streamFile(db, file.id));

  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);
    app.addHook('onRequest', async (request) => {
      // Quem edita também precisa ver
      if (!can(request.user, 'viewProjects') && !can(request.user, 'editProjects')) throw forbidden();
    });
    // O corpo do envio é o próprio arquivo, e chega como stream
    app.addContentTypeParser('application/octet-stream', (_request, payload, done) => done(null, payload));

    const canEdit = { onRequest: [app.requirePermission('editProjects')] };

    app.get('/', () => listProjects(db));
    app.get('/storage', usage);
    app.get('/:id', async (request) => find(idParam.parse(request.params).id));

    app.post('/', canEdit, async (request, reply) => {
      const data = projectSchema.parse(request.body);
      const [created] = await db
        .insert(projects)
        .values({ ...data, createdBy: Number(request.user.sub) })
        .returning({ id: projects.id });
      return reply.status(201).send(await find(created!.id));
    });

    app.put('/:id', canEdit, async (request) => {
      const { id } = idParam.parse(request.params);
      await db.update(projects).set(projectSchema.parse(request.body)).where(eq(projects.id, id));
      return find(id);
    });

    // Apaga junto as peças do projeto (não as do estoque) e os arquivos
    app.delete('/:id', { onRequest: [app.requireCaptain] }, async (request, reply) => {
      const { id } = idParam.parse(request.params);
      const deleted = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
      if (deleted.length === 0) throw notFound('Projeto');
      return reply.status(204).send();
    });

    // ---------- Peças ----------

    app.post('/:id/items', canEdit, async (request, reply) => {
      const { id } = idParam.parse(request.params);
      const data = projectItemSchema.parse(request.body);
      await find(id);
      if ('componentId' in data) {
        const visible = await visibleStocks(db, request.user);
        const [component] = await db.select().from(components).where(eq(components.id, data.componentId));
        if (!component || (visible && !visible.includes(component.stockId))) throw notFound('Componente');
        const inserted = await db
          .insert(projectItems)
          .values({ projectId: id, ...data })
          .onConflictDoNothing()
          .returning({ id: projectItems.id });
        if (inserted.length === 0) throw conflict(`${component.name} já está no projeto. Mude a quantidade dela na lista.`);
      } else {
        await db.insert(projectItems).values({ projectId: id, ...data });
      }
      return reply.status(201).send(await find(id));
    });

    app.put('/:id/items/:childId', canEdit, async (request) => {
      const { id, childId } = childParam.parse(request.params);
      const { quantity, name, weightG } = projectItemUpdateSchema.parse(request.body);
      const where = and(eq(projectItems.id, childId), eq(projectItems.projectId, id));
      const [item] = await db.select().from(projectItems).where(where);
      if (!item) throw notFound('Item');
      if (item.componentId !== null && (name !== undefined || weightG !== undefined)) {
        throw businessRule('O nome e o peso desta peça vêm do estoque. Mude em Componentes.');
      }
      await db
        .update(projectItems)
        .set({ quantity: quantity ?? item.quantity, name, weightG })
        .where(where);
      return find(id);
    });

    app.delete('/:id/items/:childId', canEdit, async (request) => {
      const { id, childId } = childParam.parse(request.params);
      const deleted = await db
        .delete(projectItems)
        .where(and(eq(projectItems.id, childId), eq(projectItems.projectId, id)))
        .returning({ id: projectItems.id });
      if (deleted.length === 0) throw notFound('Item');
      return find(id);
    });

    // ---------- Arquivos ----------

    app.post('/:id/files', canEdit, async (request, reply) => {
      const { id } = idParam.parse(request.params);
      const query = z.object({ name: z.string(), kind: z.enum(['image', 'file']).default('file') }).parse(request.query);
      const isImage = query.kind === 'image';
      const max = isImage ? MAX_IMAGE_BYTES : MAX_FILE_BYTES;
      const fileName = isImage ? query.name : fileNameSchema.parse(query.name);
      if (!(request.body instanceof Readable)) throw new HttpError(415, 'Envie o arquivo como application/octet-stream.');
      if (Number(request.headers['content-length'] ?? 0) > max) {
        throw new HttpError(413, `O arquivo passa do limite de ${megabytes(max)}.`);
      }
      await find(id);

      // Primeiro no disco: assim um envio lento não segura uma conexão do banco
      const temporary = path.join(tmpdir(), `almox-${randomUUID()}`);
      try {
        await pipeline(request.body, limitTo(max), createWriteStream(temporary));
        const source = await open(temporary);
        try {
          const { size } = await source.stat();
          if (size === 0) throw businessRule('O arquivo está vazio.');
          const head = Buffer.alloc(12);
          await source.read(head, 0, head.length, 0);
          const type = isImage ? imageType(head) : null;
          if (isImage && !type) throw businessRule('A foto precisa ser JPG, PNG ou WebP.');

          await db.transaction(async (tx) => {
            await tx.execute(sql`select pg_advisory_xact_lock(${FILES_LOCK_KEY})`);
            // A foto nova toma o lugar da antiga
            if (isImage) {
              await tx.delete(projectFiles).where(and(eq(projectFiles.projectId, id), eq(projectFiles.kind, 'image')));
            }
            const [row] = await tx
              .select({ used: sql<number>`coalesce(sum(${projectFiles.size}), 0)::float8` })
              .from(projectFiles);
            if (row!.used + size > quotaBytes) {
              throw new HttpError(
                413,
                `Acabou o espaço para arquivos (${megabytes(row!.used)} de ${megabytes(quotaBytes)}). Apague arquivos antigos de algum projeto.`,
              );
            }
            const [file] = await tx
              .insert(projectFiles)
              .values({
                projectId: id,
                kind: query.kind,
                name: type ? `foto.${type}` : fileName,
                size,
                uploadedBy: Number(request.user.sub),
              })
              .returning({ id: projectFiles.id });
            for (let position = 0; position * CHUNK < size; position++) {
              const data = Buffer.alloc(Math.min(CHUNK, size - position * CHUNK));
              await source.read(data, 0, data.length, position * CHUNK);
              await tx.insert(fileChunks).values({ fileId: file!.id, position, data });
            }
          });
        } finally {
          await source.close();
        }
      } finally {
        await rm(temporary, { force: true });
      }
      return reply.status(201).send(await find(id));
    });

    /** Só o que a tela do projeto mostra: a foto e o STL */
    app.get('/:id/files/:childId/view', async (request, reply) => {
      const file = await findFile(request);
      if (file.kind !== 'image' && !isStl(file.name)) throw forbidden();
      // O conteúdo de um id nunca muda: ver de novo não gasta o tráfego do banco
      reply.header('cache-control', 'private, max-age=31536000, immutable');
      return sendFile(reply, file, VIEW_TYPES[extensionOf(file.name)]!, 'inline');
    });

    app.get('/:id/files/:childId/download', { onRequest: [app.requirePermission('downloadFiles')] }, async (request, reply) => {
      const file = await findFile(request);
      reply.header('cache-control', 'private, no-store');
      return sendFile(reply, file, 'application/octet-stream', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    });

    app.delete('/:id/files/:childId', canEdit, async (request) => {
      const file = await findFile(request);
      await db.delete(projectFiles).where(eq(projectFiles.id, file.id));
      return find(file.projectId);
    });
  };
}
