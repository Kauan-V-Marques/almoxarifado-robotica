import { describe, expect, it } from 'vitest';

import { loadEnv } from '../src/env.js';

const SECRET = 'um-segredo-de-teste-com-mais-de-32-caracteres';

describe('configuração por variáveis de ambiente', () => {
  it('usa os padrões de desenvolvimento com só o JWT_SECRET', () => {
    expect(loadEnv({ JWT_SECRET: SECRET })).toMatchObject({
      DATABASE_URL: 'postgres://almox:almox@localhost:5432/almox',
      HOST: '0.0.0.0',
      PORT: 3333,
      CORS_ORIGIN: ['http://localhost:5173'],
      LOGIN_RATE_LIMIT: 10,
      TRUST_PROXY: false,
      SEED_DEMO: false,
      NODE_ENV: 'development',
    });
  });

  it('separa as origens do CORS e remove espaços e itens vazios', () => {
    const env = loadEnv({ JWT_SECRET: SECRET, CORS_ORIGIN: 'http://localhost:5173, https://almox.example.com ,' });
    expect(env.CORS_ORIGIN).toEqual(['http://localhost:5173', 'https://almox.example.com']);
  });

  it('variável vazia conta como não definida', () => {
    const env = loadEnv({ JWT_SECRET: SECRET, PORT: '', CORS_ORIGIN: '', SEED_DEMO: '' });
    expect(env.PORT).toBe(3333);
    expect(env.CORS_ORIGIN).toEqual(['http://localhost:5173']);
    expect(env.SEED_DEMO).toBe(false);
  });

  it('converte booleanos e números', () => {
    const env = loadEnv({ JWT_SECRET: SECRET, SEED_DEMO: 'true', TRUST_PROXY: '1', PORT: '8080' });
    expect(env).toMatchObject({ SEED_DEMO: true, TRUST_PROXY: true, PORT: 8080 });
  });

  it('no Render, o endereço público vem de RENDER_EXTERNAL_URL, e APP_URL tem prioridade', () => {
    const render = { JWT_SECRET: SECRET, RENDER_EXTERNAL_URL: 'https://almox.onrender.com' };
    expect(loadEnv(render).APP_URL).toBe('https://almox.onrender.com');
    expect(loadEnv({ ...render, APP_URL: 'https://almox.example.com/' }).APP_URL).toBe('https://almox.example.com');
  });

  it.each([
    ['JWT_SECRET curto', { JWT_SECRET: 'curto' }, /JWT_SECRET/],
    ['porta não numérica', { JWT_SECRET: SECRET, PORT: 'abc' }, /PORT/],
    ['porta fora da faixa', { JWT_SECRET: SECRET, PORT: '70000' }, /PORT/],
    ['origem que não é URL', { JWT_SECRET: SECRET, CORS_ORIGIN: 'localhost:5173' }, /CORS_ORIGIN/],
    ['banco que não é PostgreSQL', { JWT_SECRET: SECRET, DATABASE_URL: 'mysql://localhost/almox' }, /DATABASE_URL/],
    ['booleano inválido', { JWT_SECRET: SECRET, SEED_DEMO: 'talvez' }, /SEED_DEMO/],
    ['Google pela metade', { JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: 'x' }, /GOOGLE_CLIENT_SECRET/],
    ['Brevo pela metade', { JWT_SECRET: SECRET, BREVO_API_KEY: 'x' }, /MAIL_FROM/],
    ['APP_URL com caminho', { JWT_SECRET: SECRET, APP_URL: 'https://a.com/x' }, /APP_URL/],
  ])('recusa %s com mensagem clara', (_case, source, message) => {
    expect(() => loadEnv(source)).toThrow(message);
  });
});
