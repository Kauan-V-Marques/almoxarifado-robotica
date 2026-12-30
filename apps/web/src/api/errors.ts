import { ApiRequestError } from './client';

export const messageOf = (error: unknown) =>
  error instanceof ApiRequestError ? error.message : 'Não foi possível conectar à API.';
