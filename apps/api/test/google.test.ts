import { createHash } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { googleClient, newAttempt } from '../src/auth/google.js';
import { users } from '../src/db/schema.js';
import { brevoMailer } from '../src/mail.js';
import { ANA, createTestContext, login, type TestContext } from './helpers.js';

const APP_URL = 'https://almox.example.com';
const ENV = { GOOGLE_CLIENT_ID: 'meu-app', GOOGLE_CLIENT_SECRET: 'segredo', APP_URL };

/** Faz o papel do Google: guarda o nonce e o PKCE da ida e só entrega o token se a volta bater. */
let claims: Record<string, unknown> = {};
let started: URLSearchParams;
const fakeToken = async (_url: unknown, init?: RequestInit) => {
  const body = init!.body as URLSearchParams;
  const challenge = createHash('sha256').update(body.get('code_verifier')!).digest('base64url');
  if (body.get('code') !== 'codigo' || challenge !== started.get('code_challenge')) {
    return new Response('{"error":"invalid_grant"}', { status: 400 });
  }
  const payload = {
    iss: 'https://accounts.google.com',
    aud: 'meu-app',
    exp: Date.now() / 1000 + 3600,
    nonce: started.get('nonce'),
    sub: 'google-1',
    email: 'dani@gmail.com',
    email_verified: true,
    name: 'Dani Rocha',
    ...claims,
  };
  return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.x` });
};

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext({
    env: { APP_URL, CAPTAIN_EMAIL: 'chefe@gmail.com' },
    services: { google: googleClient(ENV, fakeToken as typeof fetch) },
  });
});
afterAll(async () => ctx.close());
beforeEach(async () => {
  claims = {};
  await ctx.reset();
});

async function start(next = '/') {
  const response = await ctx.app.inject({ method: 'GET', url: `/api/auth/google?next=${encodeURIComponent(next)}` });
  started = new URL(response.headers.location!).searchParams;
  return { response, cookie: response.cookies.find((c) => c.name === 'almox_google')! };
}

async function signIn(options: { next?: string; state?: string } = {}) {
  const { cookie } = await start(options.next);
  const response = await ctx.app.inject({
    method: 'GET',
    url: `/api/auth/google/callback?code=codigo&state=${options.state ?? started.get('state')}`,
    cookies: { almox_google: cookie.value },
  });
  const session = response.cookies.find((c) => c.name === 'almox_refresh')?.value;
  return { location: response.headers.location, session };
}

const whoami = async (session: string) =>
  (await ctx.app.inject({ method: 'POST', url: '/api/auth/refresh', cookies: { almox_refresh: session } })).json().user;

describe('login com Google', () => {
  it('manda para o Google com state, nonce e PKCE num cookie httpOnly', async () => {
    const { response, cookie } = await start();

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(Object.fromEntries(started)).toMatchObject({
      client_id: 'meu-app',
      redirect_uri: `${APP_URL}/api/auth/google/callback`,
      scope: 'openid email profile',
      code_challenge_method: 'S256',
    });
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  });

  it('cria a conta na primeira vez, volta para a página pedida e reconhece a pessoa depois', async () => {
    const first = await signIn({ next: '/emprestimos' });
    const created = await whoami(first.session!);
    claims = { email: 'dani.novo@gmail.com' }; // trocou o e-mail; o "sub" é o mesmo
    const again = await whoami((await signIn()).session!);

    expect(first.location).toBe(`${APP_URL}/emprestimos`);
    expect(created).toMatchObject({ name: 'Dani Rocha', email: 'dani@gmail.com', role: 'member' });
    expect(again.id).toBe(created.id);
  });

  it.each([
    ['/projetos/3', '/projetos/3'],
    ['/componentes?estoque=5', '/componentes?estoque=5'],
    ['//evil.example', '/'],
    ['/@evil.example', '/'],
    ['https://evil.example', '/'],
  ])('pedindo para voltar a %s, volta para %s', async (next, expected) => {
    expect((await signIn({ next })).location).toBe(`${APP_URL}${expected}`);
  });

  it('o CAPTAIN_EMAIL entra como capitão', async () => {
    claims = { email: 'chefe@gmail.com' };
    expect((await whoami((await signIn()).session!)).role).toBe('captain');
  });

  it('liga ao cadastro com o mesmo e-mail, e a senha continua valendo', async () => {
    claims = { email: ANA, hd: 'almox.dev' };
    const user = await whoami((await signIn()).session!);

    expect(user.name).toBe('Ana Souza');
    await expect(login(ctx.app, ANA)).resolves.toHaveProperty('token');
  });

  it('não entra em conta existente quando o Google não garante o e-mail', async () => {
    claims = { email: ANA };
    const { location, session } = await signIn();
    const [ana] = await ctx.db.select().from(users).where(eq(users.email, ANA));

    expect(location).toBe(`${APP_URL}/login?erro=google-use-senha`);
    expect(session).toBeUndefined();
    expect(ana!.googleSub).toBeNull();
  });

  it.each([
    ['e-mail não verificado', { email_verified: false }],
    ['token de outro aplicativo', { aud: 'outro-app' }],
    ['token vencido', { exp: 1 }],
    ['nonce de outra tentativa', { nonce: 'outro' }],
    ['emissor falso', { iss: 'https://evil.example' }],
  ])('recusa %s', async (_case, override) => {
    claims = override;
    const { location, session } = await signIn();
    expect(location).toBe(`${APP_URL}/login?erro=google-falhou`);
    expect(session).toBeUndefined();
  });

  it('recusa state trocado e volta sem cookie (CSRF)', async () => {
    expect(await signIn({ state: 'forjado' })).toEqual({ location: `${APP_URL}/login?erro=google-falhou`, session: undefined });
    const noCookie = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/callback?code=codigo&state=x' });
    expect(noCookie.headers.location).toBe(`${APP_URL}/login?erro=google-falhou`);
  });

  it('cancelar no Google volta ao login com o motivo', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/auth/google/callback?error=access_denied' });
    expect(response.headers.location).toBe(`${APP_URL}/login?erro=google-cancelado`);
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example'])('nunca redireciona para fora: %s', async (next) => {
    expect((await signIn({ next })).location).toBe(`${APP_URL}/`);
  });

  it('sem credenciais, o login com Google fica desligado', () => {
    expect(googleClient({ ...ENV, GOOGLE_CLIENT_ID: undefined })).toBeNull();
    expect(newAttempt().state).not.toBe(newAttempt().state);
  });
});

describe('envio pelo Brevo', () => {
  it('manda a chave e o texto, e falha quando a API recusa', async () => {
    let sent: { url: unknown; init?: RequestInit } | undefined;
    const respond = (status: number) => (async (url: unknown, init?: RequestInit) => {
      sent = { url, init };
      return new Response('{}', { status });
    }) as typeof fetch;
    const mail = { to: ANA, subject: 'Oi', text: 'Olá' };

    await brevoMailer('chave', 'time@equipe.com', respond(201)).send(mail);
    expect(sent!.url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(sent!.init!.headers).toMatchObject({ 'api-key': 'chave' });
    expect(JSON.parse(sent!.init!.body as string)).toMatchObject({ to: [{ email: ANA }], subject: 'Oi', textContent: 'Olá' });
    await expect(brevoMailer('x', 'time@equipe.com', respond(401)).send(mail)).rejects.toThrow('HTTP 401');
  });
});
