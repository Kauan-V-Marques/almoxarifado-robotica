import { useLocation } from 'react-router';

/** Token dos links de e-mail, que vem depois do "#" para nunca ser enviado ao servidor na URL. */
export function useLinkToken(): string {
  const { hash } = useLocation();
  return new URLSearchParams(hash.slice(1)).get('token') ?? '';
}
