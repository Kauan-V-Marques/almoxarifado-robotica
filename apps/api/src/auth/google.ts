import { createHash, randomBytes } from 'node:crypto';

import { z } from 'zod';

import type { Env } from '../env.js';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 10_000;

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  /**
   * O Google responde por este e-mail (Gmail ou Workspace). Em outros domínios ele só foi
   * conferido um dia, então não basta para entrar numa conta que já existe.
   */
  authoritative: boolean;
}

/** Valores de uso único de uma tentativa de login, guardados num cookie até a volta do Google. */
export interface GoogleAttempt {
  state: string;
  nonce: string;
  verifier: string;
}

export interface Google {
  authorizeUrl: (attempt: GoogleAttempt) => string;
  exchange: (code: string, attempt: GoogleAttempt) => Promise<GoogleProfile>;
}

export function newAttempt(): GoogleAttempt {
  const random = () => randomBytes(32).toString('base64url');
  return { state: random(), nonce: random(), verifier: random() };
}

const claimsSchema = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(255),
  email: z.string().trim().toLowerCase().pipe(z.email().max(120)),
  email_verified: z.literal(true),
  name: z.string().optional(),
  hd: z.string().optional(),
});

/** Confere e lê o ID token. A assinatura é dispensável: ele vem direto do Google, por TLS (OIDC Core 3.1.3.7). */
export function readIdToken(idToken: string, expected: { clientId: string; nonce: string }): GoogleProfile {
  const payload = idToken.split('.')[1] ?? '';
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
  if (claims.aud !== expected.clientId) throw new Error('ID token emitido para outro aplicativo');
  if (claims.nonce !== expected.nonce) throw new Error('ID token de outra tentativa de login');
  if (claims.exp * 1000 <= Date.now()) throw new Error('ID token vencido');
  return {
    sub: claims.sub,
    email: claims.email,
    name: (claims.name?.trim() || claims.email.split('@')[0]!).slice(0, 80),
    authoritative: claims.email.endsWith('@gmail.com') || claims.hd !== undefined,
  };
}

/** OAuth 2.0 / OpenID Connect com authorization code + PKCE. null = login com Google desligado. */
export function googleClient(
  env: Pick<Env, 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET' | 'APP_URL'>,
  request: typeof fetch = fetch,
): Google | null {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!clientId || !clientSecret) return null;
  const redirectUri = `${env.APP_URL}/api/auth/google/callback`;

  return {
    authorizeUrl: ({ state, nonce, verifier }) =>
      `${AUTHORIZE_URL}?${new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      })}`,

    async exchange(code, { nonce, verifier }) {
      const response = await request(TOKEN_URL, {
        method: 'POST',
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Google respondeu HTTP ${response.status}: ${await response.text()}`);
      const { id_token } = z.object({ id_token: z.string() }).parse(await response.json());
      return readIdToken(id_token, { clientId, nonce });
    },
  };
}
