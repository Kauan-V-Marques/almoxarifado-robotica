import { can, type Permission, type Role } from '@almox/shared';
import fastifyJwt from '@fastify/jwt';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { forbidden } from '../errors.js';

export interface TokenPayload {
  sub: string; // RFC 7519: o "subject" é texto
  name: string;
  role: Role;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: TokenPayload;
    // As permissões não vão no token: são lidas do banco a cada requisição
    user: TokenPayload & { permissions: Permission[] };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireCaptain: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requirePermission: (permission: Permission) => (request: FastifyRequest) => Promise<void>;
  }
}

export const ACCESS_TOKEN_TTL = '15m';

/** Access token curto (15 min) no header Authorization; o refresh fica num cookie httpOnly. */
export const authPlugin = fp(async (app: FastifyInstance, options: { secret: string; db: Database }) => {
  await app.register(fastifyJwt, { secret: options.secret, sign: { expiresIn: ACCESS_TOKEN_TTL } });

  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    const expired = () => reply.status(401).send({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    try {
      await request.jwtVerify();
    } catch {
      return expired();
    }
    // O token vale 15 minutos, mas bloquear, apagar ou trocar o papel ou as permissões de alguém vale na hora
    const [user] = await options.db
      .select({ role: users.role, permissions: users.permissions, blockedAt: users.blockedAt, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, Number(request.user.sub)));
    if (!user || user.blockedAt || user.deletedAt) return expired();
    request.user.role = user.role;
    request.user.permissions = user.permissions;
  });

  app.decorate('requireCaptain', async (request: FastifyRequest) => {
    if (request.user.role !== 'captain') throw forbidden();
  });

  app.decorate('requirePermission', (permission: Permission) => async (request: FastifyRequest) => {
    if (!can(request.user, permission)) throw forbidden();
  });
});
