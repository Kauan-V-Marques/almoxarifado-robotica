// Lê e escreve números do jeito brasileiro: "1.250,5", "R$ 12,90", "0,3 kg".

/** "1.250,5" -> 1250.5; "1.200" é mil e duzentos, "0.125" é decimal. O que não for número dá null. */
export function parseDecimal(text: string): number | null {
  const compact = text.replace(/\s/g, '');
  if (!/^-?\d[\d.]*(,\d+)?$/.test(compact)) return null;
  const thousands = compact.includes(',') || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(compact);
  const value = Number(thousands ? compact.replaceAll('.', '').replace(',', '.') : compact);
  return Number.isFinite(value) ? value : null;
}

const cents = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);

const GRAMS: Record<string, number> = { mg: 0.001, g: 1, gr: 1, grama: 1, gramas: 1, kg: 1000, quilo: 1000, quilos: 1000 };

/** Em gramas. Sem unidade já é grama. */
export function parseWeight(text: string): number | null {
  const [, number, unit = 'g'] = /^(.*?\d)\s*([a-z]+)?\.?$/i.exec(text.trim()) ?? [];
  const value = number === undefined ? null : parseDecimal(number);
  const grams = GRAMS[unit.toLowerCase()];
  return value === null || grams === undefined ? null : cents(value * grams);
}

export const parsePrice = (text: string) => cents(parseDecimal(text.replace(/^\s*R\$/i, '')));

const number = (value: number, digits = 2) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

/** 25 -> "25 g"; 1250 -> "1,25 kg" */
export const formatWeight = (grams: number) =>
  Math.abs(grams) >= 1000 ? `${number(grams / 1000)} kg` : `${number(grams, grams < 10 ? 2 : 1)} g`;

export const formatPrice = (value: number) => `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
