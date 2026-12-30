import { type ApiError, describeError, type User } from '@almox/shared';

export const API_URL = import.meta.env.VITE_API_URL ?? '';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: ApiError['details'],
  ) {
    super(message);
  }
}

export interface Session {
  accessToken: string;
  user: User;
}

// O access token fica só na memória (nunca em localStorage, onde um script malicioso leria).
// Ao recarregar a página, a sessão volta pelo cookie httpOnly de refresh.
let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
let onSessionChange: (user: User | null) => void = () => {};

export function setSessionListener(listener: (user: User | null) => void) {
  onSessionChange = listener;
}

export function startSession(session: Session) {
  accessToken = session.accessToken;
  onSessionChange(session.user);
}

export function clearSession() {
  accessToken = null;
  onSessionChange(null);
}

/** Pede um novo access token. Chamadas simultâneas compartilham a mesma requisição. */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= fetch(`${API_URL}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (response) => {
      if (!response.ok) return null;
      const session = (await response.json()) as Session;
      startSession(session);
      return session;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Mensagem para quando a resposta de erro não traz uma mensagem da API. */
export function errorMessageFor(status: number): string {
  if (status === 429) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  if (status >= 500) return `O servidor está indisponível no momento (HTTP ${status}). Tente de novo em instantes.`;
  return `Erro inesperado (HTTP ${status}).`;
}

async function request(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' });
  } catch (error) {
    // Sem rede ou API fora do ar: o fetch rejeita com "Failed to fetch", que não diz nada ao usuário
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiRequestError(0, 'Não foi possível conectar ao servidor. Verifique sua conexão.');
  }

  // Token expirado: renova uma vez e repete a chamada, sem o usuário perceber
  if (response.status === 401 && retry && !path.startsWith('/api/auth/')) {
    if (await refreshSession()) return request(path, init, false);
    clearSession();
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as Partial<ApiError> | null;
    // Uma página de erro do nginx (502) ou um JSON sem "error" não pode virar mensagem vazia
    const message = 
      typeof body?.error === 'string' && body.error
        ? describeError({ error: body.error, details: body.details })
        : errorMessageFor(response.status);
    throw new ApiRequestError(response.status, message, body?.details);
  }
  return response;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Foto, STL ou arquivo para baixar: o token vai no cabeçalho, então não dá para usar o endereço direto num <img> */
export const getBlob = async (path: string) => (await request(path)).blob();

export const upload = <T>(path: string, file: Blob, method: 'POST' | 'PUT' = 'POST') =>
  api<T>(path, { method, body: file, headers: { 'Content-Type': 'application/octet-stream' } });

export const post = <T>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export const put = <T>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(body) });

export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export const del = (path: string) => api<void>(path, { method: 'DELETE' });
