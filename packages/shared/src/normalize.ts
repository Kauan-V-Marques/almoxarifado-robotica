/** Para comparar nomes: sem acento, sem diferença de maiúsculas e sem espaços sobrando */
export const normalizeName = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
