import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { api, ApiRequestError, errorMessageFor, startSession } from '../api/client';
import { server } from '../mocks/server';

const session = {
  accessToken: 'token-valido',
  user: { id: 1, name: 'Capitã Demo', email: 'capitao@almox.dev', role: 'captain' as const, permissions: [] },
};

async function captureError(promise: Promise<unknown>): Promise<ApiRequestError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiRequestError);
    return error as ApiRequestError;
  }
  throw new Error('a chamada deveria ter falhado');
}

describe('cliente HTTP', () => {
  it('sem conexão com a API, lança um erro legível com status 0', async () => {
    startSession(session);
    server.use(http.get('*/api/dashboard', () => HttpResponse.error()));

    const error = await captureError(api('/api/dashboard'));

    expect(error.status).toBe(0);
    expect(error.message).toBe('Não foi possível conectar ao servidor. Verifique sua conexão.');
  });

  it('página de erro em HTML (502 do nginx) vira mensagem com o status', async () => {
    startSession(session);
    server.use(
      http.get('*/api/dashboard', () => new HttpResponse('<html>502 Bad Gateway</html>', { status: 502 })),
    );

    const error = await captureError(api('/api/dashboard'));

    expect(error.status).toBe(502);
    expect(error.message).toContain('HTTP 502');
  });

  it('JSON de erro sem o campo "error" não gera mensagem vazia', async () => {
    startSession(session);
    server.use(http.get('*/api/dashboard', () => HttpResponse.json({ message: 'Not Found' }, { status: 404 })));

    const error = await captureError(api('/api/dashboard'));

    expect(error.message).toBe('Erro inesperado (HTTP 404).');
  });

  it('mantém a mensagem e os detalhes de validação da API', async () => {
    startSession(session);
    server.use(
      http.post('*/api/components', () =>
        HttpResponse.json({ error: 'Dados inválidos.', details: { sku: ['SKU inválido'] } }, { status: 400 }),
      ),
    );

    const error = await captureError(api('/api/components', { method: 'POST', body: '{}' }));

    expect(error.status).toBe(400);
    expect(error.message).toBe('Dados inválidos.\nCódigo (SKU): SKU inválido');
    expect(error.details).toEqual({ sku: ['SKU inválido'] });
  });

  it('mensagens padrão por status', () => {
    expect(errorMessageFor(429)).toContain('Muitas tentativas');
    expect(errorMessageFor(503)).toContain('HTTP 503');
    expect(errorMessageFor(418)).toBe('Erro inesperado (HTTP 418).');
  });
});
