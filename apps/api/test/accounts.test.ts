import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { promoteCaptain } from '../src/auth/accounts.js';
import { emailTokens, users } from '../src/db/schema.js';
import { ANA, createTestContext, login, type TestContext } from './helpers.js';

const CARLA = { name: 'Carla Dias', email: 'carla@equipe.com', password: 'senhaForte1' };
const CHEFE = 'chefe@equipe.com';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext({ env: { CAPTAIN_EMAIL: CHEFE, APP_URL: 'https://almox.example.com/' } });
});
afterAll(async () => ctx.close());
beforeEach(async () => ctx.reset());

const post = (path: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url: `/api/auth/${path}`, payload });

/** Espera o e-mail (sai em segundo plano) e devolve o token do link. */
async function tokenFromMail(count = 1) {
  await vi.waitFor(() => expect(ctx.mails).toHaveLength(count));
  return /#token=([\w-]+)/.exec(ctx.mails[count - 1]!.text)![1]!;
}

describe('criar conta', () => {
  it('a conta só existe depois de confirmar o e-mail, e a confirmação já entra', async () => {
    const response = await post('register', { ...CARLA, email: ' Carla@Equipe.com ' });
    const token = await tokenFromMail();

    expect(response.statusCode).toBe(202);
    expect(ctx.mails[0]).toMatchObject({ to: CARLA.email });
    expect(ctx.mails[0]!.text).toContain('https://almox.example.com/confirmar-email#token=');
    await expect(login(ctx.app, CARLA.email, CARLA.password)).rejects.toThrow();

    const confirmed = await post('confirm-email', { token });
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json().user).toMatchObject({ email: CARLA.email, role: 'member' });
    expect(confirmed.cookies.some((c) => c.name === 'almox_refresh')).toBe(true);
    await expect(login(ctx.app, CARLA.email, CARLA.password)).resolves.toHaveProperty('token');
    expect((await post('confirm-email', { token })).statusCode).toBe(400);
  });

  it('ninguém escolhe o próprio papel; só o CAPTAIN_EMAIL vira capitão', async () => {
    await post('register', { ...CARLA, role: 'captain' });
    const member = await post('confirm-email', { token: await tokenFromMail() });
    await post('register', { ...CARLA, email: CHEFE });
    const captain = await post('confirm-email', { token: await tokenFromMail(2) });

    expect(member.json().user.role).toBe('member');
    expect(captain.json().user.role).toBe('captain');
  });

  it('e-mail já cadastrado: mesma resposta na tela, e a senha da conta não muda', async () => {
    const fresh = await post('register', CARLA);
    const taken = await post('register', { ...CARLA, email: ANA });
    await vi.waitFor(() => expect(ctx.mails).toHaveLength(2));

    expect(taken.statusCode).toBe(fresh.statusCode);
    expect(taken.json()).toEqual(fresh.json());
    expect(ctx.mails.find((m) => m.to === ANA)?.subject).toContain('já tem conta');
    await expect(login(ctx.app, ANA)).resolves.toHaveProperty('token');
  });

  it('o banco guarda só o hash do link, e a senha pendente também vai com hash', async () => {
    await post('register', CARLA);
    const token = await tokenFromMail();
    const [row] = await ctx.db.select().from(emailTokens);

    expect(JSON.stringify(row)).not.toContain(token);
    expect(row!.passwordHash).toMatch(/^scrypt\$/);
  });

  it('dois cliques ao mesmo tempo no link criam uma conta só', async () => {
    await post('register', CARLA);
    const token = await tokenFromMail();
    const results = await Promise.all([post('confirm-email', { token }), post('confirm-email', { token })]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  });

  it('o mesmo endereço recebe no máximo 5 e-mails por hora', async () => {
    for (let i = 0; i < 7; i++) {
      expect((await post('register', CARLA)).statusCode).toBe(202);
      if (i < 5) await tokenFromMail(i + 1);
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(ctx.mails).toHaveLength(5);
  });
});

describe('recuperar senha', () => {
  it('troca a senha, entra e derruba as sessões antigas; o link vale uma vez', async () => {
    const old = await login(ctx.app, ANA);
    await post('forgot-password', { email: ANA });
    const token = await tokenFromMail();

    const reset = await post('reset-password', { token, password: 'outraSenha9' });

    expect(reset.statusCode).toBe(200);
    expect(reset.json().user.email).toBe(ANA);
    await expect(login(ctx.app, ANA)).rejects.toThrow();
    await expect(login(ctx.app, ANA, 'outraSenha9')).resolves.toHaveProperty('token');
    const refresh = (value: string) =>
      ctx.app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { almox_refresh: value } });
    expect((await refresh(old.refreshCookie)).statusCode).toBe(401);
    expect((await refresh(reset.cookies.find((c) => c.name === 'almox_refresh')!.value)).statusCode).toBe(200);
    expect((await post('reset-password', { token, password: 'maisUma123' })).statusCode).toBe(400);
  });

  it('e-mail sem conta: mesma resposta, e nada é enviado', async () => {
    const known = await post('forgot-password', { email: ANA });
    await tokenFromMail();
    const unknown = await post('forgot-password', { email: 'ninguem@equipe.com' });
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(unknown.statusCode).toBe(202);
    expect(unknown.json()).toEqual(known.json());
    expect(ctx.mails).toHaveLength(1);
  });

  it('recusa link vencido, senha fraca (sem gastar o link) e link de outro tipo', async () => {
    await post('forgot-password', { email: ANA });
    const token = await tokenFromMail();

    expect((await post('reset-password', { token, password: 'fraca' })).statusCode).toBe(400);
    expect((await post('confirm-email', { token })).statusCode).toBe(400);
    await ctx.db.update(emailTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await post('reset-password', { token, password: 'outraSenha9' })).statusCode).toBe(400);
    await expect(login(ctx.app, ANA)).resolves.toHaveProperty('token');
  });
});

describe('configuração', () => {
  it('sem envio de e-mail, a API avisa a tela e recusa o cadastro com um motivo claro', async () => {
    const off = await createTestContext({ services: { mailer: null } });
    try {
      const config = await off.app.inject({ method: 'GET', url: '/api/auth/config' });
      const register = await off.app.inject({ method: 'POST', url: '/api/auth/register', payload: CARLA });
      expect(config.json()).toEqual({ google: false, email: false });
      expect(register.statusCode).toBe(503);
    } finally {
      await off.close();
    }
  });

  it('limita os pedidos de e-mail por IP', async () => {
    const limited = await createTestContext({ env: { EMAIL_RATE_LIMIT: '1' } });
    try {
      const ask = () =>
        limited.app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'x@equipe.com' } });
      expect((await ask()).statusCode).toBe(202);
      expect((await ask()).statusCode).toBe(429);
    } finally {
      await limited.close();
    }
  });

  it('CAPTAIN_EMAIL promove quem já tinha conta', async () => {
    await promoteCaptain(ctx.db, ANA);
    const [ana] = await ctx.db.select().from(users).where(eq(users.email, ANA));
    expect(ana!.role).toBe('captain');
  });
});
