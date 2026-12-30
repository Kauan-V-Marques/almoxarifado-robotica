// Transforma as abas de uma planilha em peças. As planilhas das equipes não seguem um modelo só:
// o cabeçalho pode ter outros nomes, vir depois de um título e faltar colunas.
import { CATEGORIES, type Category, type ImportRow, importRowSchema, normalizeName } from '@almox/shared';

export type CellValue = string | number | boolean | Date | null;
export interface Sheet {
  sheet: string;
  data: CellValue[][];
}

export interface ParsedRow {
  ref: string;
  name: string;
  stock: string;
  quantity: number | null;
  /** Pronta para a API, ou undefined quando há erro */
  row?: ImportRow;
  error?: string;
}

type Column = 'stock' | 'name' | 'quantity' | 'sku' | 'category' | 'minQuantity' | 'location';

/** Nomes aceitos para cada coluna, sem acento e em minúsculas; os primeiros têm preferência */
const HEADERS: Record<Column, string[]> = {
  name: ['nome', 'componente', 'peca', 'item', 'produto', 'material', 'nome do componente', 'nome da peca', 'descricao'],
  quantity: ['quantidade', 'qtd', 'qtde', 'qtd.', 'qtde.', 'quant', 'quant.', 'quantidade total', 'total', 'unidades', 'saldo'],
  sku: ['codigo (sku)', 'codigo', 'sku', 'cod', 'cod.', 'referencia', 'ref', 'part number'],
  category: ['categoria', 'tipo'],
  stock: ['estoque', 'area', 'setor', 'equipe', 'divisao', 'modalidade'],
  minQuantity: ['estoque minimo', 'minimo', 'min', 'min.', 'qtd minima', 'quantidade minima'],
  location: ['local', 'onde fica guardado', 'localizacao', 'lugar', 'gaveta', 'armario', 'caixa', 'posicao'],
};
const HEADER_SEARCH_ROWS = 20;
const TOTALS = new Set(['total', 'total geral', 'subtotal']);

const textOf = (cell: CellValue | undefined) => (cell == null ? '' : String(cell).trim());

function findHeader(data: CellValue[][]): { index: number; columns: Partial<Record<Column, number>> } | null {
  for (let index = 0; index < Math.min(data.length, HEADER_SEARCH_ROWS); index++) {
    const titles = data[index]!.map((cell) => normalizeName(textOf(cell)));
    const columns: Partial<Record<Column, number>> = {};
    for (const [column, names] of Object.entries(HEADERS) as [Column, string[]][]) {
      const found = names.map((name) => titles.indexOf(name)).find((position) => position >= 0);
      if (found !== undefined) columns[column] = found;
    }
    // "Estoque" com números é a quantidade, e não o nome de um estoque
    if (columns.quantity === undefined && columns.stock !== undefined) {
      const values = data.slice(index + 1).map((row) => row[columns.stock!]).filter((cell) => textOf(cell) !== '');
      if (values.length > 0 && values.every((cell) => toNumber(cell) !== null)) {
        columns.quantity = columns.stock;
        delete columns.stock;
      }
    }
    if (columns.name !== undefined && columns.quantity !== undefined) return { index, columns };
  }
  return null;
}

/** 12, "12", "12 un" e "1.200" viram número; vazio e texto, null */
function toNumber(cell: CellValue | undefined): number | null {
  if (typeof cell === 'number') return cell;
  const match = /^(-?\d{1,3}(?:\.\d{3})+|-?\d+)(,\d+)?\s*(un|und|unid|unidade|unidades|pc|pcs|pç|pçs|peças?)?\.?$/i.exec(textOf(cell));
  return match ? Number(match[1]!.replaceAll('.', '') + (match[2]?.replace(',', '.') ?? '')) : null;
}

const categories = new Map(
  (Object.entries(CATEGORIES) as [Category, string][]).flatMap(([key, label]) => [
    [key, key],
    [normalizeName(label), key],
  ]),
);

/** Aceita "Sensor", "sensores", "Motores"...; o que não reconhece fica sem categoria */
function toCategory(cell: CellValue | undefined): Category | undefined {
  const text = normalizeName(textOf(cell));
  const found = categories.get(text) ?? categories.get(text.replace(/(es|s)$/, ''));
  return found as Category | undefined;
}

/** "mot n20_1k" -> "MOT-N20-1K"; código de 1 ou 2 algarismos ganha zeros à esquerda */
function toSku(cell: CellValue | undefined): string | undefined {
  const sku = normalizeName(textOf(cell))
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (!sku) return undefined;
  return /^\d+$/.test(sku) ? sku.padStart(3, '0') : sku;
}

export interface ParseOptions {
  /** Estoque das linhas que não dizem qual é */
  defaultStock: string;
  /** Usa o nome da aba como estoque quando não há coluna de estoque */
  stockFromSheetName: boolean;
}

export function parseSheets(sheets: Sheet[], options: ParseOptions): { rows: ParsedRow[]; skippedSheets: string[] } {
  const rows: ParsedRow[] = [];
  const skippedSheets: string[] = [];

  for (const { sheet, data } of sheets) {
    if (data.every((row) => row.every((cell) => textOf(cell) === ''))) continue;
    const header = findHeader(data);
    if (!header) {
      skippedSheets.push(sheet);
      continue;
    }
    const sheetStock = options.stockFromSheetName ? sheet.trim() : options.defaultStock;

    data.slice(header.index + 1).forEach((cells, offset) => {
      const cell = (column: Column) => {
        const position = header.columns[column];
        return position === undefined ? undefined : cells[position];
      };
      const name = textOf(cell('name')).replace(/\s+/g, ' ');
      if (!name || TOTALS.has(normalizeName(name))) return;
      const quantity = toNumber(cell('quantity'));
      const stock = textOf(cell('stock')) || sheetStock;
      const line = header.index + offset + 2;
      const parsed: ParsedRow = { ref: sheets.length > 1 ? `${sheet}, linha ${line}` : `Linha ${line}`, name, stock, quantity };

      const result = importRowSchema.safeParse({
        ref: parsed.ref.slice(-80),
        stock,
        name,
        quantity: quantity ?? undefined,
        sku: toSku(cell('sku')),
        category: toCategory(cell('category')),
        minQuantity: toNumber(cell('minQuantity')) ?? undefined,
        location: textOf(cell('location')) || undefined,
      });
      if (quantity === null) parsed.error = 'Falta a quantidade, ou ela não é um número';
      else if (result.success) parsed.row = result.data;
      else parsed.error = result.error.issues.map((issue) => issue.message).join('; ');
      rows.push(parsed);
    });
  }
  return { rows, skippedSheets };
}
