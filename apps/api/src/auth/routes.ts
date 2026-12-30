import {
  type AuthConfig,
  confirmEmailSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type User,
} from '@almox/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Database } from '../db/client.js';
import { refreshTokens, users } from '../db/schema.js';
import { blocked, HttpError } from '../errors.js';
import type { Mailer } from '../mail.js';
import { accounts, PasswordRequiredError } from './accounts.js';
import { type Google, newAttempt } from './google.js';
import { hashPassword, newToken, sha256, verifyPassword } from './password.js';
import type { TokenPayload } from './plugin.js';

const REFRESH_COOKIE = 'almox_refresh';
const REFRESH_TTL_DAYS = 7;
const GOOGLE_COOKIE = 'almox_google';
const GOOGLE_PATH = '/api/auth/google';

// Só páginas do próprio site ("/emprestimos"): nunca um endereço de fora
// Uma página do site, com ou sem número e filtro (/projetos/3, /componentes?estoque=2); nunca outro site
const nextPath = z.string().max(200).regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*(?:\?[a-z0-9=&-]*)?)?$/).catch('/');
const googleCookieSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string(), next: nextPath });
const googleCallbackSchema = z.object({ code: z.string().min(1), state: z.string().min(1) });

interface AuthOptions {
  secureCookies: boolean;
  loginRateLimit: number;
  emailRateLimit: number;
  appUrl: string;
  captainEmail?: string;
  mailer: Mailer | null;
  google: Google | null;
}

export function authRoutes(db: Database, options: AuthOptions) {
  const { google, mailer } = options;
  const account = accounts(db, options);
  // Conferida quando o e-mail não existe: sem isto a resposta mais rápida revelaria quem tem conta
  const dummyHash = hashPassword('senha de ninguém');

  return async (app: FastifyInstance) => {
    const toUser = ({ id, name, email, role, permissions }: typeof users.$inferSelect): User => ({
      id,
      name,
      email,
      role,
      permissions,
    });

    async function startSession(reply: FastifyReply, user: typeof users.$inferSelect) {
      if (user.blockedAt) throw blocked();
      const { token, hash } = newToken();
      await db.insert(refreshTokens).values({
        userId: user.id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 86_400_000),
      });
      reply.setCookie(REFRESH_COOKIE, token, {
        httpOnly: true, // JavaScript da página não consegue ler
        secure: options.secureCookies,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: REFRESH_TTL_DAYS * 86_400,
      });
      const payload: TokenPayload = { sub: String(user.id), name: user.name, role: user.role };
      return { accessToken: await reply.jwtSign(payload), user: toUser(user) };
    }

    // Limite de tentativas por IP contra força bruta
    app.post(
      '/login',
      { config: { rateLimit: { max: options.loginRateLimit, timeWindow: '1 minute' } } },
      async (request, reply) => {
        const { email, password } = loginSchema.parse(request.body);
        const [user] = await db.select().from(users).where(eq(users.email, email));

        // Mesma mensagem para e-mail inexistente e senha errada: não revela quem tem conta
        const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
        if (!user?.passwordHash || !passwordOk) {
          throw new HttpError(401, 'E-mail ou senha incorretos.');
        }
        return startSession(reply, user);
      },
    );

    app.get('/config', async (): Promise<AuthConfig> => ({ google: google !== null, email: mailer !== null }));

    // ---------- Cadastro e senha nova (links por e-mail) ----------

    const emailLimit = { config: { rateLimit: { max: options.emailRateLimit, timeWindow: '1 hour' } } };
    const requireMailer = () => {
      if (!mailer) throw new HttpError(503, 'O envio de e-mails não está configurado neste servidor.');
      return mailer;
    };
    /** Responde sem esperar o e-mail sair: o tempo de resposta revelaria quem tem conta. */
    const inBackground = (request: FastifyRequest, task: Promise<void>) => {
      task.catch((error: unknown) => request.log.error({ err: error }, 'e-mail não enviado'));
    };

    app.post('/register', emailLimit, async (request, reply) => {
      const data = registerSchema.parse(request.body);
      inBackground(request, account.requestSignup(requireMailer(), data));
      return reply.status(202).send({ message: 'Enviamos um link para o seu e-mail.' });
    });

    app.post('/confirm-email', async (request, reply) => {
      const { token } = confirmEmailSchema.parse(request.body);
      return startSession(reply, await account.confirmSignup(token));
    });

    app.post('/forgot-password', emailLimit, async (request, reply) => {
      const { email } = forgotPasswordSchema.parse(request.body);
      inBackground(request, account.requestReset(requireMailer(), email));
      return reply.status(202).send({ message: 'Se houver uma conta com este e-mail, enviamos um link.' });
    });

    app.post('/reset-password', async (request, reply) => {
      const { token, password } = resetPasswordSchema.parse(request.body);
      return startSession(reply, await account.resetPassword(token, password));
    });

    // ---------- Google (OpenID Connect) ----------

    if (google) {
      // Lax, e não Strict: o cookie precisa voltar na navegação que vem do site do Google
      const cookie = { httpOnly: true, secure: options.secureCookies, sameSite: 'lax', path: GOOGLE_PATH } as const;

      app.get('/google', async (request, reply) => {
        const { next } = z.object({ next: nextPath }).parse(request.query);
        const attempt = newAttempt();
        reply.setCookie(GOOGLE_COOKIE, JSON.stringify({ ...attempt, next }), { ...cookie, maxAge: 600 });
        return reply.redirect(google.authorizeUrl(attempt));
      });

      app.get('/google/callback', async (request, reply) => {
        const fail = (reason: string) => reply.redirect(`${options.appUrl}/login?erro=${reason}`);
        reply.clearCookie(GOOGLE_COOKIE, cookie);
        try {
          const query = googleCallbackSchema.safeParse(request.query);
          if (!query.success) return fail('google-cancelado');
          const attempt = googleCookieSchema.parse(JSON.parse(request.cookies[GOOGLE_COOKIE] ?? '{}'));
          // O login tem que terminar no mesmo navegador em que começou (CSRF)
          if (attempt.state !== query.data.state) return fail('google-falhou');

          const user = await account.fromGoogle(await google.exchange(query.data.code, attempt));
          // Só o cookie de refresh: ao abrir, o site troca por um access token, como num F5
          await startSession(reply, user);
          return reply.redirect(`${options.appUrl}${attempt.next}`);
        } catch (error) {
          if (error instanceof PasswordRequiredError) return fail('google-use-senha');
          if (error instanceof HttpError && error.statusCode === 403) return fail('conta-bloqueada');
          request.log.warn({ err: error }, 'login com Google falhou');
          return fail('google-falhou');
        }
      });
    }

    // Troca o refresh token por um novo par (rotação): cada refresh só pode ser usado uma vez
    app.post('/refresh', async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE];
      if (!token) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');

      const [stored] = await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(refreshTokens.tokenHash, sha256(token)),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, new Date()),
          ),
        )
        .returning();
      if (!stored) {
        reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
        throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
      }

      const [user] = await db.select().from(users).where(eq(users.id, stored.userId));
      if (!user) throw new HttpError(401, 'Usuário não existe mais.');
      return startSession(reply, user);
    });

    app.post('/logout', async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE];
      if (token) {
        await db
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(eq(refreshTokens.tokenHash, sha256(token)));
      }
      reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
      return reply.status(204).send();
    });

    app.get('/me', { onRequest: [app.authenticate] }, async (request) => {
      const [user] = await db.select().from(users).where(eq(users.id, Number(request.user.sub)));
      if (!user) throw new HttpError(401, 'Usuário não existe mais.');
      return toUser(user);
    });
  };
}
