import { idSchema, type Member, memberUpdateSchema, newMemberSchema } from '@almox/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { hashPassword } from '../auth/password.js';
import type { Database } from '../db/client.js';
import { emailTokens, loans, refreshTokens, users } from '../db/schema.js';
import { businessRule, forbidden, notFound } from '../errors.js';

const idParam = z.object({ id: idSchema });

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Só o capitão vê, cadastra e administra as contas. */
export function memberRoutes(db: Database, captainEmail?: string) {
  async function list(id?: number): Promise<Member[]> {
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        blockedAt: users.blockedAt,
        openLoans: sql<number>`count(${loans.id})::int`,
      })
      .from(users)
      .leftJoin(loans, and(eq(loans.userId, users.id), isNull(loans.returnedAt)))
      .where(and(isNull(users.deletedAt), id === undefined ? undefined : eq(users.id, id)))
      .groupBy(users.id)
      .orderBy(asc(users.name));
    return rows.map(({ blockedAt, ...user }) => ({
      ...user,
      blocked: blockedAt !== null,
      owner: user.email === captainEmail,
    }));
  }

  /** Conta que o capitão pode administrar: nem a própria, nem a do capitão principal. */
  async function lockTarget(tx: Transaction, id: number, actorId: number) {
    // Trava também os capitães: dois que se rebaixam ao mesmo tempo deixariam a equipe sem nenhum
    const captains = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'captain'), isNull(users.blockedAt)))
      .orderBy(asc(users.id))
      .for('update');
    if (!captains.some((captain) => captain.id === actorId)) throw forbidden();

    const [target] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .for('update');
    if (!target) throw notFound('Membro');
    if (target.id === actorId) throw businessRule('Você não pode alterar a sua própria conta por aqui.');
    if (target.email === captainEmail) throw businessRule('A conta do capitão principal não pode ser alterada.');
    return target;
  }

  return async (app: FastifyInstance) => {
    app.addHook('onRequest', app.authenticate);
    app.addHook('onRequest', app.requireCaptain);

    app.get('/', async () => list());

    app.post('/', async (request, reply) => {
      const data = newMemberSchema.parse(request.body);
      const [created] = await db
        .insert(users)
        .values({ name: data.name, email: data.email, role: data.role, passwordHash: await hashPassword(data.password) })
        .returning({ id: users.id });
      const [member] = await list(created!.id);
      return reply.status(201).send(member);
    });

    app.patch('/:id', async (request) => {
      const { id } = idParam.parse(request.params);
      const { role, blocked } = memberUpdateSchema.parse(request.body);
      await db.transaction(async (tx) => {
        await lockTarget(tx, id, Number(request.user.sub));
        await tx
          .update(users)
          .set({ role, blockedAt: blocked === undefined ? undefined : blocked ? new Date() : null })
          .where(eq(users.id, id));
        if (blocked) await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
      });
      const [member] = await list(id);
      return member;
    });

    app.delete('/:id', async (request, reply) => {
      const { id } = idParam.parse(request.params);
      await db.transaction(async (tx) => {
        const target = await lockTarget(tx, id, Number(request.user.sub));
        const history = await tx.select({ returnedAt: loans.returnedAt }).from(loans).where(eq(loans.userId, id));
        const open = history.filter((loan) => loan.returnedAt === null).length;
        if (open > 0) {
          throw businessRule(`${target.name} ainda tem ${open} empréstimo(s) em aberto. Registre a devolução antes de apagar.`);
        }

        await tx.delete(emailTokens).where(eq(emailTokens.email, target.email));
        if (history.length === 0) {
          await tx.delete(users).where(eq(users.id, id));
          return;
        }
        // Com histórico, a linha fica sem os dados pessoais, e o e-mail pode ser cadastrado de novo
        await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
        await tx
          .update(users)
          .set({
            name: 'Conta apagada',
            email: `apagada-${id}@invalid`,
            passwordHash: null,
            googleSub: null,
            role: 'member',
            deletedAt: new Date(),
          })
          .where(eq(users.id, id));
      });
      return reply.status(204).send();
    });
  };
}
