import { existsSync } from 'node:fs';
import path from 'node:path';

import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

/**
 * Serve o build do front pela própria API: arquivos estáticos, cache longo para os assets com
 * hash no nome e fallback de SPA (qualquer rota que não seja /api devolve o index.html).
 * Rotas /api inexistentes continuam respondendo 404 em JSON.
 */
export async function registerWebApp(app: FastifyInstance, distDir: string) {
  const root = path.resolve(distDir);
  if (!existsSync(path.join(root, 'index.html'))) {
    throw new Error(`WEB_DIST_DIR=${distDir} não contém um index.html (rode o build do front).`);
  }

  await app.register(fastifyStatic, {
    root,
    wildcard: false,
    index: false,
    setHeaders: (reply, filePath) => {
      const relative = path.relative(root, filePath).split(path.sep).join('/');
      reply.header(
        'Cache-Control',
        relative.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });

  app.setNotFoundHandler((request, reply) => {
    const url = request.url.split('?')[0] ?? '/';
    const isPage = (request.method === 'GET' || request.method === 'HEAD') && !url.startsWith('/api/') && url !== '/api';
    if (!isPage) {
      return reply.status(404).send({ error: 'Rota não encontrada.' });
    }
    // Um arquivo com extensão que não existe (ex.: /assets/velho.js) é 404, não o index.html
    if (path.extname(url) !== '') {
      return reply.status(404).type('text/plain').send('Not found');
    }
    reply.header('Cache-Control', 'no-cache');
    return reply.sendFile('index.html');
  });
}
