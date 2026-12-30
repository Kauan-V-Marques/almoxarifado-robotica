import type { RegisterInput, Role } from '@almox/shared';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';

import type { Database } from '../db/client.js';
import { emailTokens, refreshTokens, users } from '../db/schema.js';
import { conflict, HttpError } from '../errors.js';
import type { Mailer } from '../mail.js';
import { defaultPermissions } from '../permissions.js';
import type { GoogleProfile } from './google.js';
import { hashPassword, newToken, sha256 } from './password.js';

type UserRow = typeof users.$inferSelect;
type EmailTokenRow = typeof emailTokens.$inferSelect;

const HOUR = 3_600_000;
const SIGNUP_TTL = 24 * HOUR;
const RESET_TTL = HOUR;
/** E-mails por hora para o mesmo endereço: ninguém usa o site para encher a caixa de outra pessoa. */
const MAX_EMAILS_PER_HOUR = 5;

const invalidLink = () => new HttpError(400, 'Este link é inválido, já foi usado ou venceu. Peça um novo.');

/** O e-mail do Google é de quem já tem conta com senha, mas o Google não garante que seja a mesma pessoa. */
export class PasswordRequiredError extends Error {}

/** Quem já tinha conta quando CAPTAIN_EMAIL foi configurado vira capitão na próxima subida da API. */
export async function promoteCaptain(db: Database, email: string) {
  await db.update(users).set({ role: 'captain' }).where(eq(users.email, email));
}

