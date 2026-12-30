// Transforma as abas da planilha em rascunhos de peça, que a pessoa completa na tela antes de importar.
import { type Category, type ImportRow, importRowSchema, normalizeName } from '@almox/shared';

import { type CellValue, type Column, type Layout, type Sheet, textOf, toCategory, toNumber, toPrice, toWeight } from './columns';

export type { Sheet } from './columns';

/** Os campos ficam como texto, do jeito que aparecem na tela; vazio = falta a informação */
export interface Draft {
  /** Onde está na planilha: "Sumô, linha 5" */
  ref: string;
  name: string;
  stock: string;
  quantity: string;
  sku: string;
  category: Category | '';
  minQuantity: string;
  location: string;
  /** Em gramas */
  weight: string;
  price: string;
  dimensions: string;
}

export interface ReadOptions {
  layouts: Record<string, Layout>;
  /** Estoque das linhas que não dizem qual é */
  defaultStock: string;
  /** Usa o nome da aba como estoque quando não há coluna de estoque */
  stockFromSheetName: boolean;
  stockNames: string[];
}

const TOTALS = new Set(['total', 'total geral', 'subtotal', 'soma']);

/**
 * "mot n20_1k" -> "MOT-N20-1K"; código de 1 ou 2 algarismos ganha zeros à esquerda. Sempre sai válido:
 * o que não serve como código fica vazio, e a API cria um pelo nome.
 */
function toSku(cell: CellValue | undefined): string {
  const sku = normalizeName(textOf(cell))
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .slice(0, 21)
    .replace(/^-/, '')
    .slice(0, 20)
    .replace(/-$/, '');
  if (/^\d+$/.test(sku)) return sku.padStart(3, '0');
  return sku.length < 3 ? '' : sku;
}

const decimal = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

export function readDrafts(sheets: Sheet[], options: ReadOptions): Draft[] {
  const known = new Map(options.stockNames.map((name) => [normalizeName(name), name]));
  const readable = sheets.filter(({ sheet }) => options.layouts[sheet]);

  return readable.flatMap(({ sheet, data }) => {
    const { headerIndex, columns } = options.layouts[sheet]!;
    const weightTitle = headerIndex < 0 || columns.weight === undefined ? '' : textOf(data[headerIndex]![columns.weight]);
    const weightUnit = /\b(kg|quilos?)\b/i.test(weightTitle) ? 'kg' : 'g';
    let sectionStock = options.stockFromSheetName ? sheet.trim() : options.defaultStock;

    return data.slice(headerIndex + 1).flatMap((cells, offset): Draft[] => {
      const cell = (column: Column) => (columns[column] === undefined ? undefined : cells[columns[column]]);
      const filled = cells.map(textOf).filter(Boolean);
      // Uma linha só com "SUMÔ" separa as peças de baixo, quando não há coluna de estoque
      const section = filled.length === 1 && columns.stock === undefined ? known.get(normalizeName(filled[0]!)) : undefined;
      if (section) {
        sectionStock = section;
        return [];
      }
      const name = textOf(cell('name'));
      if (filled.length === 0 || TOTALS.has(normalizeName(name)) || (!name && TOTALS.has(normalizeName(filled[0]!)))) return [];
      // Sem nome e sem quantidade não é peça: é anotação solta
      if (!name && toNumber(cell('quantity')) === null) return [];

      const line = headerIndex + offset + 2;
      const stock = textOf(cell('stock'));
      return [
        {
          ref: readable.length > 1 ? `${sheet}, linha ${line}` : `Linha ${line}`,
          name,
          stock: known.get(normalizeName(stock)) ?? (stock || sectionStock),
          quantity: String(toNumber(cell('quantity')) ?? ''),
          sku: toSku(cell('sku')),
          category: toCategory(cell('category')) ?? '',
          minQuantity: String(toNumber(cell('minQuantity')) ?? ''),
          location: textOf(cell('location')),
          weight: decimal(toWeight(cell('weight'), weightUnit)),
          price: decimal(toPrice(cell('price'))),
          dimensions: textOf(cell('dimensions')),
        },
      ];
    });
  });
}

/** Pronta para a API, ou o que falta corrigir. Campo opcional vazio não vai: a API mantém o atual ou usa o padrão. */
export function toImportRow(draft: Draft): { row: ImportRow; error?: undefined } | { row?: undefined; error: string } {
  if (!draft.name.trim()) return { error: 'Falta o nome' };
  if (!draft.quantity.trim()) return { error: 'Falta a quantidade' };
  const result = importRowSchema.safeParse({
    ref: draft.ref,
    stock: draft.stock,
    name: draft.name,
    quantity: draft.quantity.replace(',', '.'),
    sku: draft.sku || undefined,
    category: draft.category || undefined,
    minQuantity: draft.minQuantity || undefined,
    location: draft.location.trim() || undefined,
    weightG: draft.weight.trim() || undefined,
    price: draft.price.trim() || undefined,
    dimensions: draft.dimensions.trim() || undefined,
  });
  return result.success ? { row: result.data } : { error: result.error.issues.map((issue) => issue.message).join('; ') };
}

/** Soma as linhas repetidas na primeira de cada peça. `duplicateOf` vem da conferência da API. */
export function mergeDuplicates(drafts: Draft[], duplicateOf: Map<string, string>): Draft[] {
  const totals = new Map(drafts.map((draft) => [draft.ref, Number(draft.quantity)]));
  for (const [ref, first] of duplicateOf) totals.set(first, totals.get(first)! + totals.get(ref)!);
  return drafts
    .filter((draft) => !duplicateOf.has(draft.ref))
    .map((draft) => ([...duplicateOf.values()].includes(draft.ref) ? { ...draft, quantity: String(totals.get(draft.ref)) } : draft));
}
