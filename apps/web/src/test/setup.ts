import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { clearSession } from '../api/client';
import { clearToast } from '../components/toast';
import { resetMockData } from '../mocks/handlers';
import { server } from '../mocks/server';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
// O jsdom não desenha imagem nenhuma
URL.createObjectURL = () => 'blob:teste';
URL.revokeObjectURL = () => undefined;

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockData();
  sessionStorage.clear();
  clearSession();
  clearToast();
});
afterAll(() => server.close());

// O fetch do Node não entende o File do jsdom (no navegador os dois são o mesmo): manda os bytes
const originalFetch = globalThis.fetch;
beforeAll(() => {
  const patched = globalThis.fetch;
  globalThis.fetch = async (input, init) =>
    patched(input, init?.body instanceof Blob ? { ...init, body: await init.body.arrayBuffer() } : init);
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});
