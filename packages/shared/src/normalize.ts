/** Para comparar nomes: sem acento, sem diferença de maiúsculas e sem espaços sobrando */
export const normalizeName = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Busca como a pessoa digita: sem ligar para acento, maiúsculas nem a ordem das palavras.
 * Cada palavra precisa aparecer em algum dos campos.
 */
export function matchesSearch(search: string, ...fields: string[]): boolean {
  const text = normalizeName(fields.join(' '));
  return normalizeName(search)
    .split(' ')
    .every((word) => text.includes(word));
}