export function accounts(db: Database, options: { appUrl: string; captainEmail?: string }) {
  const roleFor = (email: string): Role => (email === options.captainEmail ? 'captain' : 'member');
  const link = (path: string, token: string) =>
    // Depois do "#": o navegador não envia o token ao servidor nem no Referer, então ele não vai para logs
    `${options.appUrl}${path}#token=${token}`;

  /** Grava o hash do link e devolve o token, ou null se o endereço já recebeu e-mails demais. */
  async function issue(data: Pick<EmailTokenRow, 'kind' | 'email'> & Partial<EmailTokenRow>, ttl: number) {
    const now = Date.now();
    await db.delete(emailTokens).where(lt(emailTokens.expiresAt, new Date(now - HOUR)));
    const recent = await db.$count(
      emailTokens,
      and(eq(emailTokens.email, data.email), gt(emailTokens.createdAt, new Date(now - HOUR))),
    );
    if (recent >= MAX_EMAILS_PER_HOUR) return null;

    const { token, hash } = newToken();
    await db.insert(emailTokens).values({ ...data, tokenHash: hash, expiresAt: new Date(now + ttl) });
    return token;
  }

  return {
    /** Com o e-mail já cadastrado, quem avisa é o e-mail, nunca a tela: ela não revela quem tem conta. */
    async requestSignup(mailer: Mailer, input: Required<RegisterInput>) {
      const passwordHash = await hashPassword(input.password);
      const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
      if (existing) {
        const token = await issue({ kind: 'reset', email: input.email }, RESET_TTL);
        if (!token) return;
        await mailer.send({
          to: input.email,
          subject: 'Você já tem conta no Almoxarifado',
          text: [
            'Alguém tentou criar uma conta com este e-mail, mas ela já existe.',
            `Se foi você, entre em ${options.appUrl}/login`,
            `Esqueceu a senha? Crie uma nova (o link vale 1 hora):\n${link('/redefinir-senha', token)}`,
            'Se não foi você, ignore este e-mail.',
          ].join('\n\n'),
        });
        return;
      }

      const token = await issue({ kind: 'signup', email: input.email, name: input.name, passwordHash }, SIGNUP_TTL);
      if (!token) return;
      await mailer.send({
        to: input.email,
        subject: 'Confirme seu e-mail no Almoxarifado',
        text: [
          'Para criar sua conta no Almoxarifado da Equipe, confirme seu e-mail (o link vale 24 horas):',
          link('/confirmar-email', token),
          'Se não foi você quem pediu, ignore este e-mail: nenhuma conta será criada.',
        ].join('\n\n'),
      });
    },

    async confirmSignup(token: string): Promise<UserRow> {
      return db.transaction(async (tx) => {
        // DELETE ... RETURNING: dois cliques ao mesmo tempo não usam o link duas vezes
        const [pending] = await tx
          .delete(emailTokens)
          .where(
            and(
              eq(emailTokens.tokenHash, sha256(token)),
              eq(emailTokens.kind, 'signup'),
              gt(emailTokens.expiresAt, new Date()),
            ),
          )
          .returning();
        if (!pending) throw invalidLink();

        const [user] = await tx
          .insert(users)
          .values({
            name: pending.name!,
            email: pending.email,
            passwordHash: pending.passwordHash,
            role: roleFor(pending.email),
            permissions: await defaultPermissions(tx),
          })
          .onConflictDoNothing()
          .returning();
        if (!user) throw conflict('Esta conta já foi criada. Entre com seu e-mail.');
        await tx.delete(emailTokens).where(eq(emailTokens.email, pending.email));
        return user;
      });
    },

    async requestReset(mailer: Mailer, email: string) {
      const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (!user) return;
      const token = await issue({ kind: 'reset', email }, RESET_TTL);
      if (!token) return;
      await mailer.send({
        to: email,
        subject: 'Crie uma senha nova no Almoxarifado',
        text: [
          'Recebemos um pedido para trocar sua senha. Crie a nova aqui (o link vale 1 hora):',
          link('/redefinir-senha', token),
          'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
        ].join('\n\n'),
      });
    },

    async resetPassword(token: string, password: string): Promise<UserRow> {
      const passwordHash = await hashPassword(password);
      return db.transaction(async (tx) => {
        const [reset] = await tx
          .delete(emailTokens)
          .where(
            and(
              eq(emailTokens.tokenHash, sha256(token)),
              eq(emailTokens.kind, 'reset'),
              gt(emailTokens.expiresAt, new Date()),
            ),
          )
          .returning();
        if (!reset) throw invalidLink();

        const [user] = await tx.update(users).set({ passwordHash }).where(eq(users.email, reset.email)).returning();
        if (!user) throw invalidLink();
        // Quem estava com a senha antiga sai de todos os aparelhos, e os outros links deixam de valer
        await tx.delete(emailTokens).where(eq(emailTokens.email, reset.email));
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, user.id), isNull(refreshTokens.revokedAt)));
        return user;
      });
    },

    /** Entra na conta ligada a este Google, liga a uma conta com o mesmo e-mail ou cria uma nova. */
    async fromGoogle(profile: GoogleProfile): Promise<UserRow> {
      const [linked] = await db.select().from(users).where(eq(users.googleSub, profile.sub));
      if (linked) return linked;

      const [existing] = await db.select().from(users).where(eq(users.email, profile.email));
      if ((existing || profile.email === options.captainEmail) && !profile.authoritative) {
        throw new PasswordRequiredError();
      }
      if (existing) {
        const [user] = await db
          .update(users)
          .set({ googleSub: profile.sub })
          .where(and(eq(users.id, existing.id), isNull(users.googleSub)))
          .returning();
        if (!user) throw new PasswordRequiredError(); // já ligada a outra conta Google
        return user;
      }

      const [created] = await db
        .insert(users)
        .values({
          name: profile.name,
          email: profile.email,
          googleSub: profile.sub,
          role: roleFor(profile.email),
          permissions: await defaultPermissions(db),
        })
        .onConflictDoNothing()
        .returning();
      if (created) return created;
      // Dois logins ao mesmo tempo: o outro acabou de criar a conta
      const [winner] = await db.select().from(users).where(eq(users.googleSub, profile.sub));
      if (!winner) throw new PasswordRequiredError();
      return winner;
    },
  };
}
